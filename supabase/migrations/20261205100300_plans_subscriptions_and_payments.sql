-- ============================================================================
-- Migration 0003 : Forfaits d'abonnement, cycles de paiement et verrou KYC
-- Règle : aucun choix définitif ni paiement avant l'approbation KYC
-- ============================================================================

CREATE TYPE public.plan_code AS ENUM (
  'standard',
  'pro',
  'pro_max'
);

CREATE TYPE public.subscription_status AS ENUM (
  'pending_initial_payment',
  'active',
  'grace_period',
  'past_due_locked',
  'canceled'
);

CREATE TYPE public.payment_channel AS ENUM (
  'manual_local',
  'stripe_optional'
);

CREATE TYPE public.payment_provider AS ENUM (
  'airtel_money',
  'moov_money',
  'bank_transfer',
  'cash_agency',
  'stripe'
);

CREATE TYPE public.subscription_payment_status AS ENUM (
  'pending_verification',
  'confirmed',
  'failed',
  'rejected'
);

-- Catalogue des 3 offres mensuelles confirmées (7 500 / 12 500 / 17 500 FCFA)
CREATE TABLE public.subscription_plans (
  code public.plan_code PRIMARY KEY,
  name text NOT NULL,
  monthly_price_xaf bigint NOT NULL CHECK (monthly_price_xaf > 0),
  max_stores integer CHECK (max_stores IS NULL OR max_stores > 0),
  notifications_level text NOT NULL CHECK (
    notifications_level IN ('final_only', 'all_movements')
  ),
  allows_integrations boolean NOT NULL DEFAULT false,
  allows_inventory boolean NOT NULL DEFAULT false,
  allows_multi_warehouse boolean NOT NULL DEFAULT false,
  allows_packaging boolean NOT NULL DEFAULT false,
  -- Aucun forfait commerçant ne donne accès aux photos de preuve des livreurs
  allows_courier_photos boolean NOT NULL DEFAULT false CHECK (allows_courier_photos = false),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Abonnements des commerçants approuvés
CREATE TABLE public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_code public.plan_code NOT NULL REFERENCES public.subscription_plans(code),
  status public.subscription_status NOT NULL DEFAULT 'pending_initial_payment',
  payment_channel public.payment_channel NOT NULL,
  external_customer_id text,
  external_subscription_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  grace_until timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  canceled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Un seul abonnement actif ou en cours par commerçant à un instant donné
CREATE UNIQUE INDEX uq_subscriptions_merchant_current
  ON public.subscriptions(merchant_id)
  WHERE status IN ('pending_initial_payment', 'active', 'grace_period');

CREATE INDEX idx_subscriptions_status_period
  ON public.subscriptions(status, current_period_end);

CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Paiements d'abonnements (locaux avec preuve/audit ou fournisseur en ligne optionnel)
CREATE TABLE public.subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  merchant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_code public.plan_code NOT NULL REFERENCES public.subscription_plans(code),
  amount_xaf bigint NOT NULL CHECK (amount_xaf > 0),
  billing_period_start timestamptz,
  billing_period_end timestamptz,
  provider public.payment_provider NOT NULL,
  external_reference text,
  proof_storage_path text,
  status public.subscription_payment_status NOT NULL DEFAULT 'pending_verification',
  failure_reason text,
  verified_by uuid REFERENCES public.profiles(id),
  verified_at timestamptz,
  verification_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Tout paiement local/manuel confirmé doit enregistrer son vérificateur et sa date
  CONSTRAINT subscription_payments_manual_audit_check CHECK (
    status <> 'confirmed'
    OR provider = 'stripe'
    OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)
  )
);

CREATE INDEX idx_subscription_payments_merchant
  ON public.subscription_payments(merchant_id, created_at DESC);
CREATE INDEX idx_subscription_payments_status
  ON public.subscription_payments(status, created_at ASC);

CREATE TRIGGER trg_subscription_payments_updated_at
  BEFORE UPDATE ON public.subscription_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Verrou strict : aucun abonnement ni paiement ne peut être créé avant approbation KYC
CREATE OR REPLACE FUNCTION public.enforce_kyc_approved_before_subscription()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
  v_status public.account_status;
BEGIN
  SELECT role, account_status
  INTO v_role, v_status
  FROM public.profiles
  WHERE id = NEW.merchant_id;

  IF v_role IS NULL OR v_role NOT IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max') THEN
    RAISE EXCEPTION 'Seul un profil commerçant peut souscrire un abonnement.';
  END IF;

  IF v_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Le dossier KYC du commerçant doit être approuvé avant tout choix définitif ou paiement d''abonnement.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_subscriptions_require_kyc_approved
  BEFORE INSERT ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_kyc_approved_before_subscription();

CREATE TRIGGER trg_subscription_payments_require_kyc_approved
  BEFORE INSERT ON public.subscription_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_kyc_approved_before_subscription();

-- Synchronise le rôle commerçant exact sur profiles lors de l'activation ou du changement de forfait
CREATE OR REPLACE FUNCTION public.sync_merchant_role_from_subscription()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_role public.user_role;
BEGIN
  IF NEW.status = 'active' THEN
    v_target_role := CASE NEW.plan_code
      WHEN 'standard' THEN 'merchant_standard'::public.user_role
      WHEN 'pro' THEN 'merchant_pro'::public.user_role
      WHEN 'pro_max' THEN 'merchant_pro_max'::public.user_role
    END;

    UPDATE public.profiles
    SET role = v_target_role
    WHERE id = NEW.merchant_id
      AND role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max')
      AND role IS DISTINCT FROM v_target_role;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_merchant_role_from_subscription
  AFTER INSERT OR UPDATE OF status, plan_code ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_merchant_role_from_subscription();

-- Fonction utilitaire vérifiant si un commerçant dispose d'un abonnement pleinement actif
-- (les états grace_period, past_due_locked et canceled conservent la lecture historique
-- mais bloquent les nouvelles commandes, boutiques et imports).
CREATE OR REPLACE FUNCTION public.has_active_merchant_subscription(p_merchant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.subscriptions s ON s.merchant_id = p.id
    WHERE p.id = p_merchant_id
      AND p.account_status = 'approved'
      AND s.status = 'active'
  );
$$;
