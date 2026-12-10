-- ============================================================================
-- Migration 0013 : Fonctions RPC atomiques pour l'Étape 7
--   - Dispatch manuel vers un Livreur approuvé (can_dispatch / Direction)
--   - Proposition de tarif par le Livreur affecté
--   - Approbation / refus du tarif Livreur (can_approve_courier_fees / Direction)
--   - Dépôt sécurisé des preuves photographiques privées (bucket delivery-proofs)
--   - Transitions de livraison du Livreur et enregistrement des espèces
-- ============================================================================

-- 1. Affectation manuelle d'une commande prête à un Livreur approuvé
CREATE OR REPLACE FUNCTION public.assign_order_to_courier(
  p_order_id uuid,
  p_courier_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor RECORD;
  v_can_dispatch boolean := false;
  v_order public.orders%ROWTYPE;
  v_courier RECORD;
  v_delivery_id uuid;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF p_order_id IS NULL OR p_courier_id IS NULL THEN
    RAISE EXCEPTION 'La commande et le Livreur sont obligatoires.';
  END IF;

  SELECT id, role, account_status
  INTO v_actor
  FROM public.profiles
  WHERE id = v_actor_id;

  IF NOT FOUND OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Votre compte doit être approuvé pour affecter un Livreur.';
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

  IF v_order.status IS DISTINCT FROM 'ready_for_pickup' THEN
    RAISE EXCEPTION 'Seule une commande prête à être prise en charge (ready_for_pickup) peut être affectée à un Livreur.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.deliveries d WHERE d.order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'Cette commande est déjà affectée à un Livreur et ne peut pas être réaffectée arbitrairement.';
  END IF;

  SELECT id, role, account_status, full_name
  INTO v_courier
  FROM public.profiles
  WHERE id = p_courier_id;

  IF NOT FOUND OR v_courier.role IS DISTINCT FROM 'courier' OR v_courier.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Le destinataire sélectionné doit être un Livreur approuvé.';
  END IF;

  INSERT INTO public.deliveries (
    order_id,
    courier_id,
    assigned_by,
    fee_status
  )
  VALUES (
    p_order_id,
    p_courier_id,
    v_actor_id,
    'awaiting_proposal'
  )
  RETURNING id INTO v_delivery_id;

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
    'order_assigned_to_courier',
    'delivery',
    v_delivery_id::text,
    jsonb_build_object(
      'order_id', p_order_id,
      'tracking_code', v_order.tracking_code,
      'courier_id', p_courier_id,
      'courier_name', v_courier.full_name,
      'fee_status', 'awaiting_proposal'
    )
  );

  RETURN jsonb_build_object(
    'delivery_id', v_delivery_id,
    'order_id', p_order_id,
    'tracking_code', v_order.tracking_code,
    'courier_id', p_courier_id,
    'fee_status', 'awaiting_proposal'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.assign_order_to_courier(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_order_to_courier(uuid, uuid) TO authenticated;


-- 2. Proposition de tarif par le Livreur affecté (avant récupération)
CREATE OR REPLACE FUNCTION public.courier_propose_delivery_fee(
  p_delivery_id uuid,
  p_proposed_fee_xaf bigint,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_courier_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_delivery public.deliveries%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_clean_note text;
BEGIN
  v_courier_id := auth.uid();
  IF v_courier_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_courier_id;
  IF NOT FOUND
     OR v_profile.role IS DISTINCT FROM 'courier'
     OR v_profile.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Action réservée à un Livreur approuvé.';
  END IF;

  IF p_proposed_fee_xaf IS NULL OR p_proposed_fee_xaf <= 0 THEN
    RAISE EXCEPTION 'Le tarif proposé doit être strictement supérieur à 0 FCFA.';
  END IF;

  SELECT * INTO v_delivery
  FROM public.deliveries
  WHERE id = p_delivery_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission de livraison introuvable.';
  END IF;

  IF v_delivery.courier_id IS DISTINCT FROM v_courier_id THEN
    RAISE EXCEPTION 'Cette mission ne vous est pas affectée.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_delivery.order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.status IS DISTINCT FROM 'ready_for_pickup' OR v_delivery.pickup_at IS NOT NULL THEN
    RAISE EXCEPTION 'Le tarif ne peut être proposé qu''avant la récupération du colis (statut ready_for_pickup).';
  END IF;

  IF v_delivery.fee_status = 'approved' THEN
    RAISE EXCEPTION 'Le tarif de cette mission est déjà approuvé et ne peut plus être modifié.';
  END IF;

  v_clean_note := NULLIF(trim(COALESCE(p_note, '')), '');

  UPDATE public.deliveries
  SET
    proposed_fee_xaf = p_proposed_fee_xaf,
    fee_status = 'awaiting_approval',
    fee_decision_note = v_clean_note,
    updated_at = timezone('utc', now())
  WHERE id = v_delivery.id;

  INSERT INTO public.delivery_fee_history (
    delivery_id,
    actor_id,
    actor_role,
    action,
    amount_xaf,
    note
  )
  VALUES (
    v_delivery.id,
    v_courier_id,
    'courier',
    'proposed',
    p_proposed_fee_xaf,
    v_clean_note
  );

  RETURN jsonb_build_object(
    'delivery_id', v_delivery.id,
    'fee_status', 'awaiting_approval',
    'proposed_fee_xaf', p_proposed_fee_xaf
  );
END;
$$;

REVOKE ALL ON FUNCTION public.courier_propose_delivery_fee(uuid, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.courier_propose_delivery_fee(uuid, bigint, text) TO authenticated;


-- 3. Décision sur le tarif Livreur (Direction ou Administrateur can_approve_courier_fees)
CREATE OR REPLACE FUNCTION public.decide_courier_delivery_fee(
  p_delivery_id uuid,
  p_decision text,
  p_approved_fee_xaf bigint DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_can_approve boolean := false;
  v_delivery public.deliveries%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_final_fee bigint;
  v_hist_amount bigint;
  v_clean_note text;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Votre compte doit être approuvé pour statuer sur un tarif Livreur.';
  END IF;

  IF v_actor.role = 'direction' THEN
    v_can_approve := true;
  ELSIF v_actor.role = 'admin' THEN
    SELECT ap.can_approve_courier_fees
    INTO v_can_approve
    FROM public.admin_permissions ap
    WHERE ap.admin_id = v_actor_id;

    v_can_approve := COALESCE(v_can_approve, false);
  END IF;

  IF NOT v_can_approve THEN
    RAISE EXCEPTION 'Permission insuffisante : accès réservé à la Direction ou à un Administrateur habilité (can_approve_courier_fees).';
  END IF;

  IF p_decision NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'Décision tarifaire invalide : %.', p_decision;
  END IF;

  SELECT * INTO v_delivery
  FROM public.deliveries
  WHERE id = p_delivery_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission de livraison introuvable.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_delivery.order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.status IS DISTINCT FROM 'ready_for_pickup' OR v_delivery.pickup_at IS NOT NULL THEN
    RAISE EXCEPTION 'La décision sur le tarif n''est possible qu''avant la récupération du colis (ready_for_pickup).';
  END IF;

  IF v_delivery.fee_status = 'approved' THEN
    RAISE EXCEPTION 'Ce tarif est déjà approuvé.';
  END IF;

  v_clean_note := NULLIF(trim(COALESCE(p_note, '')), '');

  IF p_decision = 'approve' THEN
    v_final_fee := COALESCE(p_approved_fee_xaf, v_delivery.proposed_fee_xaf);
    IF v_final_fee IS NULL OR v_final_fee <= 0 THEN
      RAISE EXCEPTION 'Aucun tarif proposé ou approuvé valide : saisissez explicitement un montant positif en FCFA.';
    END IF;

    IF p_approved_fee_xaf IS NOT NULL
       AND v_delivery.proposed_fee_xaf IS NOT NULL
       AND p_approved_fee_xaf IS DISTINCT FROM v_delivery.proposed_fee_xaf THEN
      INSERT INTO public.delivery_fee_history (
        delivery_id, actor_id, actor_role, action, amount_xaf, note
      )
      VALUES (
        v_delivery.id,
        v_actor_id,
        v_actor.role,
        'counter_proposed',
        p_approved_fee_xaf,
        COALESCE(v_clean_note, 'Montant ajusté lors de l''approbation.')
      );
    END IF;

    UPDATE public.deliveries
    SET
      fee_status = 'approved',
      approved_fee_xaf = v_final_fee,
      fee_decided_by = v_actor_id,
      fee_decided_at = timezone('utc', now()),
      fee_decision_note = v_clean_note,
      updated_at = timezone('utc', now())
    WHERE id = v_delivery.id;

    INSERT INTO public.delivery_fee_history (
      delivery_id, actor_id, actor_role, action, amount_xaf, note
    )
    VALUES (
      v_delivery.id,
      v_actor_id,
      v_actor.role,
      'approved',
      v_final_fee,
      v_clean_note
    );

    INSERT INTO public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id, metadata
    )
    VALUES (
      v_actor_id,
      v_actor.role,
      'courier_fee_approved',
      'delivery',
      v_delivery.id::text,
      jsonb_build_object(
        'order_id', v_order.id,
        'tracking_code', v_order.tracking_code,
        'proposed_fee_xaf', v_delivery.proposed_fee_xaf,
        'approved_fee_xaf', v_final_fee
      )
    );

    RETURN jsonb_build_object(
      'delivery_id', v_delivery.id,
      'fee_status', 'approved',
      'approved_fee_xaf', v_final_fee
    );
  ELSE
    IF v_clean_note IS NULL OR char_length(v_clean_note) < 3 THEN
      RAISE EXCEPTION 'Un motif d''au moins 3 caractères est obligatoire pour refuser un tarif.';
    END IF;

    v_hist_amount := COALESCE(p_approved_fee_xaf, v_delivery.proposed_fee_xaf);
    IF v_hist_amount IS NULL OR v_hist_amount <= 0 THEN
      RAISE EXCEPTION 'Un tarif proposé ou un montant de référence positif est requis pour journaliser le refus.';
    END IF;

    UPDATE public.deliveries
    SET
      fee_status = 'rejected',
      approved_fee_xaf = NULL,
      fee_decided_by = v_actor_id,
      fee_decided_at = timezone('utc', now()),
      fee_decision_note = v_clean_note,
      updated_at = timezone('utc', now())
    WHERE id = v_delivery.id;

    INSERT INTO public.delivery_fee_history (
      delivery_id, actor_id, actor_role, action, amount_xaf, note
    )
    VALUES (
      v_delivery.id,
      v_actor_id,
      v_actor.role,
      'rejected',
      v_hist_amount,
      v_clean_note
    );

    INSERT INTO public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id, metadata
    )
    VALUES (
      v_actor_id,
      v_actor.role,
      'courier_fee_rejected',
      'delivery',
      v_delivery.id::text,
      jsonb_build_object(
        'order_id', v_order.id,
        'tracking_code', v_order.tracking_code,
        'reference_amount_xaf', v_hist_amount,
        'reason', v_clean_note
      )
    );

    RETURN jsonb_build_object(
      'delivery_id', v_delivery.id,
      'fee_status', 'rejected',
      'approved_fee_xaf', NULL
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_courier_delivery_fee(uuid, text, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_courier_delivery_fee(uuid, text, bigint, text) TO authenticated;


-- 4. Validation interne d'un objet déposé dans le bucket privé delivery-proofs
CREATE OR REPLACE FUNCTION public.internal_register_delivery_proof(
  p_delivery_id uuid,
  p_order_id uuid,
  p_courier_id uuid,
  p_proof_type public.proof_type,
  p_storage_path text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_obj RECORD;
  v_proof_id uuid;
BEGIN
  IF p_storage_path IS NULL OR p_storage_path NOT LIKE (p_courier_id::text || '/' || p_delivery_id::text || '/%') THEN
    RAISE EXCEPTION 'Chemin de preuve photo invalide : doit être isolé dans %/%/.', p_courier_id, p_delivery_id;
  END IF;

  SELECT id, metadata
  INTO v_obj
  FROM storage.objects
  WHERE bucket_id = 'delivery-proofs'
    AND name = p_storage_path;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La photo de preuve n''a pas été trouvée dans le bucket privé delivery-proofs.';
  END IF;

  IF v_obj.metadata IS NOT NULL
     AND v_obj.metadata ? 'mimetype'
     AND (v_obj.metadata->>'mimetype') NOT IN ('image/jpeg', 'image/png', 'image/webp') THEN
    RAISE EXCEPTION 'Format photo non autorisé dans delivery-proofs (JPEG, PNG ou WebP uniquement).';
  END IF;

  IF v_obj.metadata IS NOT NULL
     AND v_obj.metadata ? 'size'
     AND COALESCE((v_obj.metadata->>'size')::bigint, 0) > 10485760 THEN
    RAISE EXCEPTION 'La photo dépasse la limite de 10 Mo dans delivery-proofs.';
  END IF;

  INSERT INTO public.delivery_proofs (
    delivery_id,
    order_id,
    proof_type,
    storage_path,
    uploaded_by
  )
  VALUES (
    p_delivery_id,
    p_order_id,
    p_proof_type,
    p_storage_path,
    p_courier_id
  )
  RETURNING id INTO v_proof_id;

  RETURN v_proof_id;
END;
$$;

REVOKE ALL ON FUNCTION public.internal_register_delivery_proof(uuid, uuid, uuid, public.proof_type, text) FROM PUBLIC, anon, authenticated;


-- 5. Dépôt autonome d'une preuve photographique par le Livreur affecté
CREATE OR REPLACE FUNCTION public.courier_record_delivery_proof(
  p_delivery_id uuid,
  p_proof_type public.proof_type,
  p_storage_path text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_courier_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_delivery public.deliveries%ROWTYPE;
BEGIN
  v_courier_id := auth.uid();
  IF v_courier_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_courier_id;
  IF NOT FOUND
     OR v_profile.role IS DISTINCT FROM 'courier'
     OR v_profile.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Action réservée à un Livreur approuvé.';
  END IF;

  SELECT * INTO v_delivery
  FROM public.deliveries
  WHERE id = p_delivery_id
  FOR UPDATE;

  IF NOT FOUND OR v_delivery.courier_id IS DISTINCT FROM v_courier_id THEN
    RAISE EXCEPTION 'Mission introuvable ou non affectée à ce Livreur.';
  END IF;

  RETURN public.internal_register_delivery_proof(
    v_delivery.id,
    v_delivery.order_id,
    v_courier_id,
    p_proof_type,
    p_storage_path
  );
END;
$$;

REVOKE ALL ON FUNCTION public.courier_record_delivery_proof(uuid, public.proof_type, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.courier_record_delivery_proof(uuid, public.proof_type, text) TO authenticated;


-- 6. Transition d'étape par le Livreur affecté (prise en charge, transit, livraison, échec, retour)
-- N'invente aucun plafond d'espèces, aucune indemnité d'échec ni aucun reversement :
-- bloque uniquement les écritures financières dont les paramètres manquent, sans bloquer les étapes terrain autorisées.
CREATE OR REPLACE FUNCTION public.courier_update_delivery_step(
  p_delivery_id uuid,
  p_target_status public.order_status,
  p_note text DEFAULT NULL,
  p_failed_reason text DEFAULT NULL,
  p_collection_method public.collection_method DEFAULT NULL,
  p_cash_collected_xaf bigint DEFAULT NULL,
  p_proof_storage_path text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_courier_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_delivery public.deliveries%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_clean_note text;
  v_clean_failed_reason text;
  v_cash_collected bigint := 0;
  v_proof_id uuid := NULL;
  v_proof_type public.proof_type;
  v_item RECORD;
  v_inv public.inventory_items%ROWTYPE;
  v_rule public.accounting_rules%ROWTYPE;
  v_has_rule boolean := false;
BEGIN
  v_courier_id := auth.uid();
  IF v_courier_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_courier_id;
  IF NOT FOUND
     OR v_profile.role IS DISTINCT FROM 'courier'
     OR v_profile.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Action réservée à un Livreur approuvé.';
  END IF;

  IF p_target_status NOT IN ('picked_up', 'in_transit', 'delivered', 'delivery_failed', 'returned_to_warehouse') THEN
    RAISE EXCEPTION 'Statut non autorisé pour un Livreur : %.', p_target_status;
  END IF;

  SELECT * INTO v_delivery
  FROM public.deliveries
  WHERE id = p_delivery_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission de livraison introuvable.';
  END IF;

  IF v_delivery.courier_id IS DISTINCT FROM v_courier_id THEN
    RAISE EXCEPTION 'Cette mission ne vous est pas affectée.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_delivery.order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande associée introuvable.';
  END IF;

  v_clean_note := NULLIF(trim(COALESCE(p_note, '')), '');
  v_clean_failed_reason := NULLIF(trim(COALESCE(p_failed_reason, '')), '');

  IF p_target_status IN ('picked_up', 'in_transit', 'delivered') THEN
    IF v_delivery.fee_status IS DISTINCT FROM 'approved' OR v_delivery.approved_fee_xaf IS NULL THEN
      RAISE EXCEPTION 'Le tarif du Livreur doit être approuvé avant cette étape (%).', p_target_status;
    END IF;
  END IF;

  IF p_target_status = 'picked_up' THEN
    IF v_order.status IS DISTINCT FROM 'ready_for_pickup' THEN
      RAISE EXCEPTION 'La prise en charge (picked_up) nécessite le statut ready_for_pickup (actuel : %).', v_order.status;
    END IF;

    IF p_proof_storage_path IS NOT NULL THEN
      v_proof_id := public.internal_register_delivery_proof(
        v_delivery.id, v_order.id, v_courier_id, 'pickup'::public.proof_type, p_proof_storage_path
      );
    END IF;

    -- Libère les réservations en sortie physique si l'entrepôt n'avait pas encore exécuté handover_to_courier
    IF v_order.warehouse_id IS NOT NULL THEN
      FOR v_item IN
        SELECT product_id, SUM(quantity)::integer AS qty
        FROM public.order_items
        WHERE order_id = v_order.id AND product_id IS NOT NULL
        GROUP BY product_id
      LOOP
        SELECT * INTO v_inv
        FROM public.inventory_items
        WHERE product_id = v_item.product_id AND warehouse_id = v_order.warehouse_id
        FOR UPDATE;

        IF FOUND AND v_inv.quantity_reserved >= v_item.qty THEN
          UPDATE public.inventory_items
          SET quantity_reserved = quantity_reserved - v_item.qty
          WHERE id = v_inv.id;

          INSERT INTO public.inventory_movements (
            inventory_item_id, warehouse_id, movement_type, quantity_delta, reference_order_id, notes, performed_by
          )
          VALUES (
            v_inv.id, v_order.warehouse_id, 'outbound_dispatch', -v_item.qty, v_order.id,
            'Prise en charge par le livreur pour ' || v_order.tracking_code, v_courier_id
          );
        END IF;
      END LOOP;
    END IF;

    UPDATE public.deliveries
    SET pickup_at = COALESCE(pickup_at, timezone('utc', now())),
        updated_at = timezone('utc', now())
    WHERE id = v_delivery.id;

  ELSIF p_target_status = 'in_transit' THEN
    IF v_order.status IS DISTINCT FROM 'picked_up' THEN
      RAISE EXCEPTION 'Le passage en transit nécessite le statut picked_up (actuel : %).', v_order.status;
    END IF;

  ELSIF p_target_status = 'delivered' THEN
    IF v_order.status NOT IN ('picked_up', 'in_transit') THEN
      RAISE EXCEPTION 'La confirmation de livraison nécessite le statut picked_up ou in_transit (actuel : %).', v_order.status;
    END IF;

    IF p_collection_method IS NULL THEN
      RAISE EXCEPTION 'Veuillez sélectionner le mode d''encaissement (collection_method).';
    END IF;

    IF p_collection_method = 'cash' THEN
      IF p_cash_collected_xaf IS NULL OR p_cash_collected_xaf < 0 THEN
        RAISE EXCEPTION 'Veuillez renseigner un montant d''espèces encaissées positif ou nul.';
      END IF;
      v_cash_collected := p_cash_collected_xaf;
    ELSE
      v_cash_collected := 0;
    END IF;

    IF p_proof_storage_path IS NOT NULL THEN
      v_proof_id := public.internal_register_delivery_proof(
        v_delivery.id, v_order.id, v_courier_id, 'delivered'::public.proof_type, p_proof_storage_path
      );
    ELSIF NOT EXISTS (
      SELECT 1 FROM public.delivery_proofs dp
      WHERE dp.delivery_id = v_delivery.id AND dp.proof_type = 'delivered'
    ) THEN
      RAISE EXCEPTION 'Une preuve photographique de livraison (bucket privé delivery-proofs) est requise.';
    END IF;

    UPDATE public.deliveries
    SET delivered_at = timezone('utc', now()),
        collection_method = p_collection_method,
        cash_collected_xaf = v_cash_collected,
        updated_at = timezone('utc', now())
    WHERE id = v_delivery.id;

  ELSIF p_target_status = 'delivery_failed' THEN
    IF v_order.status NOT IN ('picked_up', 'in_transit') THEN
      RAISE EXCEPTION 'L''échec de livraison ne peut être enregistré que depuis picked_up ou in_transit (actuel : %).', v_order.status;
    END IF;

    IF v_clean_failed_reason IS NULL OR char_length(v_clean_failed_reason) < 3 THEN
      RAISE EXCEPTION 'Veuillez préciser le motif de l''échec de livraison (3 caractères minimum).';
    END IF;

    IF p_proof_storage_path IS NOT NULL THEN
      v_proof_id := public.internal_register_delivery_proof(
        v_delivery.id, v_order.id, v_courier_id, 'delivery_failed'::public.proof_type, p_proof_storage_path
      );
    ELSIF NOT EXISTS (
      SELECT 1 FROM public.delivery_proofs dp
      WHERE dp.delivery_id = v_delivery.id AND dp.proof_type = 'delivery_failed'
    ) THEN
      RAISE EXCEPTION 'Une preuve photographique de tentative / d''échec (bucket privé delivery-proofs) est requise.';
    END IF;

    UPDATE public.deliveries
    SET failed_reason = v_clean_failed_reason,
        updated_at = timezone('utc', now())
    WHERE id = v_delivery.id;

  ELSIF p_target_status = 'returned_to_warehouse' THEN
    IF v_order.status NOT IN ('picked_up', 'in_transit', 'delivery_failed') THEN
      RAISE EXCEPTION 'Le retour vers l''entrepôt n''est pas autorisé depuis le statut %.', v_order.status;
    END IF;

    IF p_proof_storage_path IS NOT NULL THEN
      v_proof_id := public.internal_register_delivery_proof(
        v_delivery.id, v_order.id, v_courier_id, 'returned'::public.proof_type, p_proof_storage_path
      );
    END IF;
  END IF;

  UPDATE public.orders
  SET status = p_target_status,
      updated_at = timezone('utc', now())
  WHERE id = v_order.id;

  INSERT INTO public.delivery_events (order_id, status, note, actor_id)
  VALUES (
    v_order.id,
    p_target_status,
    COALESCE(
      v_clean_note,
      v_clean_failed_reason,
      CASE p_target_status
        WHEN 'picked_up' THEN 'Colis pris en charge par le Livreur.'
        WHEN 'in_transit' THEN 'Colis en cours de livraison.'
        WHEN 'delivered' THEN 'Colis livré au destinataire (' || p_collection_method::text || ').'
        WHEN 'delivery_failed' THEN 'Échec de livraison signalé par le Livreur.'
        ELSE 'Colis retourné vers l''entrepôt par le Livreur.'
      END
    ),
    v_courier_id
  );

  -- Lecture informative de la règle comptable active sans inventer de réglages manquants
  IF v_order.accounting_rule_id IS NOT NULL THEN
    SELECT * INTO v_rule FROM public.accounting_rules WHERE id = v_order.accounting_rule_id;
    v_has_rule := FOUND;
  ELSE
    SELECT * INTO v_rule
    FROM public.accounting_rules
    WHERE effective_from <= now()
      AND (effective_until IS NULL OR effective_until > now())
    ORDER BY effective_from DESC
    LIMIT 1;
    v_has_rule := FOUND;
  END IF;

  RETURN jsonb_build_object(
    'delivery_id', v_delivery.id,
    'order_id', v_order.id,
    'status', p_target_status,
    'proof_id', v_proof_id,
    'has_accounting_rule', v_has_rule,
    'has_cash_cap', (v_has_rule AND v_rule.max_courier_cash_holding_xaf IS NOT NULL),
    'has_failed_delivery_pct', (v_has_rule AND v_rule.failed_delivery_courier_pct IS NOT NULL)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.courier_update_delivery_step(
  uuid, public.order_status, text, text, public.collection_method, bigint, text
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.courier_update_delivery_step(
  uuid, public.order_status, text, text, public.collection_method, bigint, text
) TO authenticated;


-- 7. Lecture sécurisée des réglages financiers applicables au Livreur (sans inventer de valeurs)
CREATE OR REPLACE FUNCTION public.get_courier_financial_rules_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_rule public.accounting_rules%ROWTYPE;
  v_has_rule boolean := false;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR v_profile.role NOT IN ('courier', 'direction', 'admin') THEN
    RAISE EXCEPTION 'Accès non autorisé.';
  END IF;

  SELECT * INTO v_rule
  FROM public.accounting_rules
  WHERE effective_from <= now()
    AND (effective_until IS NULL OR effective_until > now())
  ORDER BY effective_from DESC
  LIMIT 1;

  v_has_rule := FOUND;

  RETURN jsonb_build_object(
    'has_accounting_rule', v_has_rule,
    'rule_name', CASE WHEN v_has_rule THEN v_rule.rule_name ELSE NULL END,
    'max_courier_cash_holding_xaf', CASE WHEN v_has_rule THEN v_rule.max_courier_cash_holding_xaf ELSE NULL END,
    'failed_delivery_courier_pct', CASE WHEN v_has_rule THEN v_rule.failed_delivery_courier_pct ELSE NULL END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_courier_financial_rules_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_courier_financial_rules_summary() TO authenticated;
