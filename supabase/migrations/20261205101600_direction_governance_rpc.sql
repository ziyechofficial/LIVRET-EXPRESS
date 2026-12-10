-- ============================================================================
-- Migration 0016 : Outils de gouvernance Direction & Zones géographiques
--   1. Gestion sécurisée des permissions Administrateur (Direction uniquement)
--   2. Brouillons, publication et immuabilité historique des documents légaux
--   3. Gestion sécurisée des zones géographiques (Direction / can_manage_zones)
--      avec blocage de désactivation si des commandes en cours utilisent la zone
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PERMISSIONS ADMINISTRATEUR (Direction approuvée uniquement)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.direction_update_admin_permissions(
  p_admin_id uuid,
  p_can_review_kyc boolean,
  p_can_manage_warehouse boolean,
  p_can_manage_zones boolean,
  p_can_dispatch boolean,
  p_can_approve_courier_fees boolean,
  p_can_verify_local_payments boolean,
  p_can_reconcile_cash boolean,
  p_can_view_delivery_proofs boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_target public.profiles%ROWTYPE;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND
     OR v_actor.role IS DISTINCT FROM 'direction'
     OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Seule la Direction approuvée peut modifier les permissions Administrateur.';
  END IF;

  IF p_admin_id IS NULL THEN
    RAISE EXCEPTION 'Identifiant Administrateur manquant.';
  END IF;

  SELECT * INTO v_target FROM public.profiles WHERE id = p_admin_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compte Administrateur introuvable.';
  END IF;

  IF v_target.role IS DISTINCT FROM 'admin' OR v_target.is_internal_account IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Les permissions ne peuvent cibler qu''un compte interne Administrateur déjà existant (aucune promotion de partenaire).';
  END IF;

  INSERT INTO public.admin_permissions (
    admin_id,
    can_review_kyc,
    can_manage_warehouse,
    can_manage_zones,
    can_dispatch,
    can_approve_courier_fees,
    can_verify_local_payments,
    can_reconcile_cash,
    can_view_delivery_proofs,
    updated_by,
    updated_at
  )
  VALUES (
    p_admin_id,
    COALESCE(p_can_review_kyc, false),
    COALESCE(p_can_manage_warehouse, false),
    COALESCE(p_can_manage_zones, false),
    COALESCE(p_can_dispatch, false),
    COALESCE(p_can_approve_courier_fees, false),
    COALESCE(p_can_verify_local_payments, false),
    COALESCE(p_can_reconcile_cash, false),
    COALESCE(p_can_view_delivery_proofs, false),
    v_actor_id,
    timezone('utc', now())
  )
  ON CONFLICT (admin_id) DO UPDATE SET
    can_review_kyc = EXCLUDED.can_review_kyc,
    can_manage_warehouse = EXCLUDED.can_manage_warehouse,
    can_manage_zones = EXCLUDED.can_manage_zones,
    can_dispatch = EXCLUDED.can_dispatch,
    can_approve_courier_fees = EXCLUDED.can_approve_courier_fees,
    can_verify_local_payments = EXCLUDED.can_verify_local_payments,
    can_reconcile_cash = EXCLUDED.can_reconcile_cash,
    can_view_delivery_proofs = EXCLUDED.can_view_delivery_proofs,
    updated_by = v_actor_id,
    updated_at = timezone('utc', now());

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
    'direction',
    'admin_permissions_updated',
    'admin_permissions',
    p_admin_id::text,
    jsonb_build_object(
      'target_email', v_target.email,
      'target_name', v_target.full_name,
      'can_review_kyc', COALESCE(p_can_review_kyc, false),
      'can_manage_warehouse', COALESCE(p_can_manage_warehouse, false),
      'can_manage_zones', COALESCE(p_can_manage_zones, false),
      'can_dispatch', COALESCE(p_can_dispatch, false),
      'can_approve_courier_fees', COALESCE(p_can_approve_courier_fees, false),
      'can_verify_local_payments', COALESCE(p_can_verify_local_payments, false),
      'can_reconcile_cash', COALESCE(p_can_reconcile_cash, false),
      'can_view_delivery_proofs', COALESCE(p_can_view_delivery_proofs, false)
    )
  );

  RETURN jsonb_build_object(
    'admin_id', p_admin_id,
    'updated', true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.direction_update_admin_permissions(
  uuid, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.direction_update_admin_permissions(
  uuid, boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean
) TO authenticated;


-- ----------------------------------------------------------------------------
-- 2. DOCUMENTS LÉGAUX VERSIONNÉS (brouillons + publication immuable)
-- ----------------------------------------------------------------------------
ALTER TABLE public.legal_documents
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published'
    CHECK (status IN ('draft', 'published')),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'legal_documents_current_requires_published_check'
  ) THEN
    ALTER TABLE public.legal_documents
      ADD CONSTRAINT legal_documents_current_requires_published_check
      CHECK (NOT is_current OR status = 'published');
  END IF;
END;
$$;

-- Empêche toute altération rétroactive d'un document publié ou déjà accepté
CREATE OR REPLACE FUNCTION public.protect_published_legal_documents()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'published' OR EXISTS (
      SELECT 1 FROM public.legal_acceptances la WHERE la.legal_document_id = OLD.id
    ) THEN
      RAISE EXCEPTION 'Un document légal publié ou accepté ne peut pas être supprimé.';
    END IF;
    RETURN OLD;
  END IF;

  -- UPDATE :
  IF OLD.status = 'published' OR EXISTS (
    SELECT 1 FROM public.legal_acceptances la WHERE la.legal_document_id = OLD.id
  ) THEN
    IF NEW.doc_type IS DISTINCT FROM OLD.doc_type
       OR NEW.version IS DISTINCT FROM OLD.version
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.content_markdown IS DISTINCT FROM OLD.content_markdown
       OR NEW.content_sha256 IS DISTINCT FROM OLD.content_sha256
       OR NEW.published_by IS DISTINCT FROM OLD.published_by
       OR NEW.published_at IS DISTINCT FROM OLD.published_at
       OR NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Un document légal déjà publié ou accepté est immuable : publiez une nouvelle version.';
    END IF;
  END IF;

  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_legal_documents_protect_published'
  ) THEN
    CREATE TRIGGER trg_legal_documents_protect_published
      BEFORE UPDATE OR DELETE ON public.legal_documents
      FOR EACH ROW
      EXECUTE FUNCTION public.protect_published_legal_documents();
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.direction_save_legal_draft(
  p_doc_type public.legal_doc_type,
  p_version text,
  p_title text,
  p_content_markdown text,
  p_draft_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_clean_version text;
  v_clean_title text;
  v_clean_content text;
  v_sha256 text;
  v_existing public.legal_documents%ROWTYPE;
  v_doc_id uuid;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND
     OR v_actor.role IS DISTINCT FROM 'direction'
     OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Seule la Direction approuvée peut rédiger un brouillon légal.';
  END IF;

  v_clean_version := trim(COALESCE(p_version, ''));
  v_clean_title := trim(COALESCE(p_title, ''));
  v_clean_content := trim(COALESCE(p_content_markdown, ''));

  IF char_length(v_clean_version) < 1 THEN
    RAISE EXCEPTION 'Le numéro ou libellé de version est obligatoire.';
  END IF;
  IF char_length(v_clean_title) < 3 THEN
    RAISE EXCEPTION 'Le titre du document légal doit contenir au moins 3 caractères.';
  END IF;
  IF char_length(v_clean_content) < 20 THEN
    RAISE EXCEPTION 'Le texte officiel du document légal doit contenir au moins 20 caractères.';
  END IF;

  v_sha256 := encode(digest(v_clean_content, 'sha256'), 'hex');

  IF p_draft_id IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.legal_documents
    WHERE id = p_draft_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Brouillon introuvable.';
    END IF;
    IF v_existing.status IS DISTINCT FROM 'draft' OR v_existing.is_current THEN
      RAISE EXCEPTION 'Seul un brouillon non publié peut être modifié.';
    END IF;
    IF v_existing.doc_type IS DISTINCT FROM p_doc_type THEN
      RAISE EXCEPTION 'Le type de document d''un brouillon ne peut pas être changé.';
    END IF;

    UPDATE public.legal_documents
    SET
      version = v_clean_version,
      title = v_clean_title,
      content_markdown = v_clean_content,
      content_sha256 = v_sha256,
      published_by = v_actor_id,
      updated_at = timezone('utc', now())
    WHERE id = p_draft_id
    RETURNING id INTO v_doc_id;
  ELSE
    INSERT INTO public.legal_documents (
      doc_type,
      version,
      title,
      content_markdown,
      content_sha256,
      status,
      is_current,
      published_by
    )
    VALUES (
      p_doc_type,
      v_clean_version,
      v_clean_title,
      v_clean_content,
      v_sha256,
      'draft',
      false,
      v_actor_id
    )
    RETURNING id INTO v_doc_id;
  END IF;

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_actor_id, 'direction', 'legal_document_draft_saved', 'legal_documents', v_doc_id::text,
    jsonb_build_object('doc_type', p_doc_type, 'version', v_clean_version, 'title', v_clean_title)
  );

  RETURN v_doc_id;
END;
$$;

REVOKE ALL ON FUNCTION public.direction_save_legal_draft(
  public.legal_doc_type, text, text, text, uuid
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.direction_save_legal_draft(
  public.legal_doc_type, text, text, text, uuid
) TO authenticated;


CREATE OR REPLACE FUNCTION public.direction_publish_legal_document(
  p_doc_type public.legal_doc_type,
  p_version text DEFAULT NULL,
  p_title text DEFAULT NULL,
  p_content_markdown text DEFAULT NULL,
  p_draft_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_draft public.legal_documents%ROWTYPE;
  v_clean_version text;
  v_clean_title text;
  v_clean_content text;
  v_sha256 text;
  v_doc_id uuid;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND
     OR v_actor.role IS DISTINCT FROM 'direction'
     OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Seule la Direction approuvée peut publier un document légal.';
  END IF;

  IF p_draft_id IS NOT NULL THEN
    SELECT * INTO v_draft
    FROM public.legal_documents
    WHERE id = p_draft_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Brouillon introuvable.';
    END IF;
    IF v_draft.status IS DISTINCT FROM 'draft' OR v_draft.is_current THEN
      RAISE EXCEPTION 'Ce document est déjà publié ; créez ou rédigez une nouvelle version.';
    END IF;

    v_clean_version := trim(COALESCE(NULLIF(p_version, ''), v_draft.version));
    v_clean_title := trim(COALESCE(NULLIF(p_title, ''), v_draft.title));
    v_clean_content := trim(COALESCE(NULLIF(p_content_markdown, ''), v_draft.content_markdown));
  ELSE
    v_clean_version := trim(COALESCE(p_version, ''));
    v_clean_title := trim(COALESCE(p_title, ''));
    v_clean_content := trim(COALESCE(p_content_markdown, ''));
  END IF;

  IF char_length(v_clean_version) < 1 THEN
    RAISE EXCEPTION 'Le numéro ou libellé de version est obligatoire.';
  END IF;
  IF char_length(v_clean_title) < 3 THEN
    RAISE EXCEPTION 'Le titre du document légal doit contenir au moins 3 caractères.';
  END IF;
  IF char_length(v_clean_content) < 20 THEN
    RAISE EXCEPTION 'Le texte officiel du document légal doit contenir au moins 20 caractères.';
  END IF;

  v_sha256 := encode(digest(v_clean_content, 'sha256'), 'hex');

  -- Retire le statut actif de l'ancienne version sans jamais modifier son texte
  UPDATE public.legal_documents
  SET is_current = false
  WHERE doc_type = p_doc_type
    AND is_current = true;

  IF p_draft_id IS NOT NULL THEN
    UPDATE public.legal_documents
    SET
      version = v_clean_version,
      title = v_clean_title,
      content_markdown = v_clean_content,
      content_sha256 = v_sha256,
      status = 'published',
      is_current = true,
      published_by = v_actor_id,
      published_at = timezone('utc', now()),
      updated_at = timezone('utc', now())
    WHERE id = p_draft_id
    RETURNING id INTO v_doc_id;
  ELSE
    INSERT INTO public.legal_documents (
      doc_type,
      version,
      title,
      content_markdown,
      content_sha256,
      status,
      is_current,
      published_by,
      published_at
    )
    VALUES (
      p_doc_type,
      v_clean_version,
      v_clean_title,
      v_clean_content,
      v_sha256,
      'published',
      true,
      v_actor_id,
      timezone('utc', now())
    )
    RETURNING id INTO v_doc_id;
  END IF;

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_actor_id,
    'direction',
    'legal_document_published',
    'legal_documents',
    v_doc_id::text,
    jsonb_build_object(
      'doc_type', p_doc_type,
      'version', v_clean_version,
      'title', v_clean_title,
      'content_sha256', v_sha256
    )
  );

  RETURN v_doc_id;
END;
$$;

REVOKE ALL ON FUNCTION public.direction_publish_legal_document(
  public.legal_doc_type, text, text, text, uuid
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.direction_publish_legal_document(
  public.legal_doc_type, text, text, text, uuid
) TO authenticated;


-- ----------------------------------------------------------------------------
-- 3. ZONES GÉOGRAPHIQUES (Direction ou Admin can_manage_zones)
-- Empêche la désactivation si des commandes actives / en cours référencent la zone.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prevent_deactivate_geo_zone_with_active_orders()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.is_active = true AND NEW.is_active = false THEN
    IF EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.zone_id = OLD.id
        AND o.status NOT IN ('delivered', 'returned_to_merchant', 'canceled', 'refunded')
    ) THEN
      RAISE EXCEPTION 'Désactivation impossible : des commandes actives ou en cours utilisent encore cette zone (% — %).',
        OLD.city, OLD.district;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_geo_zones_prevent_deactivate_in_use'
  ) THEN
    CREATE TRIGGER trg_geo_zones_prevent_deactivate_in_use
      BEFORE UPDATE OF is_active ON public.geo_zones
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_deactivate_geo_zone_with_active_orders();
  END IF;
END;
$$;


CREATE OR REPLACE FUNCTION public.create_geo_zone(
  p_region text,
  p_city text,
  p_district text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_can_manage boolean := false;
  v_clean_region text;
  v_clean_city text;
  v_clean_district text;
  v_zone_id uuid;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Compte approuvé requis.';
  END IF;

  IF v_actor.role = 'direction' THEN
    v_can_manage := true;
  ELSIF v_actor.role = 'admin' THEN
    SELECT ap.can_manage_zones INTO v_can_manage
    FROM public.admin_permissions ap
    WHERE ap.admin_id = v_actor_id;
    v_can_manage := COALESCE(v_can_manage, false);
  END IF;

  IF NOT v_can_manage THEN
    RAISE EXCEPTION 'Permission insuffisante : accès réservé à la Direction ou à un Administrateur habilité (can_manage_zones).';
  END IF;

  v_clean_region := trim(COALESCE(p_region, ''));
  v_clean_city := trim(COALESCE(p_city, ''));
  v_clean_district := trim(COALESCE(p_district, ''));

  IF char_length(v_clean_region) < 2 OR char_length(v_clean_city) < 2 OR char_length(v_clean_district) < 2 THEN
    RAISE EXCEPTION 'La région, la ville et le quartier/district doivent contenir au moins 2 caractères.';
  END IF;

  INSERT INTO public.geo_zones (
    region,
    city,
    district,
    is_active,
    created_by
  )
  VALUES (
    v_clean_region,
    v_clean_city,
    v_clean_district,
    true,
    v_actor_id
  )
  RETURNING id INTO v_zone_id;

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_actor_id,
    v_actor.role,
    'geo_zone_created',
    'geo_zones',
    v_zone_id::text,
    jsonb_build_object('region', v_clean_region, 'city', v_clean_city, 'district', v_clean_district)
  );

  RETURN v_zone_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_geo_zone(text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_geo_zone(text, text, text) TO authenticated;


CREATE OR REPLACE FUNCTION public.set_geo_zone_active(
  p_zone_id uuid,
  p_is_active boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_can_manage boolean := false;
  v_zone public.geo_zones%ROWTYPE;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Compte approuvé requis.';
  END IF;

  IF v_actor.role = 'direction' THEN
    v_can_manage := true;
  ELSIF v_actor.role = 'admin' THEN
    SELECT ap.can_manage_zones INTO v_can_manage
    FROM public.admin_permissions ap
    WHERE ap.admin_id = v_actor_id;
    v_can_manage := COALESCE(v_can_manage, false);
  END IF;

  IF NOT v_can_manage THEN
    RAISE EXCEPTION 'Permission insuffisante : accès réservé à la Direction ou à un Administrateur habilité (can_manage_zones).';
  END IF;

  SELECT * INTO v_zone FROM public.geo_zones WHERE id = p_zone_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Zone géographique introuvable.';
  END IF;

  IF p_is_active = false AND EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.zone_id = v_zone.id
      AND o.status NOT IN ('delivered', 'returned_to_merchant', 'canceled', 'refunded')
  ) THEN
    RAISE EXCEPTION 'Désactivation impossible : des commandes actives ou en cours utilisent encore cette zone (% — %).',
      v_zone.city, v_zone.district;
  END IF;

  UPDATE public.geo_zones
  SET is_active = p_is_active,
      updated_at = timezone('utc', now())
  WHERE id = v_zone.id;

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_actor_id,
    v_actor.role,
    CASE WHEN p_is_active THEN 'geo_zone_activated' ELSE 'geo_zone_deactivated' END,
    'geo_zones',
    v_zone.id::text,
    jsonb_build_object('region', v_zone.region, 'city', v_zone.city, 'district', v_zone.district)
  );

  RETURN jsonb_build_object('zone_id', v_zone.id, 'is_active', p_is_active);
END;
$$;

REVOKE ALL ON FUNCTION public.set_geo_zone_active(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_geo_zone_active(uuid, boolean) TO authenticated;
