-- ============================================================================
-- Migration 0001 : Profils utilisateurs, permissions administrateurs et outils
-- LIVRET EXPRESS — Aucun profil Magasinier séparé (entrepôt géré par Admin)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Fonction utilitaire générique de mise à jour de updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Fonction utilitaire pour empêcher toute modification ou suppression sur les tables immuables
CREATE OR REPLACE FUNCTION public.prevent_row_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Modification ou suppression interdite sur la table immuable %', TG_TABLE_NAME;
END;
$$;

-- Types énumérés des rôles et statuts de compte (7 profils exacts au lancement)
CREATE TYPE public.user_role AS ENUM (
  'direction',
  'admin',
  'merchant_standard',
  'merchant_pro',
  'merchant_pro_max',
  'closer',
  'courier'
);

CREATE TYPE public.account_status AS ENUM (
  'pending_review',
  'approved',
  'rejected',
  'suspended'
);

-- Table principale des profils liée à auth.users
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone text NOT NULL UNIQUE CHECK (phone ~ '^\+235[0-9]{8}$'),
  email text NOT NULL UNIQUE CHECK (char_length(trim(email)) >= 5),
  city text,
  district text,
  account_status public.account_status NOT NULL DEFAULT 'pending_review',
  is_internal_account boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id),
  approved_by uuid REFERENCES public.profiles(id),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Les rôles Direction et Administrateur sont obligatoirement et exclusivement internes
  CONSTRAINT profiles_internal_roles_check CHECK (
    (role IN ('direction', 'admin')) = is_internal_account
  ),
  CONSTRAINT profiles_approval_trace_check CHECK (
    account_status <> 'approved' OR approved_at IS NOT NULL
  )
);

CREATE INDEX idx_profiles_role_status ON public.profiles(role, account_status);
CREATE INDEX idx_profiles_created_by ON public.profiles(created_by);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Permissions granulaires des Administrateurs (gérées exclusivement par la Direction)
-- Sépare les opérations terrain/entrepôt des pouvoirs financiers réservés à la Direction.
CREATE TABLE public.admin_permissions (
  admin_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  can_review_kyc boolean NOT NULL DEFAULT false,
  can_manage_warehouse boolean NOT NULL DEFAULT false,
  can_manage_zones boolean NOT NULL DEFAULT false,
  can_dispatch boolean NOT NULL DEFAULT false,
  can_approve_courier_fees boolean NOT NULL DEFAULT false,
  can_verify_local_payments boolean NOT NULL DEFAULT false,
  can_reconcile_cash boolean NOT NULL DEFAULT false,
  can_view_delivery_proofs boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_admin_permissions_updated_at
  BEFORE UPDATE ON public.admin_permissions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_admin_permissions_target()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_role public.user_role;
  v_actor_role public.user_role;
BEGIN
  SELECT role INTO v_target_role FROM public.profiles WHERE id = NEW.admin_id;
  IF v_target_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Les permissions admin_permissions ne peuvent cibler qu''un profil admin.';
  END IF;

  IF NEW.updated_by IS NOT NULL THEN
    SELECT role INTO v_actor_role FROM public.profiles WHERE id = NEW.updated_by;
    IF v_actor_role IS DISTINCT FROM 'direction' THEN
      RAISE EXCEPTION 'Seule la Direction peut attribuer ou modifier des permissions Administrateur.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_admin_permissions
  BEFORE INSERT OR UPDATE ON public.admin_permissions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_admin_permissions_target();

-- Fonctions de vérification de rôle et de permission utilisables dans les politiques RLS
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_user_account_status()
RETURNS public.account_status
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT account_status
  FROM public.profiles
  WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_internal()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT is_internal_account FROM public.profiles WHERE id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_created_by()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT created_by
  FROM public.profiles
  WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_user_approved_by()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT approved_by
  FROM public.profiles
  WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_user_approved_at()
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT approved_at
  FROM public.profiles
  WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_approved_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND account_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_direction()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'direction'
      AND account_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND account_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_merchant()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max')
      AND account_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_admin_permission(p_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.admin_permissions ap ON ap.admin_id = p.id
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
      AND p.account_status = 'approved'
      AND CASE p_permission
        WHEN 'can_review_kyc' THEN ap.can_review_kyc
        WHEN 'can_manage_warehouse' THEN ap.can_manage_warehouse
        WHEN 'can_manage_zones' THEN ap.can_manage_zones
        WHEN 'can_dispatch' THEN ap.can_dispatch
        WHEN 'can_approve_courier_fees' THEN ap.can_approve_courier_fees
        WHEN 'can_verify_local_payments' THEN ap.can_verify_local_payments
        WHEN 'can_reconcile_cash' THEN ap.can_reconcile_cash
        WHEN 'can_view_delivery_proofs' THEN ap.can_view_delivery_proofs
        ELSE false
      END
  );
$$;

-- Verrou colonne par colonne sur UPDATE de profiles (SECURITY INVOKER) :
-- En mode SECURITY INVOKER, current_user reflète réellement l'appelant (authenticated/anon vs
-- déclencheur interne SECURITY DEFINER ou rôle serveur).
-- Empêche toute auto-élévation de rôle, auto-approbation ou altération de champs Direction/KYC.
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_role public.user_role;
  v_actor_status public.account_status;
  v_can_review_kyc boolean;
BEGIN
  -- Autorise uniquement la synchronisation interne du forfait commerçant déclenchée
  -- depuis sync_merchant_role_from_subscription() (SECURITY DEFINER), sans toucher aux autres champs.
  IF pg_trigger_depth() >= 2
     AND current_setting('livret_express.syncing_merchant_role', true) = 'on'
     AND current_user NOT IN ('authenticated', 'anon') THEN
    IF NEW.role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max')
       AND OLD.role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max')
       AND NEW.account_status IS NOT DISTINCT FROM OLD.account_status
       AND NEW.is_internal_account IS NOT DISTINCT FROM OLD.is_internal_account
       AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
       AND NEW.approved_by IS NOT DISTINCT FROM OLD.approved_by
       AND NEW.approved_at IS NOT DISTINCT FROM OLD.approved_at THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Synchronisation de forfait non conforme sur le profil.';
  END IF;

  -- Autorise uniquement l'ajustement du profil public provisoire avant le dépôt
  -- de la première candidature KYC (appelé via ensure_provisional_partner_profile / submit_kyc_application).
  IF current_user NOT IN ('authenticated', 'anon')
     AND current_setting('livret_express.updating_provisional_role', true) = 'on'
     AND OLD.account_status = 'pending_review'
     AND NEW.account_status = 'pending_review'
     AND OLD.is_internal_account = false
     AND NEW.is_internal_account = false
     AND OLD.role IN ('merchant_standard', 'closer', 'courier')
     AND NEW.role IN ('merchant_standard', 'closer', 'courier')
     AND NEW.approved_by IS NULL
     AND NEW.approved_at IS NULL
     AND NEW.created_by IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.partner_applications WHERE user_id = OLD.id
     ) THEN
    RETURN NEW;
  END IF;

  -- Maintenance directe côté serveur / migration sans contexte utilisateur JWT
  IF auth.uid() IS NULL AND current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour modifier un profil.';
  END IF;

  v_actor_role := public.current_user_role();
  v_actor_status := public.current_user_account_status();
  v_can_review_kyc := public.has_admin_permission('can_review_kyc');

  IF v_actor_role = 'direction' AND v_actor_status = 'approved' THEN
    RETURN NEW;
  END IF;

  -- Un utilisateur qui modifie son propre profil ne peut jamais changer ses champs sensibles
  IF v_actor_id = OLD.id THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.is_internal_account IS DISTINCT FROM OLD.is_internal_account
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
      RAISE EXCEPTION 'Modification des champs de rôle, d''approbation ou internes interdite.';
    END IF;
    RETURN NEW;
  END IF;

  -- Un Administrateur habilité KYC ne peut traiter que la décision sur un dossier partenaire tiers
  IF v_actor_role = 'admin' AND v_actor_status = 'approved' AND v_can_review_kyc THEN
    IF OLD.role IN ('direction', 'admin') OR OLD.is_internal_account THEN
      RAISE EXCEPTION 'Un Administrateur ne peut pas modifier un compte Direction ou Administrateur.';
    END IF;

    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_internal_account IS DISTINCT FROM OLD.is_internal_account
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.full_name IS DISTINCT FROM OLD.full_name
       OR NEW.phone IS DISTINCT FROM OLD.phone
       OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Seule la décision de validation du compte partenaire est autorisée lors de l''examen KYC.';
    END IF;

    IF NEW.account_status = 'approved' AND NEW.approved_by IS DISTINCT FROM v_actor_id THEN
      RAISE EXCEPTION 'Le champ approved_by doit correspondre à l''administrateur authentifié.';
    END IF;

    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Action non autorisée sur ce profil.';
END;
$$;

CREATE TRIGGER trg_profiles_protect_sensitive_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_sensitive_columns();

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_account_status() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_is_internal() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_created_by() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_approved_by() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_approved_at() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_approved_user() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_direction() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_approved_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_approved_merchant() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_admin_permission(text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.current_user_account_status() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.current_user_is_internal() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.current_user_created_by() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.current_user_approved_by() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.current_user_approved_at() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_user() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_direction() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_admin() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_merchant() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.has_admin_permission(text) TO authenticated, anon;
