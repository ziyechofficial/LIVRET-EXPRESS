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
  -- Les rôles Direction et Administrateur sont obligatoirement des comptes internes
  CONSTRAINT profiles_internal_roles_check CHECK (
    (role NOT IN ('direction', 'admin')) OR is_internal_account = true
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
