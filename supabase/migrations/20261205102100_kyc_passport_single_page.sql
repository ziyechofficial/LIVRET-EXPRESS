-- ============================================================================
-- Migration 0021 : Prise en charge Passeport (1 seule capture) vs NNI (recto/verso)
-- ============================================================================

ALTER TABLE public.partner_applications
  ADD COLUMN IF NOT EXISTS id_document_type text NOT NULL DEFAULT 'nni'
  CHECK (id_document_type IN ('nni', 'passport'));

-- Mise à jour de submit_kyc_application avec p_id_document_type ('nni' | 'passport')
DROP FUNCTION IF EXISTS public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb
);

CREATE OR REPLACE FUNCTION public.submit_kyc_application(
  p_profile_choice text,
  p_full_name text,
  p_phone text,
  p_email text,
  p_city text,
  p_district text,
  p_intended_plan_code text DEFAULT NULL,
  p_business_name text DEFAULT NULL,
  p_business_category text DEFAULT NULL,
  p_business_city text DEFAULT NULL,
  p_business_district text DEFAULT NULL,
  p_business_landmark text DEFAULT NULL,
  p_vehicle_type text DEFAULT NULL,
  p_vehicle_plate text DEFAULT NULL,
  p_preferred_zones jsonb DEFAULT '[]'::jsonb,
  p_closer_availability jsonb DEFAULT NULL,
  p_closer_experience text DEFAULT NULL,
  p_cgu_document_id uuid DEFAULT NULL,
  p_privacy_document_id uuid DEFAULT NULL,
  p_docs jsonb DEFAULT '[]'::jsonb,
  p_id_document_type text DEFAULT 'nni'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_existing_profile public.profiles%ROWTYPE;
  v_has_profile boolean := false;
  v_target_role public.user_role;
  v_next_submission integer;
  v_app_id uuid;
  v_cgu_doc public.legal_documents%ROWTYPE;
  v_privacy_doc public.legal_documents%ROWTYPE;
  v_has_cgu boolean := false;
  v_has_privacy boolean := false;
  v_doc jsonb;
  v_doc_kind public.kyc_doc_kind;
  v_storage_path text;
  v_mime_type text;
  v_file_sha text;
  v_distinct_kinds integer;
  v_id_doc_type text;
  v_expected_docs integer;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour soumettre un dossier KYC.';
  END IF;

  IF p_profile_choice NOT IN ('merchant', 'closer', 'courier') THEN
    RAISE EXCEPTION 'Profil public invalide : %.', p_profile_choice;
  END IF;

  v_id_doc_type := lower(trim(COALESCE(p_id_document_type, 'nni')));
  IF v_id_doc_type NOT IN ('nni', 'passport') THEN
    RAISE EXCEPTION 'Type de pièce d''identité invalide : %.', p_id_document_type;
  END IF;

  v_expected_docs := CASE WHEN v_id_doc_type = 'passport' THEN 2 ELSE 3 END;

  IF jsonb_typeof(p_docs) <> 'array' OR jsonb_array_length(p_docs) <> v_expected_docs THEN
    IF v_id_doc_type = 'passport' THEN
      RAISE EXCEPTION 'Les 2 captures (page d''identité du passeport et selfie) sont obligatoires.';
    ELSE
      RAISE EXCEPTION 'Les 3 pièces KYC (recto, verso et selfie) sont obligatoires.';
    END IF;
  END IF;

  v_target_role := CASE p_profile_choice
    WHEN 'merchant' THEN 'merchant_standard'::public.user_role
    WHEN 'closer' THEN 'closer'::public.user_role
    WHEN 'courier' THEN 'courier'::public.user_role
  END;

  -- Vérifie ou crée le profil partenaire (sans jamais toucher un compte interne)
  SELECT * INTO v_existing_profile FROM public.profiles WHERE id = v_user_id FOR UPDATE;
  v_has_profile := FOUND;

  IF v_has_profile THEN
    IF v_existing_profile.is_internal_account
       OR v_existing_profile.role IN ('direction', 'admin') THEN
      RAISE EXCEPTION 'Un compte interne ne peut pas soumettre une candidature partenaire.';
    END IF;

    IF v_existing_profile.account_status NOT IN ('pending_review', 'rejected') THEN
      RAISE EXCEPTION 'Ce compte n''est pas éligible à une soumission KYC (%).', v_existing_profile.account_status;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.partner_applications WHERE user_id = v_user_id)
       AND v_existing_profile.account_status = 'pending_review'
       AND v_existing_profile.role IS DISTINCT FROM v_target_role THEN
      PERFORM set_config('livret_express.updating_provisional_role', 'on', true);

      UPDATE public.profiles
      SET role = v_target_role,
          full_name = trim(p_full_name),
          phone = trim(p_phone),
          email = lower(trim(p_email)),
          city = NULLIF(trim(COALESCE(p_city, '')), ''),
          district = NULLIF(trim(COALESCE(p_district, '')), '')
      WHERE id = v_user_id;

      PERFORM set_config('livret_express.updating_provisional_role', 'off', true);
    ELSE
      UPDATE public.profiles
      SET full_name = trim(p_full_name),
          phone = trim(p_phone),
          email = lower(trim(p_email)),
          city = NULLIF(trim(COALESCE(p_city, '')), ''),
          district = NULLIF(trim(COALESCE(p_district, '')), '')
      WHERE id = v_user_id;

      v_target_role := v_existing_profile.role;
    END IF;
  ELSE
    INSERT INTO public.profiles (
      id,
      role,
      full_name,
      phone,
      email,
      city,
      district,
      account_status,
      is_internal_account
    )
    VALUES (
      v_user_id,
      v_target_role,
      trim(p_full_name),
      trim(p_phone),
      lower(trim(p_email)),
      NULLIF(trim(COALESCE(p_city, '')), ''),
      NULLIF(trim(COALESCE(p_district, '')), ''),
      'pending_review',
      false
    );
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.partner_applications
    WHERE user_id = v_user_id AND status = 'pending_review'
  ) THEN
    RAISE EXCEPTION 'Une candidature est déjà en cours de vérification pour ce compte.';
  END IF;

  IF p_cgu_document_id IS NOT NULL THEN
    SELECT * INTO v_cgu_doc
    FROM public.legal_documents
    WHERE id = p_cgu_document_id AND doc_type = 'cgu' AND is_current = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La version des Conditions Générales sélectionnée n''est plus en vigueur.';
    END IF;

    INSERT INTO public.legal_acceptances (user_id, legal_document_id, doc_type, version_snapshot)
    VALUES (v_user_id, v_cgu_doc.id, v_cgu_doc.doc_type, v_cgu_doc.version)
    ON CONFLICT (user_id, legal_document_id) DO NOTHING;
  END IF;

  IF p_privacy_document_id IS NOT NULL THEN
    SELECT * INTO v_privacy_doc
    FROM public.legal_documents
    WHERE id = p_privacy_document_id AND doc_type = 'privacy_policy' AND is_current = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La version de la Politique de confidentialité sélectionnée n''est plus en vigueur.';
    END IF;

    INSERT INTO public.legal_acceptances (user_id, legal_document_id, doc_type, version_snapshot)
    VALUES (v_user_id, v_privacy_doc.id, v_privacy_doc.doc_type, v_privacy_doc.version)
    ON CONFLICT (user_id, legal_document_id) DO NOTHING;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.legal_acceptances la
    JOIN public.legal_documents ld ON ld.id = la.legal_document_id
    WHERE la.user_id = v_user_id AND la.doc_type = 'cgu' AND ld.is_current = true
  ) INTO v_has_cgu;

  SELECT EXISTS (
    SELECT 1 FROM public.legal_acceptances la
    JOIN public.legal_documents ld ON ld.id = la.legal_document_id
    WHERE la.user_id = v_user_id AND la.doc_type = 'privacy_policy' AND ld.is_current = true
  ) INTO v_has_privacy;

  IF NOT (v_has_cgu AND v_has_privacy) THEN
    RAISE EXCEPTION 'L''acceptation des versions actives des CGU et de la Politique de confidentialité est requise.';
  END IF;

  SELECT COALESCE(MAX(submission_number), 0) + 1
  INTO v_next_submission
  FROM public.partner_applications
  WHERE user_id = v_user_id;

  INSERT INTO public.partner_applications (
    user_id,
    requested_role,
    id_document_type,
    intended_plan_code,
    business_name,
    business_category,
    business_city,
    business_district,
    business_landmark,
    vehicle_type,
    vehicle_plate,
    preferred_zones,
    closer_availability,
    closer_experience,
    submission_number,
    status
  )
  VALUES (
    v_user_id,
    v_target_role,
    v_id_doc_type,
    CASE WHEN p_profile_choice = 'merchant' THEN COALESCE(p_intended_plan_code, 'standard') ELSE NULL END,
    CASE WHEN p_profile_choice = 'merchant' THEN NULLIF(trim(COALESCE(p_business_name, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'merchant' THEN NULLIF(trim(COALESCE(p_business_category, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'merchant' THEN NULLIF(trim(COALESCE(p_business_city, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'merchant' THEN NULLIF(trim(COALESCE(p_business_district, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'merchant' THEN NULLIF(trim(COALESCE(p_business_landmark, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'courier' THEN NULLIF(trim(COALESCE(p_vehicle_type, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'courier' THEN NULLIF(trim(COALESCE(p_vehicle_plate, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'courier' THEN COALESCE(p_preferred_zones, '[]'::jsonb) ELSE '[]'::jsonb END,
    CASE WHEN p_profile_choice = 'closer' THEN p_closer_availability ELSE NULL END,
    CASE WHEN p_profile_choice = 'closer' THEN NULLIF(trim(COALESCE(p_closer_experience, '')), '') ELSE NULL END,
    v_next_submission,
    'pending_review'
  )
  RETURNING id INTO v_app_id;

  FOR v_doc IN SELECT * FROM jsonb_array_elements(p_docs)
  LOOP
    v_doc_kind := (v_doc->>'doc_kind')::public.kyc_doc_kind;
    v_storage_path := v_doc->>'storage_path';
    v_mime_type := v_doc->>'mime_type';
    v_file_sha := NULLIF(v_doc->>'file_sha256', '');

    IF v_id_doc_type = 'passport' AND v_doc_kind = 'id_back' THEN
      RAISE EXCEPTION 'Un dossier Passeport ne demande pas de verso.';
    END IF;

    IF v_storage_path IS NULL OR v_storage_path NOT LIKE (v_user_id::text || '/%') THEN
      RAISE EXCEPTION 'Chemin de stockage KYC invalide : doit appartenir au dossier privé du candidat.';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM storage.objects so
      WHERE so.bucket_id = 'kyc-documents'
        AND so.name = v_storage_path
        AND (storage.foldername(so.name))[1] = v_user_id::text
    ) THEN
      RAISE EXCEPTION 'La pièce KYC (%) n''a pas été trouvée dans le stockage privé kyc-documents.', v_doc_kind;
    END IF;

    INSERT INTO public.kyc_documents (
      application_id,
      user_id,
      doc_kind,
      storage_path,
      mime_type,
      file_sha256
    )
    VALUES (
      v_app_id,
      v_user_id,
      v_doc_kind,
      v_storage_path,
      v_mime_type,
      v_file_sha
    );
  END LOOP;

  SELECT COUNT(DISTINCT doc_kind)
  INTO v_distinct_kinds
  FROM public.kyc_documents
  WHERE application_id = v_app_id;

  IF v_id_doc_type = 'passport' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.kyc_documents WHERE application_id = v_app_id AND doc_kind = 'id_front'
    ) OR NOT EXISTS (
      SELECT 1 FROM public.kyc_documents WHERE application_id = v_app_id AND doc_kind = 'selfie'
    ) THEN
      RAISE EXCEPTION 'Le passeport (photo) et le selfie en direct sont obligatoires.';
    END IF;
  ELSIF v_distinct_kinds <> 3 THEN
    RAISE EXCEPTION 'Les 3 types de pièces (id_front, id_back, selfie) sont requis.';
  END IF;

  INSERT INTO public.audit_logs (
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_user_id,
    v_target_role,
    'kyc_application_submitted',
    'partner_applications',
    v_app_id::text,
    jsonb_build_object(
      'submission_number', v_next_submission,
      'profile_choice', p_profile_choice,
      'id_document_type', v_id_doc_type
    )
  );

  RETURN v_app_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb, text
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb, text
) TO authenticated;


-- Mise à jour de review_kyc_application pour accepter Passeport (2 pièces) ou NNI (3 pièces)
CREATE OR REPLACE FUNCTION public.review_kyc_application(
  p_application_id uuid,
  p_decision text,
  p_rejection_reason text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reviewer_id uuid;
  v_reviewer_role public.user_role;
  v_reviewer_status public.account_status;
  v_can_review_kyc boolean;
  v_app public.partner_applications%ROWTYPE;
  v_applicant public.profiles%ROWTYPE;
  v_now timestamptz := now();
  v_clean_reason text;
BEGIN
  v_reviewer_id := auth.uid();
  IF v_reviewer_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour statuer sur un dossier KYC.';
  END IF;

  SELECT p.role, p.account_status, COALESCE(ap.can_review_kyc, false)
  INTO v_reviewer_role, v_reviewer_status, v_can_review_kyc
  FROM public.profiles p
  LEFT JOIN public.admin_permissions ap ON ap.admin_id = p.id
  WHERE p.id = v_reviewer_id;

  IF v_reviewer_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Votre compte examinateur n''est pas actif.';
  END IF;

  IF NOT (v_reviewer_role = 'direction' OR (v_reviewer_role = 'admin' AND v_can_review_kyc)) THEN
    RAISE EXCEPTION 'Permission insuffisante : accès réservé à la Direction ou à un Administrateur habilité KYC.';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Décision invalide : %.', p_decision;
  END IF;

  v_clean_reason := NULLIF(trim(COALESCE(p_rejection_reason, '')), '');
  IF p_decision = 'rejected' AND (v_clean_reason IS NULL OR char_length(v_clean_reason) < 5) THEN
    RAISE EXCEPTION 'Un motif d''au moins 5 caractères est obligatoire en cas de refus.';
  END IF;

  SELECT * INTO v_app
  FROM public.partner_applications
  WHERE id = p_application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Dossier de candidature introuvable.';
  END IF;

  IF v_app.user_id = v_reviewer_id THEN
    RAISE EXCEPTION 'Auto-examen interdit : vous ne pouvez pas examiner votre propre dossier.';
  END IF;

  IF v_app.status IS DISTINCT FROM 'pending_review' THEN
    RAISE EXCEPTION 'Ce dossier a déjà été traité (%).', v_app.status;
  END IF;

  IF p_decision = 'approved' THEN
    IF v_app.id_document_type = 'passport' THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.kyc_documents WHERE application_id = v_app.id AND doc_kind = 'id_front'
      ) OR NOT EXISTS (
        SELECT 1 FROM public.kyc_documents WHERE application_id = v_app.id AND doc_kind = 'selfie'
      ) THEN
        RAISE EXCEPTION 'Impossible d''approuver un dossier Passeport dont la photo du passeport ou le selfie manque.';
      END IF;
    ELSIF (
      SELECT COUNT(DISTINCT doc_kind)
      FROM public.kyc_documents
      WHERE application_id = v_app.id
    ) < 3 THEN
      RAISE EXCEPTION 'Impossible d''approuver un dossier dont les 3 pièces KYC sont incomplètes.';
    END IF;
  END IF;

  SELECT * INTO v_applicant
  FROM public.profiles
  WHERE id = v_app.user_id
  FOR UPDATE;

  IF NOT FOUND OR v_applicant.is_internal_account OR v_applicant.role IN ('direction', 'admin') THEN
    RAISE EXCEPTION 'Compte candidat introuvable ou non éligible.';
  END IF;

  UPDATE public.partner_applications
  SET status = p_decision::public.application_status,
      reviewed_by = v_reviewer_id,
      reviewed_at = v_now,
      rejection_reason = CASE WHEN p_decision = 'rejected' THEN v_clean_reason ELSE NULL END
  WHERE id = v_app.id;

  IF p_decision = 'approved' THEN
    UPDATE public.profiles
    SET account_status = 'approved',
        approved_by = v_reviewer_id,
        approved_at = v_now
    WHERE id = v_app.user_id;
  ELSE
    UPDATE public.profiles
    SET account_status = 'rejected',
        approved_by = NULL,
        approved_at = NULL
    WHERE id = v_app.user_id;
  END IF;

  INSERT INTO public.audit_logs (
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    metadata
  )
  VALUES (
    v_reviewer_id,
    v_reviewer_role,
    CASE
      WHEN p_decision = 'approved' THEN 'kyc_application_approved'
      ELSE 'kyc_application_rejected'
    END,
    'partner_applications',
    v_app.id::text,
    jsonb_build_object(
      'applicant_user_id', v_app.user_id,
      'submission_number', v_app.submission_number,
      'rejection_reason', CASE WHEN p_decision = 'rejected' THEN v_clean_reason ELSE NULL END
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.review_kyc_application(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_kyc_application(uuid, text, text) TO authenticated;
