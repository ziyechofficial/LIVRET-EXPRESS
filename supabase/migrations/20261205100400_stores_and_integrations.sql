-- ============================================================================
-- Migration 0004 : Boutiques commerçants et intégrations e-commerce
-- Respecte les quotas par forfait (1 / 3 / illimité) et le statut actif
-- ============================================================================

CREATE TYPE public.integration_provider AS ENUM (
  'shopify',
  'youcan',
  'wix',
  'adafriq'
);

CREATE TYPE public.integration_status AS ENUM (
  'disconnected',
  'connected',
  'error',
  'paused'
);

-- Boutiques appartenant aux commerçants approuvés
CREATE TABLE public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  category text,
  city text NOT NULL,
  district text NOT NULL,
  landmark text NOT NULL,
  phone text NOT NULL CHECK (phone ~ '^\+235[0-9]{8}$'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_stores_merchant_active ON public.stores(merchant_id, is_active);

CREATE TRIGGER trg_stores_updated_at
  BEFORE UPDATE ON public.stores
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Contrôle le quota de boutiques selon le forfait actif du commerçant
CREATE OR REPLACE FUNCTION public.enforce_store_quota_and_subscription()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max_stores integer;
  v_sub_status public.subscription_status;
  v_account_status public.account_status;
  v_active_count integer;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.merchant_id IS DISTINCT FROM NEW.merchant_id THEN
    RAISE EXCEPTION 'Le propriétaire d''une boutique ne peut pas être transféré.';
  END IF;

  IF NEW.is_active = false THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_active = true AND NEW.is_active = true THEN
    RETURN NEW;
  END IF;

  SELECT p.account_status, s.status, sp.max_stores
  INTO v_account_status, v_sub_status, v_max_stores
  FROM public.profiles p
  LEFT JOIN public.subscriptions s
    ON s.merchant_id = p.id
   AND s.status IN ('active', 'grace_period')
  LEFT JOIN public.subscription_plans sp
    ON sp.code = s.plan_code
  WHERE p.id = NEW.merchant_id;

  IF v_account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Le compte commerçant doit être approuvé pour activer une boutique.';
  END IF;

  IF v_sub_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Un abonnement actif est requis pour créer ou réactiver une boutique.';
  END IF;

  IF v_max_stores IS NOT NULL THEN
    SELECT COUNT(*)
    INTO v_active_count
    FROM public.stores
    WHERE merchant_id = NEW.merchant_id
      AND is_active = true
      AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid);

    IF v_active_count >= v_max_stores THEN
      RAISE EXCEPTION 'Limite de boutiques atteinte pour ce forfait (% maximum).', v_max_stores;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_stores_quota
  BEFORE INSERT OR UPDATE OF is_active ON public.stores
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_store_quota_and_subscription();

-- Intégrations e-commerce par boutique (Shopify & YouCan prioritaires ; Wix & Adafriq sous audit)
CREATE TABLE public.store_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  merchant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  provider public.integration_provider NOT NULL,
  shop_domain text,
  credentials_encrypted text,
  webhook_secret_encrypted text,
  status public.integration_status NOT NULL DEFAULT 'disconnected',
  last_error text,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_store_integrations_store_provider UNIQUE (store_id, provider)
);

CREATE INDEX idx_store_integrations_merchant ON public.store_integrations(merchant_id, provider);

CREATE TRIGGER trg_store_integrations_updated_at
  BEFORE UPDATE ON public.store_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Vérifie que la boutique appartient bien au commerçant et que son forfait autorise les intégrations
CREATE OR REPLACE FUNCTION public.enforce_integration_entitlement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store_owner uuid;
  v_allows_integrations boolean;
  v_sub_status public.subscription_status;
BEGIN
  SELECT merchant_id INTO v_store_owner FROM public.stores WHERE id = NEW.store_id;
  IF v_store_owner IS DISTINCT FROM NEW.merchant_id THEN
    RAISE EXCEPTION 'Incohérence entre le propriétaire de la boutique et l''intégration.';
  END IF;

  SELECT s.status, sp.allows_integrations
  INTO v_sub_status, v_allows_integrations
  FROM public.subscriptions s
  JOIN public.subscription_plans sp ON sp.code = s.plan_code
  WHERE s.merchant_id = NEW.merchant_id
    AND s.status IN ('active', 'grace_period')
  LIMIT 1;

  IF v_sub_status IS DISTINCT FROM 'active' OR COALESCE(v_allows_integrations, false) = false THEN
    RAISE EXCEPTION 'Les intégrations e-commerce nécessitent un abonnement PRO ou PRO MAX actif.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_store_integrations_entitlement
  BEFORE INSERT OR UPDATE OF status, provider ON public.store_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_integration_entitlement();
