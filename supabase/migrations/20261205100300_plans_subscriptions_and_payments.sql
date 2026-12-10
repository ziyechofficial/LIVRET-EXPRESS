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

CREATE TYPE public.subscription_activation_source AS ENUM (
  'local_payment_verified',
  'stripe_server_webhook'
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
  activated_payment_id uuid,
  activation_source public.subscription_activation_source,
  activated_by uuid REFERENCES public.profiles(id),
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT subscriptions_activation_trace_check CHECK (
    status <> 'active'
    OR (
      activated_payment_id IS NOT NULL
      AND activation_source IS NOT NULL
      AND activated_at IS NOT NULL
      AND (
        activation_source = 'stripe_server_webhook'
        OR activated_by IS NOT NULL
      )
    )
  )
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
CREATE UNIQUE INDEX uq_subscription_payments_stripe_ref
  ON public.subscription_payments(provider, external_reference)
  WHERE provider = 'stripe' AND external_reference IS NOT NULL;

ALTER TABLE public.subscriptions
  ADD CONSTRAINT fk_subscriptions_activated_payment
  FOREIGN KEY (activated_payment_id) REFERENCES public.subscription_payments(id) ON DELETE RESTRICT;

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

-- Vérifie que le montant, le forfait et le vérificateur du paiement d'abonnement sont valides
CREATE OR REPLACE FUNCTION public.validate_subscription_payment_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub_merchant uuid;
  v_sub_status public.subscription_status;
  v_sub_plan public.plan_code;
  v_expected_price bigint;
  v_verifier_role public.user_role;
  v_verifier_can boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'confirmed' THEN
    RAISE EXCEPTION 'Un paiement d''abonnement déjà confirmé est immuable.';
  END IF;

  SELECT merchant_id, status, plan_code
  INTO v_sub_merchant, v_sub_status, v_sub_plan
  FROM public.subscriptions
  WHERE id = NEW.subscription_id;

  IF v_sub_merchant IS DISTINCT FROM NEW.merchant_id THEN
    RAISE EXCEPTION 'L''abonnement ciblé n''appartient pas à ce commerçant.';
  END IF;

  IF v_sub_status = 'pending_initial_payment' AND NEW.plan_code IS DISTINCT FROM v_sub_plan THEN
    RAISE EXCEPTION 'Le forfait du paiement doit correspondre au forfait sélectionné sur l''abonnement.';
  END IF;

  SELECT monthly_price_xaf INTO v_expected_price
  FROM public.subscription_plans
  WHERE code = NEW.plan_code AND is_active = true;

  IF v_expected_price IS NULL OR NEW.amount_xaf <> v_expected_price THEN
    RAISE EXCEPTION 'Le montant du paiement (%) ne correspond pas au tarif officiel du forfait (%).',
      NEW.amount_xaf, v_expected_price;
  END IF;

  IF NEW.provider = 'stripe' AND NEW.status = 'confirmed'
     AND (NEW.external_reference IS NULL OR char_length(trim(NEW.external_reference)) < 3) THEN
    RAISE EXCEPTION 'Un paiement Stripe confirmé doit comporter une référence de transaction Stripe.';
  END IF;

  IF NEW.status = 'confirmed' AND NEW.provider <> 'stripe' THEN
    IF NEW.verified_by IS NULL OR NEW.verified_at IS NULL THEN
      RAISE EXCEPTION 'Un paiement local confirmé doit enregistrer verified_by et verified_at.';
    END IF;

    IF NEW.verified_by = NEW.merchant_id THEN
      RAISE EXCEPTION 'Un commerçant ne peut pas valider son propre paiement.';
    END IF;

    SELECT p.role, COALESCE(ap.can_verify_local_payments, false)
    INTO v_verifier_role, v_verifier_can
    FROM public.profiles p
    LEFT JOIN public.admin_permissions ap ON ap.admin_id = p.id
    WHERE p.id = NEW.verified_by AND p.account_status = 'approved';

    IF NOT (v_verifier_role = 'direction' OR (v_verifier_role = 'admin' AND v_verifier_can)) THEN
      RAISE EXCEPTION 'Le vérificateur du paiement local doit être la Direction ou un Administrateur habilité.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_subscription_payments_integrity
  BEFORE INSERT OR UPDATE ON public.subscription_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_subscription_payment_integrity();

-- Protège subscription_payments selon le vrai appelant (SECURITY INVOKER) :
-- - Aucun client ne peut déclarer ou confirmer un paiement Stripe.
-- - L'Administrateur habilité ne peut confirmer/rejeter que des paiements locaux en attente,
--   sans altérer le montant, le forfait, le commerçant ou l'abonnement.
CREATE OR REPLACE FUNCTION public.protect_subscription_payment_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_role public.user_role;
  v_actor_status public.account_status;
  v_can_verify boolean;
BEGIN
  -- Le serveur privilégié (service_role / webhook Stripe authentifié sans JWT utilisateur)
  -- est seul autorisé à insérer ou confirmer un paiement Stripe.
  IF auth.uid() IS NULL AND current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour manipuler un paiement d''abonnement.';
  END IF;

  IF NEW.provider = 'stripe' THEN
    RAISE EXCEPTION 'Les paiements Stripe ne peuvent être enregistrés ou confirmés que par le serveur authentifié.';
  END IF;

  v_actor_role := public.current_user_role();
  v_actor_status := public.current_user_account_status();
  v_can_verify := public.has_admin_permission('can_verify_local_payments');

  IF v_actor_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Compte non approuvé.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.merchant_id IS DISTINCT FROM v_actor_id
       OR NEW.status IS DISTINCT FROM 'pending_verification'
       OR NEW.verified_by IS NOT NULL
       OR NEW.verified_at IS NOT NULL
       OR NEW.verification_notes IS NOT NULL THEN
      RAISE EXCEPTION 'Un paiement soumis par client doit démarrer en pending_verification sans validation préalable.';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  IF NOT (v_actor_role = 'direction' OR (v_actor_role = 'admin' AND v_can_verify)) THEN
    RAISE EXCEPTION 'Seule la Direction ou un Administrateur habilité peut vérifier un paiement local.';
  END IF;

  IF OLD.status IS DISTINCT FROM 'pending_verification' THEN
    RAISE EXCEPTION 'Un paiement déjà traité (%) ne peut plus être modifié.', OLD.status;
  END IF;

  IF NEW.status NOT IN ('confirmed', 'rejected') THEN
    RAISE EXCEPTION 'Transition de paiement non autorisée (% -> %).', OLD.status, NEW.status;
  END IF;

  IF NEW.subscription_id IS DISTINCT FROM OLD.subscription_id
     OR NEW.merchant_id IS DISTINCT FROM OLD.merchant_id
     OR NEW.plan_code IS DISTINCT FROM OLD.plan_code
     OR NEW.amount_xaf IS DISTINCT FROM OLD.amount_xaf
     OR NEW.provider IS DISTINCT FROM OLD.provider
     OR NEW.external_reference IS DISTINCT FROM OLD.external_reference
     OR NEW.proof_storage_path IS DISTINCT FROM OLD.proof_storage_path THEN
    RAISE EXCEPTION 'Les caractéristiques initiales du paiement ne peuvent pas être altérées lors de la vérification.';
  END IF;

  IF NEW.verified_by IS DISTINCT FROM v_actor_id OR NEW.verified_at IS NULL THEN
    RAISE EXCEPTION 'La vérification doit enregistrer l''identifiant du vérificateur authentifié et la date.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_subscription_payments_protect_mutation
  BEFORE INSERT OR UPDATE ON public.subscription_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_subscription_payment_mutation();

-- Verrou SQL strict sur subscriptions :
-- Empêche toute activation directe ou prolongation sans paiement confirmé et vérifiable,
-- y compris par la Direction ou un Administrateur.
CREATE OR REPLACE FUNCTION public.enforce_subscription_activation_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile_role public.user_role;
  v_profile_status public.account_status;
  v_payment public.subscription_payments%ROWTYPE;
  v_expected_price bigint;
  v_verifier_role public.user_role;
  v_verifier_can boolean;
  v_requires_payment_verification boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'active'
       OR NEW.activated_payment_id IS NOT NULL
       OR NEW.activation_source IS NOT NULL
       OR NEW.activated_by IS NOT NULL
       OR NEW.activated_at IS NOT NULL THEN
      RAISE EXCEPTION 'Un abonnement ne peut pas être créé directement à l''état actif : il doit passer par un paiement confirmé.';
    END IF;
    RETURN NEW;
  END IF;

  -- Vérifie si la mise à jour tente d'activer, réactiver, changer le forfait actif ou prolonger la période
  IF NEW.status = 'active' AND (
       OLD.status IS DISTINCT FROM 'active'
       OR NEW.plan_code IS DISTINCT FROM OLD.plan_code
       OR NEW.current_period_start IS DISTINCT FROM OLD.current_period_start
       OR NEW.current_period_end IS DISTINCT FROM OLD.current_period_end
       OR NEW.activated_payment_id IS DISTINCT FROM OLD.activated_payment_id
       OR NEW.activation_source IS DISTINCT FROM OLD.activation_source
       OR NEW.activated_by IS DISTINCT FROM OLD.activated_by
       OR NEW.activated_at IS DISTINCT FROM OLD.activated_at
     ) THEN
    v_requires_payment_verification := true;
  END IF;

  IF NOT v_requires_payment_verification THEN
    -- Empêche d'effacer ou falsifier l'historique d'activation lors d'autres transitions
    IF NEW.activated_payment_id IS DISTINCT FROM OLD.activated_payment_id
       OR NEW.activation_source IS DISTINCT FROM OLD.activation_source
       OR NEW.activated_by IS DISTINCT FROM OLD.activated_by
       OR NEW.activated_at IS DISTINCT FROM OLD.activated_at THEN
      RAISE EXCEPTION 'Les métadonnées de traçabilité d''activation sont protégées.';
    END IF;
    RETURN NEW;
  END IF;

  -- Seule la fonction déclenchée par un paiement confirmé (sur subscription_payments)
  -- est autorisée à passer un abonnement à 'active'.
  IF NOT (
    pg_trigger_depth() >= 2
    AND current_setting('livret_express.activating_subscription', true) = 'on'
  ) THEN
    RAISE EXCEPTION 'Activation directe interdite : un abonnement ne peut devenir actif que via la confirmation vérifiable d''un paiement.';
  END IF;

  SELECT role, account_status
  INTO v_profile_role, v_profile_status
  FROM public.profiles
  WHERE id = NEW.merchant_id;

  IF v_profile_status IS DISTINCT FROM 'approved'
     OR v_profile_role NOT IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max') THEN
    RAISE EXCEPTION 'Le dossier KYC du commerçant doit être approuvé avant l''activation de l''abonnement.';
  END IF;

  IF NEW.activated_payment_id IS NULL OR NEW.activation_source IS NULL OR NEW.activated_at IS NULL THEN
    RAISE EXCEPTION 'Activation refusée : paiement et source d''activation obligatoires.';
  END IF;

  SELECT * INTO v_payment
  FROM public.subscription_payments
  WHERE id = NEW.activated_payment_id;

  IF NOT FOUND
     OR v_payment.status IS DISTINCT FROM 'confirmed'
     OR v_payment.subscription_id IS DISTINCT FROM NEW.id
     OR v_payment.merchant_id IS DISTINCT FROM NEW.merchant_id
     OR v_payment.plan_code IS DISTINCT FROM NEW.plan_code THEN
    RAISE EXCEPTION 'Le paiement référencé ne correspond pas à un paiement confirmé pour ce commerçant, cet abonnement et ce forfait.';
  END IF;

  SELECT monthly_price_xaf INTO v_expected_price
  FROM public.subscription_plans
  WHERE code = NEW.plan_code AND is_active = true;

  IF v_expected_price IS NULL OR v_payment.amount_xaf <> v_expected_price THEN
    RAISE EXCEPTION 'Le montant du paiement confirmé ne correspond pas au tarif du forfait.';
  END IF;

  IF v_payment.provider = 'stripe' THEN
    IF NEW.activation_source IS DISTINCT FROM 'stripe_server_webhook'
       OR v_payment.external_reference IS NULL THEN
      RAISE EXCEPTION 'Origine d''activation Stripe invalide.';
    END IF;
  ELSE
    IF NEW.activation_source IS DISTINCT FROM 'local_payment_verified'
       OR v_payment.verified_by IS NULL
       OR v_payment.verified_at IS NULL
       OR NEW.activated_by IS DISTINCT FROM v_payment.verified_by THEN
      RAISE EXCEPTION 'Origine d''activation locale ou vérificateur invalide.';
    END IF;

    SELECT p.role, COALESCE(ap.can_verify_local_payments, false)
    INTO v_verifier_role, v_verifier_can
    FROM public.profiles p
    LEFT JOIN public.admin_permissions ap ON ap.admin_id = p.id
    WHERE p.id = v_payment.verified_by AND p.account_status = 'approved';

    IF NOT (v_verifier_role = 'direction' OR (v_verifier_role = 'admin' AND v_verifier_can)) THEN
      RAISE EXCEPTION 'Vérificateur du paiement local non habilité.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_subscriptions_enforce_activation
  BEFORE INSERT OR UPDATE ON public.subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_subscription_activation_integrity();

-- Active automatiquement l'abonnement uniquement lorsqu'un paiement passe à 'confirmed'
-- et enregistre la traçabilité complète dans subscriptions et audit_logs.
CREATE OR REPLACE FUNCTION public.activate_subscription_from_confirmed_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub public.subscriptions%ROWTYPE;
  v_period_start timestamptz;
  v_period_end timestamptz;
  v_source public.subscription_activation_source;
  v_actor_id uuid;
  v_actor_role public.user_role;
BEGIN
  IF NEW.status <> 'confirmed' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'confirmed' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_sub FROM public.subscriptions WHERE id = NEW.subscription_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Abonnement introuvable lors de l''activation.';
  END IF;

  IF NEW.provider = 'stripe' THEN
    v_source := 'stripe_server_webhook';
    v_actor_id := NULL;
    v_actor_role := NULL;
  ELSE
    v_source := 'local_payment_verified';
    v_actor_id := NEW.verified_by;
    SELECT role INTO v_actor_role FROM public.profiles WHERE id = NEW.verified_by;
  END IF;

  IF NEW.billing_period_start IS NOT NULL AND NEW.billing_period_end IS NOT NULL THEN
    v_period_start := NEW.billing_period_start;
    v_period_end := NEW.billing_period_end;
  ELSIF v_sub.status = 'active' AND v_sub.current_period_end IS NOT NULL AND v_sub.current_period_end > now() THEN
    v_period_start := v_sub.current_period_end;
    v_period_end := v_sub.current_period_end + interval '1 month';
  ELSE
    v_period_start := now();
    v_period_end := now() + interval '1 month';
  END IF;

  PERFORM set_config('livret_express.activating_subscription', 'on', true);

  UPDATE public.subscriptions
  SET status = 'active',
      plan_code = NEW.plan_code,
      payment_channel = CASE
        WHEN NEW.provider = 'stripe' THEN 'stripe_optional'::public.payment_channel
        ELSE 'manual_local'::public.payment_channel
      END,
      current_period_start = v_period_start,
      current_period_end = v_period_end,
      grace_until = NULL,
      cancel_at_period_end = false,
      canceled_at = NULL,
      activated_payment_id = NEW.id,
      activation_source = v_source,
      activated_by = v_actor_id,
      activated_at = now()
  WHERE id = NEW.subscription_id;

  PERFORM set_config('livret_express.activating_subscription', 'off', true);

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
    v_actor_role,
    'subscription_activated',
    'subscriptions',
    NEW.subscription_id::text,
    jsonb_build_object(
      'payment_id', NEW.id,
      'merchant_id', NEW.merchant_id,
      'plan_code', NEW.plan_code,
      'amount_xaf', NEW.amount_xaf,
      'provider', NEW.provider,
      'activation_source', v_source,
      'external_reference', NEW.external_reference,
      'period_start', v_period_start,
      'period_end', v_period_end
    )
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_subscription_payments_activate_subscription
  AFTER INSERT OR UPDATE OF status ON public.subscription_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.activate_subscription_from_confirmed_payment();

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

    PERFORM set_config('livret_express.syncing_merchant_role', 'on', true);

    UPDATE public.profiles
    SET role = v_target_role
    WHERE id = NEW.merchant_id
      AND role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max')
      AND role IS DISTINCT FROM v_target_role;

    PERFORM set_config('livret_express.syncing_merchant_role', 'off', true);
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
  SELECT CASE
    WHEN auth.uid() IS NOT NULL
         AND p_merchant_id <> auth.uid()
         AND NOT public.is_direction()
         AND NOT public.is_approved_admin()
      THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN public.subscriptions s ON s.merchant_id = p.id
      WHERE p.id = p_merchant_id
        AND p.account_status = 'approved'
        AND s.status = 'active'
    )
  END;
$$;

REVOKE ALL ON FUNCTION public.has_active_merchant_subscription(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_active_merchant_subscription(uuid) TO authenticated;
