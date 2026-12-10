-- ============================================================================
-- Migration 0012 : Attribution manuelle transactionnelle des commandes
-- en attente vers un Closer approuvé (Étape 6 - Dispatch Closer)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.assign_order_to_closer(
  p_order_id uuid,
  p_closer_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor RECORD;
  v_order public.orders%ROWTYPE;
  v_closer RECORD;
  v_can_dispatch boolean := false;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF p_order_id IS NULL OR p_closer_id IS NULL THEN
    RAISE EXCEPTION 'La commande et le Closer sont obligatoires.';
  END IF;

  SELECT id, role, account_status
  INTO v_actor
  FROM public.profiles
  WHERE id = v_actor_id;

  IF NOT FOUND OR v_actor.account_status <> 'approved' THEN
    RAISE EXCEPTION 'Votre compte doit être approuvé pour attribuer des commandes.';
  END IF;

  IF v_actor.role = 'direction' THEN
    v_can_dispatch := true;
  ELSIF v_actor.role = 'admin' THEN
    SELECT ap.can_dispatch
    INTO v_can_dispatch
    FROM public.admin_permissions ap
    WHERE ap.admin_id = v_actor_id;

    v_can_dispatch := COALESCE(v_can_dispatch, false);
  END IF;

  IF NOT v_can_dispatch THEN
    RAISE EXCEPTION 'Permission insuffisante : accès réservé à la Direction ou à un Administrateur habilité (can_dispatch).';
  END IF;

  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable.';
  END IF;

  IF v_order.confirmation_mode <> 'closer' THEN
    RAISE EXCEPTION 'Seules les commandes en mode confirmation Closer peuvent être dispatchées à un Closer.';
  END IF;

  IF v_order.closer_id IS NOT NULL THEN
    RAISE EXCEPTION 'Cette commande a déjà un Closer attribué et ne peut pas être réattribuée arbitrairement.';
  END IF;

  IF v_order.status NOT IN ('new', 'pending_confirmation') THEN
    RAISE EXCEPTION 'Cette commande a déjà été traitée et ne peut plus être attribuée à un Closer.';
  END IF;

  SELECT id, role, account_status, full_name
  INTO v_closer
  FROM public.profiles
  WHERE id = p_closer_id;

  IF NOT FOUND OR v_closer.role <> 'closer' OR v_closer.account_status <> 'approved' THEN
    RAISE EXCEPTION 'Le destinataire sélectionné doit être un Closer approuvé.';
  END IF;

  UPDATE public.orders
  SET
    closer_id = p_closer_id,
    status = 'pending_confirmation',
    updated_at = timezone('utc', now())
  WHERE id = p_order_id
    AND confirmation_mode = 'closer'
    AND closer_id IS NULL
    AND status IN ('new', 'pending_confirmation');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Impossible d''attribuer cette commande dans son état actuel.';
  END IF;

  INSERT INTO public.delivery_events (
    order_id,
    status,
    actor_id,
    note
  )
  VALUES (
    p_order_id,
    'pending_confirmation',
    v_actor_id,
    format('Commande attribuée manuellement au Closer %s.', v_closer.full_name)
  );

  INSERT INTO public.audit_logs (
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_actor_id,
    v_actor.role,
    'order_assigned_to_closer',
    'order',
    p_order_id::text,
    jsonb_build_object(
      'tracking_code', v_order.tracking_code,
      'previous_status', v_order.status,
      'new_status', 'pending_confirmation',
      'closer_id', p_closer_id,
      'closer_name', v_closer.full_name
    )
  );

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'tracking_code', v_order.tracking_code,
    'closer_id', p_closer_id,
    'status', 'pending_confirmation'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.assign_order_to_closer(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_order_to_closer(uuid, uuid) TO authenticated;
