-- ============================================================================
-- Migration 0002 : Dossiers d'inscription KYC, documents légaux et audit
-- Inscriptions publiques : Commerçant, Closer, Livreur (jamais auto-activées)
-- ============================================================================

CREATE TYPE public.kyc_doc_kind AS ENUM (
  'id_front',
  'id_back',
  'selfie'
);

CREATE TYPE public.application_status AS ENUM (
  'pending_review',
  'approved',
  'rejected'
);

CREATE TYPE public.legal_doc_type AS ENUM (
  'cgu',
  'privacy_policy'
);

-- Dossiers de candidature des utilisateurs inscrits publiquement
CREATE TABLE public.partner_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requested_role public.user_role NOT NULL CHECK (
    requested_role IN (
      'merchant_standard',
      'merchant_pro',
      'merchant_pro_max',
      'closer',
      'courier'
    )
  ),
  intended_plan_code text CHECK (
    intended_plan_code IS NULL
    OR intended_plan_code IN ('standard', 'pro', 'pro_max')
  ),
  -- Informations boutique (Commerçant)
  business_name text,
  business_category text,
  business_city text,
  business_district text,
  business_landmark text,
  -- Suggestions optionnelles configurables selon profil (Closer / Livreur)
  vehicle_type text,
  vehicle_plate text,
  preferred_zones jsonb NOT NULL DEFAULT '[]'::jsonb,
  closer_availability jsonb,
  closer_experience text,
  -- Cycle d'examen
  submission_number integer NOT NULL DEFAULT 1 CHECK (submission_number >= 1),
  status public.application_status NOT NULL DEFAULT 'pending_review',
  reviewed_by uuid REFERENCES public.profiles(id),
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT partner_applications_rejection_reason_check CHECK (
    status <> 'rejected'
    OR (rejection_reason IS NOT NULL AND char_length(trim(rejection_reason)) >= 5)
  ),
  CONSTRAINT partner_applications_review_trace_check CHECK (
    status = 'pending_review' OR (reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX uq_partner_applications_one_pending_per_user
  ON public.partner_applications(user_id)
  WHERE status = 'pending_review';

CREATE INDEX idx_partner_applications_user_status
  ON public.partner_applications(user_id, status);
CREATE INDEX idx_partner_applications_status_created
  ON public.partner_applications(status, created_at DESC);

CREATE TRIGGER trg_partner_applications_updated_at
  BEFORE UPDATE ON public.partner_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Empêche toute incohérence de rôle à la soumission et verrouille l'examen KYC
CREATE OR REPLACE FUNCTION public.validate_partner_application_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile_role public.user_role;
  v_is_internal boolean;
BEGIN
  SELECT role, is_internal_account
  INTO v_profile_role, v_is_internal
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF v_is_internal OR v_profile_role IN ('direction', 'admin') THEN
    RAISE EXCEPTION 'Un compte interne ne peut pas déposer de candidature partenaire.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF v_profile_role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max') THEN
      IF NEW.requested_role NOT IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max') THEN
        RAISE EXCEPTION 'Le rôle demandé ne correspond pas au profil commerçant.';
      END IF;
    ELSIF NEW.requested_role IS DISTINCT FROM v_profile_role THEN
      RAISE EXCEPTION 'Le rôle demandé ne correspond pas au profil du candidat.';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.requested_role IS DISTINCT FROM OLD.requested_role
       OR NEW.submission_number IS DISTINCT FROM OLD.submission_number THEN
      RAISE EXCEPTION 'Les champs d''identité de la candidature ne sont pas modifiables lors de l''examen.';
    END IF;

    IF auth.uid() IS NOT NULL AND NEW.user_id = auth.uid() THEN
      RAISE EXCEPTION 'Un candidat ne peut pas examiner ou approuver sa propre candidature.';
    END IF;

    IF NEW.status IN ('approved', 'rejected') AND auth.uid() IS NOT NULL
       AND NEW.reviewed_by IS DISTINCT FROM auth.uid() THEN
      RAISE EXCEPTION 'Le champ reviewed_by doit correspondre à l''examinateur authentifié.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_partner_application_lifecycle
  BEFORE INSERT OR UPDATE ON public.partner_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_partner_application_lifecycle();

-- Pièces d'identité recto/verso et selfie stockées dans le bucket privé kyc-documents
CREATE TABLE public.kyc_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.partner_applications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  doc_kind public.kyc_doc_kind NOT NULL,
  storage_path text NOT NULL,
  mime_type text NOT NULL,
  file_sha256 text,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_kyc_documents_app_kind UNIQUE (application_id, doc_kind)
);

CREATE INDEX idx_kyc_documents_user ON public.kyc_documents(user_id);

-- Versions officielles des CGU et de la Politique de confidentialité (publiées par la Direction)
CREATE TABLE public.legal_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_type public.legal_doc_type NOT NULL,
  version text NOT NULL CHECK (char_length(trim(version)) >= 1),
  title text NOT NULL,
  content_markdown text NOT NULL,
  content_sha256 text NOT NULL,
  is_current boolean NOT NULL DEFAULT false,
  published_by uuid NOT NULL REFERENCES public.profiles(id),
  published_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_legal_documents_type_version UNIQUE (doc_type, version)
);

CREATE UNIQUE INDEX uq_legal_documents_one_current_per_type
  ON public.legal_documents(doc_type)
  WHERE is_current = true;

-- Historique immuable des acceptations légales horodatées
CREATE TABLE public.legal_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  legal_document_id uuid NOT NULL REFERENCES public.legal_documents(id) ON DELETE RESTRICT,
  doc_type public.legal_doc_type NOT NULL,
  version_snapshot text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  ip_address inet,
  user_agent text,
  CONSTRAINT uq_legal_acceptances_user_doc UNIQUE (user_id, legal_document_id)
);

CREATE INDEX idx_legal_acceptances_user ON public.legal_acceptances(user_id, accepted_at DESC);

CREATE OR REPLACE FUNCTION public.validate_legal_acceptance_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doc public.legal_documents%ROWTYPE;
BEGIN
  SELECT * INTO v_doc FROM public.legal_documents WHERE id = NEW.legal_document_id;
  IF NOT FOUND OR v_doc.is_current = false THEN
    RAISE EXCEPTION 'Seule la version actuellement en vigueur d''un document légal peut être acceptée.';
  END IF;

  NEW.doc_type := v_doc.doc_type;
  NEW.version_snapshot := v_doc.version;
  NEW.accepted_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_legal_acceptances_snapshot
  BEFORE INSERT ON public.legal_acceptances
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_legal_acceptance_snapshot();

CREATE TRIGGER trg_legal_acceptances_immutable
  BEFORE UPDATE OR DELETE ON public.legal_acceptances
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_row_mutation();

-- Journal d'audit immuable des actions sensibles
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id),
  actor_role public.user_role,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_logs_actor ON public.audit_logs(actor_id, created_at DESC);

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_row_mutation();
