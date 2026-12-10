-- ============================================================================
-- Migration 0018 : Intégrations Shopify & YouCan (Étape 12)
--   - Métadonnées complémentaires sur store_integrations sans exposer les secrets
--   - Unicité d'une boutique externe connectée par fournisseur
--   - Journal idempotent des webhooks (integration_webhook_events)
--   - Restrictions strictes d'écriture directe & RPC sécurisées
-- ============================================================================

-- 1. Colonnes complémentaires sur store_integrations
ALTER TABLE public.store_integrations
  ADD COLUMN IF NOT EXISTS external_store_id text,
  ADD COLUMN IF NOT EXISTS granted_scopes text,
  ADD COLUMN IF NOT EXISTS default_confirmation_mode public.confirmation_mode;

-- Empêche qu'un même domaine Shopify ou une même boutique YouCan connectée
-- soit rattaché simultanément à plusieurs commerçants ou plusieurs boutiques.
CREATE UNIQUE INDEX IF NOT EXISTS uq_store_integrations_connected_domain
  ON public.store_integrations (provider, lower(shop_domain))
  WHERE status = 'connected' AND shop_domain IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_store_integrations_connected_external_store
  ON public.store_integrations (provider, external_store_id)
  WHERE status = 'connected' AND external_store_id IS NOT NULL;

-- 2. Journal d'idempotence et de diagnostic des webhooks reçus (sans aucun secret)
CREATE TABLE IF NOT EXISTS public.integration_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id uuid NOT NULL REFERENCES public.store_integrations(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  merchant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider public.integration_provider NOT NULL,
  external_event_id text NOT NULL CHECK (char_length(trim(external_event_id)) >= 1),
  topic text NOT NULL CHECK (char_length(trim(topic)) >= 1),
  external_order_id text,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  status text NOT NULL CHECK (status IN ('received', 'imported', 'duplicate_ignored', 'ignored', 'failed')),
  error_message text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  CONSTRAINT uq_integration_webhook_events_dedup
    UNIQUE (integration_id, provider, external_event_id)
);

CREATE INDEX IF NOT EXISTS idx_integration_webhook_events_merchant
  ON public.integration_webhook_events(merchant_id, received_at DESC);

CREATE INDEX IF NOT EXISTS idx_integration_webhook_events_integration
  ON public.integration_webhook_events(integration_id, received_at DESC);

-- 3. Verrouillage des privilèges sur store_integrations et integration_webhook_events
-- Les colonnes chiffrées ne doivent jamais être lues ou modifiées par les clients.
DROP POLICY IF EXISTS store_integrations_write_policy ON public.store_integrations;

REVOKE ALL ON TABLE public.store_integrations FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id,
  store_id,
  merchant_id,
  provider,
  shop_domain,
  external_store_id,
  granted_scopes,
  default_confirmation_mode,
  status,
  last_error,
  last_synced_at,
  created_at,
  updated_at
) ON TABLE public.store_integrations TO authenticated;

GRANT ALL ON TABLE public.store_integrations TO service_role;

ALTER TABLE public.integration_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.integration_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id,
  integration_id,
  store_id,
  merchant_id,
  provider,
  external_event_id,
  topic,
  external_order_id,
  order_id,
  status,
  error_message,
  received_at,
  processed_at
) ON TABLE public.integration_webhook_events TO authenticated;
GRANT ALL ON TABLE public.integration_webhook_events TO service_role;

DROP POLICY IF EXISTS integration_webhook_events_select_policy ON public.integration_webhook_events;
CREATE POLICY integration_webhook_events_select_policy
  ON public.integration_webhook_events
  FOR SELECT
  USING (
    merchant_id = auth.uid()
    OR public.is_direction()
  );

-- 4. RPC commerçant : configuration du mode de confirmation par défaut d'une intégration
CREATE OR REPLACE FUNCTION public.merchant_set_integration_confirmation_mode(
  p_store_id uuid,
  p_provider public.integration_provider,
  p_confirmation_mode public.confirmation_mode
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_merchant_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_store public.stores%ROWTYPE;
  v_allows_integrations boolean;
  v_sub_status public.subscription_status;
  v_integration_id uuid;
BEGIN
  v_merchant_id := auth.uid();
  IF v_merchant_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF p_provider NOT IN ('shopify', 'youcan') THEN
    RAISE EXCEPTION 'Seuls les fournisseurs Shopify et YouCan sont gérés ici.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_merchant_id;
  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR v_profile.role NOT IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max') THEN
    RAISE EXCEPTION 'Accès réservé à un commerçant approuvé.';
  END IF;

  SELECT s.status, sp.allows_integrations
  INTO v_sub_status, v_allows_integrations
  FROM public.subscriptions s
  JOIN public.subscription_plans sp ON sp.code = s.plan_code
  WHERE s.merchant_id = v_merchant_id
    AND s.status = 'active'
  LIMIT 1;

  IF v_sub_status IS DISTINCT FROM 'active' OR COALESCE(v_allows_integrations, false) = false THEN
    RAISE EXCEPTION 'Un abonnement actif avec intégrations incluses (PRO ou PRO MAX) est requis.';
  END IF;

  SELECT * INTO v_store
  FROM public.stores
  WHERE id = p_store_id
    AND merchant_id = v_merchant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Boutique introuvable ou n''appartenant pas à ce commerçant.';
  END IF;

  INSERT INTO public.store_integrations (
    store_id,
    merchant_id,
    provider,
    default_confirmation_mode,
    status
  )
  VALUES (
    v_store.id,
    v_merchant_id,
    p_provider,
    p_confirmation_mode,
    'disconnected'
  )
  ON CONFLICT (store_id, provider)
  DO UPDATE SET
    default_confirmation_mode = EXCLUDED.default_confirmation_mode,
    updated_at = now()
  RETURNING id INTO v_integration_id;

  RETURN jsonb_build_object(
    'integration_id', v_integration_id,
    'default_confirmation_mode', p_confirmation_mode
  );
END;
$$;

-- 5. RPC commerçant : déconnexion propre d'une intégration (efface les jetons)
CREATE OR REPLACE FUNCTION public.merchant_disconnect_store_integration(
  p_integration_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_merchant_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_allows_integrations boolean;
  v_sub_status public.subscription_status;
  v_row public.store_integrations%ROWTYPE;
BEGIN
  v_merchant_id := auth.uid();
  IF v_merchant_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_merchant_id;
  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR v_profile.role NOT IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max') THEN
    RAISE EXCEPTION 'Accès réservé à un commerçant approuvé.';
  END IF;

  SELECT s.status, sp.allows_integrations
  INTO v_sub_status, v_allows_integrations
  FROM public.subscriptions s
  JOIN public.subscription_plans sp ON sp.code = s.plan_code
  WHERE s.merchant_id = v_merchant_id
    AND s.status = 'active'
  LIMIT 1;

  IF v_sub_status IS DISTINCT FROM 'active' OR COALESCE(v_allows_integrations, false) = false THEN
    RAISE EXCEPTION 'Un abonnement actif avec intégrations incluses (PRO ou PRO MAX) est requis.';
  END IF;

  SELECT * INTO v_row
  FROM public.store_integrations
  WHERE id = p_integration_id
    AND merchant_id = v_merchant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Intégration introuvable ou n''appartenant pas à ce commerçant.';
  END IF;

  UPDATE public.store_integrations
  SET
    status = 'disconnected',
    credentials_encrypted = NULL,
    webhook_secret_encrypted = NULL,
    granted_scopes = NULL,
    last_error = NULL,
    updated_at = now()
  WHERE id = v_row.id;

  INSERT INTO public.audit_logs (
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_merchant_id,
    v_profile.role,
    'integration_disconnected',
    'store_integrations',
    v_row.id::text,
    jsonb_build_object(
      'store_id', v_row.store_id,
      'provider', v_row.provider
    )
  );

  RETURN jsonb_build_object(
    'integration_id', v_row.id,
    'status', 'disconnected'
  );
END;
$$;

-- 6. RPC serveur uniquement : enregistrement d'un résultat de webhook ignoré ou en erreur (sans secret)
CREATE OR REPLACE FUNCTION public.record_integration_webhook_outcome(
  p_integration_id uuid,
  p_provider public.integration_provider,
  p_external_event_id text,
  p_topic text,
  p_external_order_id text,
  p_outcome text,
  p_error_message text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_integration public.store_integrations%ROWTYPE;
  v_event_id uuid;
  v_safe_error text;
BEGIN
  IF p_outcome NOT IN ('ignored', 'failed') THEN
    RAISE EXCEPTION 'Statut de résultat webhook invalide.';
  END IF;

  SELECT * INTO v_integration
  FROM public.store_integrations
  WHERE id = p_integration_id
    AND provider = p_provider
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Intégration cible introuvable.';
  END IF;

  v_safe_error := NULLIF(left(trim(COALESCE(p_error_message, '')), 400), '');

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
    v_integration.store_id,
    v_integration.merchant_id,
    p_provider,
    trim(p_external_event_id),
    trim(p_topic),
    NULLIF(trim(COALESCE(p_external_order_id, '')), ''),
    p_outcome,
    v_safe_error,
    now(),
    now()
  )
  ON CONFLICT (integration_id, provider, external_event_id) DO UPDATE
  SET
    topic = EXCLUDED.topic,
    external_order_id = COALESCE(
      EXCLUDED.external_order_id,
      integration_webhook_events.external_order_id
    ),
    status = EXCLUDED.status,
    error_message = EXCLUDED.error_message,
    received_at = now(),
    processed_at = now()
  WHERE integration_webhook_events.status = 'failed'
    AND EXCLUDED.status = 'failed'
  RETURNING id INTO v_event_id;

  IF v_event_id IS NULL THEN
    RETURN jsonb_build_object('status', 'duplicate_event');
  END IF;

  IF p_outcome = 'failed' AND v_safe_error IS NOT NULL THEN
    UPDATE public.store_integrations
    SET
      last_error = v_safe_error,
      updated_at = now()
    WHERE id = v_integration.id;
  END IF;

  RETURN jsonb_build_object(
    'status', p_outcome,
    'event_id', v_event_id
  );
END;
$$;

-- 7. RPC serveur uniquement : import transactionnel et idempotent d'une commande externe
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
  p_items jsonb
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
  v_source public.order_source;
  v_existing_order_id uuid;
  v_rule_id uuid;
  v_initial_status public.order_status;
  v_order_id uuid;
  v_item jsonb;
  v_product_label text;
  v_qty integer;
  v_unit_price bigint;
  v_existing_event_status text;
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

  SELECT is_active INTO v_zone_active FROM public.geo_zones WHERE id = p_zone_id;
  IF COALESCE(v_zone_active, false) = false THEN
    RAISE EXCEPTION 'Zone géographique invalide ou inactive.';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) < 1 THEN
    RAISE EXCEPTION 'La commande importée doit contenir au moins un article.';
  END IF;

  -- Déduplication atomique par identifiant d'événement webhook :
  -- autorise la reprise atomique uniquement si la tentative précédente est en statut 'failed',
  -- tout en préservant l'idempotence stricte des événements 'imported', 'duplicate_ignored',
  -- 'ignored' ou en cours ('received').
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
  -- Ne jamais modifier une commande existante ni une commande manuelle (source = 'manual').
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

  INSERT INTO public.orders (
    tracking_code,
    store_id,
    merchant_id,
    source,
    external_order_id,
    confirmation_mode,
    accounting_rule_id,
    customer_name,
    customer_phone,
    zone_id,
    delivery_landmark,
    cod_amount_xaf,
    status
  )
  VALUES (
    public.generate_public_tracking_code(),
    v_store.id,
    v_integration.merchant_id,
    v_source,
    trim(p_external_order_id),
    v_integration.default_confirmation_mode,
    v_rule_id,
    trim(p_customer_name),
    trim(p_customer_phone),
    p_zone_id,
    trim(p_delivery_landmark),
    p_cod_amount_xaf,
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
    v_qty := (v_item->>'quantity')::integer;
    v_unit_price := COALESCE((v_item->>'unit_price_xaf')::bigint, -1);

    IF char_length(v_product_label) < 1 OR v_qty IS NULL OR v_qty <= 0 OR v_unit_price < 0 THEN
      RAISE EXCEPTION 'Article externe invalide (libellé, quantité ou prix unitaire).';
    END IF;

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
      v_product_label,
      v_qty,
      v_unit_price
    );
  END LOOP;

  INSERT INTO public.delivery_events (order_id, status, note, actor_id)
  VALUES (
    v_order_id,
    v_initial_status,
    CASE
      WHEN p_provider = 'shopify' THEN 'Commande importée automatiquement depuis Shopify.'
      ELSE 'Commande importée automatiquement depuis YouCan.'
    END,
    v_integration.merchant_id
  );

  UPDATE public.integration_webhook_events
  SET
    order_id = v_order_id,
    status = 'imported',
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
    'order_id', v_order_id
  );
END;
$$;

-- Permissions d'exécution strictes sur les RPC
REVOKE ALL ON FUNCTION public.merchant_set_integration_confirmation_mode(uuid, public.integration_provider, public.confirmation_mode) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merchant_set_integration_confirmation_mode(uuid, public.integration_provider, public.confirmation_mode) TO authenticated;

REVOKE ALL ON FUNCTION public.merchant_disconnect_store_integration(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merchant_disconnect_store_integration(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.record_integration_webhook_outcome(uuid, public.integration_provider, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_integration_webhook_outcome(uuid, public.integration_provider, text, text, text, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.ingest_integration_order(uuid, public.integration_provider, text, text, text, text, text, uuid, text, bigint, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_integration_order(uuid, public.integration_provider, text, text, text, text, text, uuid, text, bigint, jsonb) TO service_role;
