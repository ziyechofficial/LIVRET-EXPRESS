-- ============================================================================
-- Migration 0019 : Import souple des commandes Shopify / YouCan confirmées
-- et file de vérification obligatoire avant traitement opérationnel
--
--   1. Assouplit les contraintes NOT NULL / CHECK sur orders pour conserver
--      sans perte les commandes externes confirmées avec données manquantes,
--      inhabituelles ou en devise non-XAF (aucune donnée inventée).
--   2. Ajoute needs_verification, verification_reasons et les champs bruts
--      d'origine (sans aucun secret ni corps webhook complet).
--   3. Bloque strictement confirmation, préparation, affectation Closer/Livreur,
--      remise et livraison tant que les données indispensables ne sont pas
--      vérifiées par une personne habilitée (Direction ou Admin habilité).
--   4. Ajoute la RPC admin_verify_and_update_imported_order et met à jour
--      ingest_integration_order et get_public_parcel_tracking.
-- ============================================================================

-- 1. Assouplissement contrôlé de public.orders pour l'import externe confirmé
ALTER TABLE public.orders
  ALTER COLUMN customer_name DROP NOT NULL,
  ALTER COLUMN customer_phone DROP NOT NULL,
  ALTER COLUMN zone_id DROP NOT NULL,
  ALTER COLUMN delivery_landmark DROP NOT NULL,
  ALTER COLUMN cod_amount_xaf DROP NOT NULL;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_customer_name_check,
  DROP CONSTRAINT IF EXISTS orders_customer_phone_check,
  DROP CONSTRAINT IF EXISTS orders_delivery_landmark_check,
  DROP CONSTRAINT IF EXISTS orders_cod_amount_xaf_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_customer_name_check
    CHECK (customer_name IS NULL OR char_length(trim(customer_name)) >= 2),
  ADD CONSTRAINT orders_customer_phone_check
    CHECK (customer_phone IS NULL OR customer_phone ~ '^\+235[0-9]{8}$'),
  ADD CONSTRAINT orders_delivery_landmark_check
    CHECK (delivery_landmark IS NULL OR char_length(trim(delivery_landmark)) >= 3),
  ADD CONSTRAINT orders_cod_amount_xaf_check
    CHECK (cod_amount_xaf IS NULL OR cod_amount_xaf >= 0);

-- Champs d'audit et de vérification (aucun jeton, secret ou payload brut complet)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS needs_verification boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verification_reasons text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS external_order_ref text,
  ADD COLUMN IF NOT EXISTS external_customer_name text,
  ADD COLUMN IF NOT EXISTS external_customer_phone text,
  ADD COLUMN IF NOT EXISTS external_address_text text,
  ADD COLUMN IF NOT EXISTS external_amount_original numeric(14, 2),
  ADD COLUMN IF NOT EXISTS external_currency text,
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS verification_note text;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_manual_complete_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_manual_complete_check CHECK (
    source <> 'manual'
    OR (
      needs_verification = false
      AND customer_name IS NOT NULL
      AND customer_phone IS NOT NULL
      AND zone_id IS NOT NULL
      AND delivery_landmark IS NOT NULL
      AND cod_amount_xaf IS NOT NULL
    )
  );

CREATE INDEX IF NOT EXISTS idx_orders_needs_verification
  ON public.orders(needs_verification, created_at DESC)
  WHERE needs_verification = true;

-- 2. Verrou SQL strict : aucune commande incomplète ou à vérifier ne peut
--    être confirmée, préparée, prête à être expédiée, prise en charge ou livrée.
CREATE OR REPLACE FUNCTION public.enforce_order_verified_before_processing()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN (
    'confirmed',
    'preparing',
    'ready_for_pickup',
    'picked_up',
    'in_transit',
    'delivered'
  ) THEN
    IF NEW.needs_verification = true
       OR NEW.customer_name IS NULL
       OR NEW.customer_phone IS NULL
       OR NEW.zone_id IS NULL
       OR NEW.delivery_landmark IS NULL
       OR NEW.cod_amount_xaf IS NULL THEN
      RAISE EXCEPTION 'Vérification requise : complétez et vérifiez les informations de livraison (zone, téléphone +235XXXXXXXX, adresse) et le montant XAF avant toute confirmation ou expédition.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_require_verification_before_processing ON public.orders;
CREATE TRIGGER trg_orders_require_verification_before_processing
  BEFORE UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_order_verified_before_processing();

-- 3. Suivi public compatible si zone_id est temporairement NULL (zone à vérifier)
CREATE OR REPLACE FUNCTION public.get_public_parcel_tracking(p_tracking_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code text;
  v_order RECORD;
  v_events jsonb;
BEGIN
  v_code := upper(trim(COALESCE(p_tracking_code, '')));

  IF v_code !~ '^LE-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$' THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT
    o.id,
    o.tracking_code,
    o.status,
    o.created_at,
    o.updated_at,
    gz.region AS zone_region,
    gz.city AS zone_city,
    gz.district AS zone_district
  INTO v_order
  FROM public.orders o
  LEFT JOIN public.geo_zones gz ON gz.id = o.zone_id
  WHERE o.tracking_code = v_code;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'status', de.status,
        'created_at', de.created_at
      )
      ORDER BY de.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO v_events
  FROM public.delivery_events de
  WHERE de.order_id = v_order.id;

  RETURN jsonb_build_object(
    'found', true,
    'tracking_code', v_order.tracking_code,
    'status', v_order.status,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'destination', jsonb_build_object(
      'region', v_order.zone_region,
      'city', v_order.zone_city,
      'district', v_order.zone_district
    ),
    'events', v_events
  );
END;
$$;

-- 4. Bloque l'attribution à un Closer avant vérification des données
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

  IF v_order.needs_verification
     OR v_order.customer_name IS NULL
     OR v_order.customer_phone IS NULL
     OR v_order.zone_id IS NULL
     OR v_order.delivery_landmark IS NULL
     OR v_order.cod_amount_xaf IS NULL THEN
    RAISE EXCEPTION 'Cette commande nécessite une vérification préalable (zone, téléphone, adresse ou montant XAF) avant attribution à un Closer.';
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

-- 5. Bloque l'affectation à un Livreur si la commande est à vérifier ou sans zone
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

  IF v_order.needs_verification
     OR v_order.zone_id IS NULL
     OR v_order.customer_phone IS NULL
     OR v_order.delivery_landmark IS NULL
     OR v_order.cod_amount_xaf IS NULL THEN
    RAISE EXCEPTION 'Affectation Livreur impossible : cette commande nécessite encore une vérification (zone, téléphone, adresse ou montant XAF).';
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

  -- Vérification serveur du plafond d'espèces configuré par la Direction
  PERFORM public.assert_courier_within_cash_holding_cap(p_courier_id);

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

-- 6. RPC habilitée : vérification et correction d'une commande importée Shopify/YouCan
CREATE OR REPLACE FUNCTION public.admin_verify_and_update_imported_order(
  p_order_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_zone_id uuid,
  p_delivery_landmark text,
  p_cod_amount_xaf bigint,
  p_verification_note text DEFAULT NULL,
  p_fallback_item_label text DEFAULT NULL,
  p_fallback_item_quantity integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_can_verify boolean := false;
  v_order public.orders%ROWTYPE;
  v_zone_active boolean;
  v_items_count integer := 0;
  v_clean_note text;
  v_clean_item_label text;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Compte non approuvé.';
  END IF;

  IF v_actor.role = 'direction' THEN
    v_can_verify := true;
  ELSIF v_actor.role = 'admin' THEN
    v_can_verify :=
      public.has_admin_permission('can_dispatch')
      OR public.has_admin_permission('can_manage_warehouse');
  END IF;

  IF NOT v_can_verify THEN
    RAISE EXCEPTION 'Permission insuffisante : accès réservé à la Direction ou à un Administrateur habilité (can_dispatch ou can_manage_warehouse).';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable.';
  END IF;

  IF v_order.source NOT IN ('shopify', 'youcan') THEN
    RAISE EXCEPTION 'Seules les commandes importées depuis Shopify ou YouCan relèvent de cette vérification.';
  END IF;

  IF v_order.status NOT IN ('new', 'pending_confirmation') THEN
    RAISE EXCEPTION 'Cette commande est déjà au statut % et ne peut plus être corrigée via cette file.', v_order.status;
  END IF;

  IF char_length(trim(COALESCE(p_customer_name, ''))) < 2 THEN
    RAISE EXCEPTION 'Le nom du client doit contenir au moins 2 caractères.';
  END IF;

  IF trim(COALESCE(p_customer_phone, '')) !~ '^\+235[0-9]{8}$' THEN
    RAISE EXCEPTION 'Le numéro client vérifié doit respecter le format +235XXXXXXXX.';
  END IF;

  SELECT is_active INTO v_zone_active FROM public.geo_zones WHERE id = p_zone_id;
  IF COALESCE(v_zone_active, false) = false THEN
    RAISE EXCEPTION 'Une zone géographique active valide doit être sélectionnée.';
  END IF;

  IF char_length(trim(COALESCE(p_delivery_landmark, ''))) < 3 THEN
    RAISE EXCEPTION 'Le repère ou l''adresse de livraison doit contenir au moins 3 caractères.';
  END IF;

  IF p_cod_amount_xaf IS NULL OR p_cod_amount_xaf < 0 THEN
    RAISE EXCEPTION 'Le montant COD en XAF vérifié doit être supérieur ou égal à zéro.';
  END IF;

  SELECT COUNT(*)::integer INTO v_items_count
  FROM public.order_items
  WHERE order_id = v_order.id;

  IF v_items_count = 0 THEN
    v_clean_item_label := trim(COALESCE(p_fallback_item_label, ''));
    IF char_length(v_clean_item_label) < 1 OR COALESCE(p_fallback_item_quantity, 0) <= 0 THEN
      RAISE EXCEPTION 'Cette commande ne contient aucun article : précisez au moins un libellé d''article et sa quantité.';
    END IF;

    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_label,
      quantity,
      unit_price_xaf
    )
    VALUES (
      v_order.id,
      NULL,
      v_clean_item_label,
      p_fallback_item_quantity,
      p_cod_amount_xaf
    );
  END IF;

  v_clean_note := NULLIF(trim(COALESCE(p_verification_note, '')), '');

  UPDATE public.orders
  SET
    customer_name = trim(p_customer_name),
    customer_phone = trim(p_customer_phone),
    zone_id = p_zone_id,
    delivery_landmark = trim(p_delivery_landmark),
    cod_amount_xaf = p_cod_amount_xaf,
    needs_verification = false,
    verification_reasons = '{}'::text[],
    verified_by = v_actor_id,
    verified_at = now(),
    verification_note = v_clean_note
  WHERE id = v_order.id;

  INSERT INTO public.delivery_events (order_id, status, note, actor_id)
  VALUES (
    v_order.id,
    v_order.status,
    COALESCE(
      v_clean_note,
      'Données et montant XAF vérifiés : commande prête pour le circuit normal de confirmation.'
    ),
    v_actor_id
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
    'imported_order_verified',
    'order',
    v_order.id::text,
    jsonb_build_object(
      'tracking_code', v_order.tracking_code,
      'source', v_order.source,
      'zone_id', p_zone_id,
      'cod_amount_xaf', p_cod_amount_xaf,
      'previous_reasons', v_order.verification_reasons
    )
  );

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'tracking_code', v_order.tracking_code,
    'status', v_order.status,
    'needs_verification', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_verify_and_update_imported_order(uuid, text, text, uuid, text, bigint, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_verify_and_update_imported_order(uuid, text, text, uuid, text, bigint, text, text, integer) TO authenticated;

-- 7. Mise à jour de ingest_integration_order : accepte toute commande confirmée
--    Shopify / YouCan en conservant les données reçues sans rien inventer.
DROP FUNCTION IF EXISTS public.ingest_integration_order(
  uuid, public.integration_provider, text, text, text, text, text, uuid, text, bigint, jsonb
);

CREATE OR REPLACE FUNCTION public.ingest_integration_order(
  p_integration_id uuid,
  p_provider public.integration_provider,
  p_external_event_id text,
  p_topic text,
  p_external_order_id text,
  p_customer_name text,
  p_customer_phone text,
  p_zone_id uuid,
  p_delivery_landmark text,
  p_cod_amount_xaf bigint,
  p_items jsonb,
  p_external_order_ref text DEFAULT NULL,
  p_external_customer_name text DEFAULT NULL,
  p_external_customer_phone text DEFAULT NULL,
  p_external_address_text text DEFAULT NULL,
  p_external_amount_original numeric DEFAULT NULL,
  p_external_currency text DEFAULT NULL,
  p_needs_verification boolean DEFAULT false,
  p_verification_reasons text[] DEFAULT '{}'::text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_integration public.store_integrations%ROWTYPE;
  v_store public.stores%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_sub_status public.subscription_status;
  v_allows_integrations boolean;
  v_zone_active boolean;
  v_event_id uuid;
  v_existing_event_status text;
  v_source public.order_source;
  v_existing_order_id uuid;
  v_rule_id uuid;
  v_initial_status public.order_status;
  v_order_id uuid;
  v_item jsonb;
  v_product_label text;
  v_qty integer;
  v_unit_price bigint;
  v_clean_reasons text[];
  v_effective_needs_verification boolean;
BEGIN
  IF p_provider NOT IN ('shopify', 'youcan') THEN
    RAISE EXCEPTION 'Fournisseur non pris en charge pour import webhook.';
  END IF;

  IF char_length(trim(COALESCE(p_external_order_id, ''))) < 1
     OR char_length(trim(COALESCE(p_external_event_id, ''))) < 1 THEN
    RAISE EXCEPTION 'Identifiant d''événement ou de commande externe manquant.';
  END IF;

  SELECT * INTO v_integration
  FROM public.store_integrations
  WHERE id = p_integration_id
    AND provider = p_provider
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Intégration introuvable.';
  END IF;

  IF v_integration.status IS DISTINCT FROM 'connected' THEN
    RAISE EXCEPTION 'L''intégration n''est pas connectée.';
  END IF;

  IF v_integration.default_confirmation_mode IS NULL THEN
    RAISE EXCEPTION 'Mode de confirmation par défaut non configuré pour cette intégration.';
  END IF;

  SELECT * INTO v_store
  FROM public.stores
  WHERE id = v_integration.store_id
    AND merchant_id = v_integration.merchant_id
    AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Boutique rattachée inactive ou introuvable.';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_integration.merchant_id;

  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR v_profile.role NOT IN ('merchant_pro', 'merchant_pro_max') THEN
    RAISE EXCEPTION 'Le commerçant n''est pas éligible aux intégrations.';
  END IF;

  SELECT s.status, sp.allows_integrations
  INTO v_sub_status, v_allows_integrations
  FROM public.subscriptions s
  JOIN public.subscription_plans sp ON sp.code = s.plan_code
  WHERE s.merchant_id = v_integration.merchant_id
    AND s.status = 'active'
  LIMIT 1;

  IF v_sub_status IS DISTINCT FROM 'active' OR COALESCE(v_allows_integrations, false) = false THEN
    RAISE EXCEPTION 'Abonnement actif avec intégrations incluses requis.';
  END IF;

  IF p_zone_id IS NOT NULL THEN
    SELECT is_active INTO v_zone_active FROM public.geo_zones WHERE id = p_zone_id;
    IF COALESCE(v_zone_active, false) = false THEN
      RAISE EXCEPTION 'Zone géographique invalide ou inactive.';
    END IF;
  END IF;

  IF jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Format des articles importés invalide.';
  END IF;

  -- Reprise atomique possible si la tentative précédente était en statut 'failed'
  INSERT INTO public.integration_webhook_events (
    integration_id,
    store_id,
    merchant_id,
    provider,
    external_event_id,
    topic,
    external_order_id,
    status,
    error_message,
    received_at,
    processed_at
  )
  VALUES (
    v_integration.id,
    v_store.id,
    v_integration.merchant_id,
    p_provider,
    trim(p_external_event_id),
    trim(p_topic),
    trim(p_external_order_id),
    'received',
    NULL,
    now(),
    NULL
  )
  ON CONFLICT (integration_id, provider, external_event_id) DO UPDATE
  SET
    topic = EXCLUDED.topic,
    external_order_id = EXCLUDED.external_order_id,
    status = 'received',
    error_message = NULL,
    received_at = now(),
    processed_at = NULL
  WHERE integration_webhook_events.status = 'failed'
  RETURNING id INTO v_event_id;

  IF v_event_id IS NULL THEN
    SELECT status INTO v_existing_event_status
    FROM public.integration_webhook_events
    WHERE integration_id = v_integration.id
      AND provider = p_provider
      AND external_event_id = trim(p_external_event_id);

    RETURN jsonb_build_object(
      'status',
      CASE
        WHEN v_existing_event_status = 'ignored' THEN 'ignored_event'
        ELSE 'duplicate_event'
      END
    );
  END IF;

  v_source := p_provider::text::public.order_source;

  -- Vérifie si cette commande externe a déjà été importée sur cette boutique.
  SELECT id INTO v_existing_order_id
  FROM public.orders
  WHERE store_id = v_store.id
    AND source = v_source
    AND external_order_id = trim(p_external_order_id)
  FOR SHARE;

  IF v_existing_order_id IS NOT NULL THEN
    UPDATE public.integration_webhook_events
    SET
      order_id = v_existing_order_id,
      status = 'duplicate_ignored',
      error_message = NULL,
      processed_at = now()
    WHERE id = v_event_id;

    UPDATE public.store_integrations
    SET
      last_synced_at = now(),
      updated_at = now()
    WHERE id = v_integration.id;

    RETURN jsonb_build_object(
      'status', 'duplicate_order',
      'order_id', v_existing_order_id
    );
  END IF;

  -- Attache la règle comptable active si configurée (sinon NULL)
  SELECT id INTO v_rule_id
  FROM public.accounting_rules
  WHERE effective_from <= now()
    AND (effective_until IS NULL OR effective_until > now())
  ORDER BY effective_from DESC
  LIMIT 1;

  v_initial_status := CASE
    WHEN v_integration.default_confirmation_mode = 'closer' THEN 'pending_confirmation'::public.order_status
    ELSE 'new'::public.order_status
  END;

  v_clean_reasons := COALESCE(p_verification_reasons, '{}'::text[]);
  v_effective_needs_verification :=
    COALESCE(p_needs_verification, false)
    OR p_customer_name IS NULL
    OR p_customer_phone IS NULL
    OR p_zone_id IS NULL
    OR p_delivery_landmark IS NULL
    OR p_cod_amount_xaf IS NULL
    OR jsonb_array_length(p_items) = 0;

  IF p_zone_id IS NULL AND NOT ('zone_to_verify' = ANY(v_clean_reasons)) THEN
    v_clean_reasons := array_append(v_clean_reasons, 'zone_to_verify');
  END IF;
  IF p_customer_phone IS NULL AND NOT ('phone_to_verify' = ANY(v_clean_reasons)) THEN
    v_clean_reasons := array_append(v_clean_reasons, 'phone_to_verify');
  END IF;
  IF p_delivery_landmark IS NULL AND NOT ('address_to_verify' = ANY(v_clean_reasons)) THEN
    v_clean_reasons := array_append(v_clean_reasons, 'address_to_verify');
  END IF;
  IF p_cod_amount_xaf IS NULL AND NOT ('amount_currency_to_verify' = ANY(v_clean_reasons)) THEN
    v_clean_reasons := array_append(v_clean_reasons, 'amount_currency_to_verify');
  END IF;
  IF p_customer_name IS NULL AND NOT ('customer_to_verify' = ANY(v_clean_reasons)) THEN
    v_clean_reasons := array_append(v_clean_reasons, 'customer_to_verify');
  END IF;
  IF jsonb_array_length(p_items) = 0 AND NOT ('items_to_verify' = ANY(v_clean_reasons)) THEN
    v_clean_reasons := array_append(v_clean_reasons, 'items_to_verify');
  END IF;

  INSERT INTO public.orders (
    tracking_code,
    store_id,
    merchant_id,
    source,
    external_order_id,
    external_order_ref,
    confirmation_mode,
    accounting_rule_id,
    customer_name,
    customer_phone,
    zone_id,
    delivery_landmark,
    cod_amount_xaf,
    external_customer_name,
    external_customer_phone,
    external_address_text,
    external_amount_original,
    external_currency,
    needs_verification,
    verification_reasons,
    status
  )
  VALUES (
    public.generate_public_tracking_code(),
    v_store.id,
    v_integration.merchant_id,
    v_source,
    trim(p_external_order_id),
    NULLIF(left(trim(COALESCE(p_external_order_ref, '')), 80), ''),
    v_integration.default_confirmation_mode,
    v_rule_id,
    NULLIF(trim(COALESCE(p_customer_name, '')), ''),
    NULLIF(trim(COALESCE(p_customer_phone, '')), ''),
    p_zone_id,
    NULLIF(trim(COALESCE(p_delivery_landmark, '')), ''),
    p_cod_amount_xaf,
    NULLIF(left(trim(COALESCE(p_external_customer_name, '')), 180), ''),
    NULLIF(left(trim(COALESCE(p_external_customer_phone, '')), 80), ''),
    NULLIF(left(trim(COALESCE(p_external_address_text, '')), 400), ''),
    p_external_amount_original,
    NULLIF(left(upper(trim(COALESCE(p_external_currency, ''))), 12), ''),
    v_effective_needs_verification,
    v_clean_reasons,
    v_initial_status
  )
  ON CONFLICT (store_id, source, external_order_id) WHERE external_order_id IS NOT NULL DO NOTHING
  RETURNING id INTO v_order_id;

  IF v_order_id IS NULL THEN
    SELECT id INTO v_existing_order_id
    FROM public.orders
    WHERE store_id = v_store.id
      AND source = v_source
      AND external_order_id = trim(p_external_order_id);

    UPDATE public.integration_webhook_events
    SET
      order_id = v_existing_order_id,
      status = 'duplicate_ignored',
      error_message = NULL,
      processed_at = now()
    WHERE id = v_event_id;

    UPDATE public.store_integrations
    SET
      last_synced_at = now(),
      updated_at = now()
    WHERE id = v_integration.id;

    RETURN jsonb_build_object(
      'status', 'duplicate_order',
      'order_id', v_existing_order_id
    );
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_label := trim(COALESCE(v_item->>'product_label', ''));
    v_qty := COALESCE((v_item->>'quantity')::integer, 0);
    v_unit_price := COALESCE((v_item->>'unit_price_xaf')::bigint, 0);

    IF char_length(v_product_label) >= 1 AND v_qty > 0 AND v_unit_price >= 0 THEN
      INSERT INTO public.order_items (
        order_id,
        product_id,
        product_label,
        quantity,
        unit_price_xaf
      )
      VALUES (
        v_order_id,
        NULL,
        left(v_product_label, 180),
        v_qty,
        v_unit_price
      );
    END IF;
  END LOOP;

  INSERT INTO public.delivery_events (order_id, status, note, actor_id)
  VALUES (
    v_order_id,
    v_initial_status,
    CASE
      WHEN v_effective_needs_verification AND p_provider = 'shopify' THEN
        'Commande confirmée importée depuis Shopify — vérification requise (zone, coordonnées ou montant XAF) avant traitement.'
      WHEN v_effective_needs_verification THEN
        'Commande confirmée importée depuis YouCan — vérification requise (zone, coordonnées ou montant XAF) avant traitement.'
      WHEN p_provider = 'shopify' THEN
        'Commande importée automatiquement depuis Shopify.'
      ELSE
        'Commande importée automatiquement depuis YouCan.'
    END,
    v_integration.merchant_id
  );

  UPDATE public.integration_webhook_events
  SET
    order_id = v_order_id,
    status = 'imported',
    error_message = NULL,
    processed_at = now()
  WHERE id = v_event_id;

  UPDATE public.store_integrations
  SET
    last_synced_at = now(),
    last_error = NULL,
    updated_at = now()
  WHERE id = v_integration.id;

  RETURN jsonb_build_object(
    'status', 'imported',
    'order_id', v_order_id,
    'needs_verification', v_effective_needs_verification
  );
END;
$$;

REVOKE ALL ON FUNCTION public.ingest_integration_order(
  uuid, public.integration_provider, text, text, text, text, text, uuid, text, bigint, jsonb,
  text, text, text, text, numeric, text, boolean, text[]
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.ingest_integration_order(
  uuid, public.integration_provider, text, text, text, text, text, uuid, text, bigint, jsonb,
  text, text, text, text, numeric, text, boolean, text[]
) TO service_role;
