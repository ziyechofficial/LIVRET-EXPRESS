-- ============================================================================
-- Migration 0009 : Transactions atomiques RPC pour profil provisoire,
-- soumission et décision KYC
-- - ensure_provisional_partner_profile : crée/met à jour de façon sécurisée
--   un profil partenaire provisoire (pending_review) avant tout téléversement KYC.
-- - submit_kyc_application : complète le profil + consentements + candidature +
--   3 références de pièces privées dans une seule transaction atomique.
-- - review_kyc_application : approuve ou refuse un dossier KYC en mettant à jour
--   candidature, profil et audit_logs dans une seule transaction atomique,
--   en utilisant uniquement auth.uid() et en interdisant l'auto-examen.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.ensure_provisional_partner_profile(
  p_profile_choice text,
  p_full_name text,
  p_phone text,
  p_email text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_auth_email text;
  v_target_role public.user_role;
  v_existing public.profiles%ROWTYPE;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour initialiser le profil provisoire.';
  END IF;

  IF p_profile_choice NOT IN ('merchant', 'closer', 'courier') THEN
    RAISE EXCEPTION 'Seuls les profils publics Commerçant, Closer ou Livreur peuvent être initialisés ici.';
  END IF;

  v_target_role := CASE p_profile_choice
    WHEN 'merchant' THEN 'merchant_standard'::public.user_role
    WHEN 'closer' THEN 'closer'::public.user_role
    WHEN 'courier' THEN 'courier'::public.user_role
  END;

  SELECT email INTO v_auth_email FROM auth.users WHERE id = v_user_id;
  v_auth_email := lower(trim(COALESCE(NULLIF(p_email, ''), v_auth_email)));

  IF v_auth_email IS NULL OR char_length(v_auth_email) < 5 THEN
    RAISE EXCEPTION 'Adresse e-mail requise pour le profil provisoire.';
  END IF;

  SELECT * INTO v_existing FROM public.profiles WHERE id = v_user_id FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.profiles (
      id,
      role,
      full_name,
      phone,
      email,
      account_status,
      is_internal_account,
      created_by,
      approved_by,
      approved_at
    )
    VALUES (
      v_user_id,
      v_target_role,
      trim(p_full_name),
      trim(p_phone),
      v_auth_email,
      'pending_review',
      false,
      NULL,
      NULL,
      NULL
    );
    RETURN;
  END IF;

  IF v_existing.is_internal_account OR v_existing.role IN ('direction', 'admin') THEN
    RAISE EXCEPTION 'Action interdite sur un compte Direction ou Administrateur.';
  END IF;

  IF v_existing.account_status NOT IN ('pending_review', 'rejected') THEN
    RAISE EXCEPTION 'Ce compte est déjà traité et ne peut plus être modifié en profil provisoire.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.partner_applications WHERE user_id = v_user_id)
     AND v_existing.account_status = 'pending_review' THEN
    PERFORM set_config('livret_express.updating_provisional_role', 'on', true);

    UPDATE public.profiles
    SET role = v_target_role,
        full_name = trim(p_full_name),
        phone = trim(p_phone),
        email = v_auth_email
    WHERE id = v_user_id;

    PERFORM set_config('livret_express.updating_provisional_role', 'off', true);
  ELSE
    UPDATE public.profiles
    SET full_name = trim(p_full_name),
        phone = trim(p_phone)
    WHERE id = v_user_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_provisional_partner_profile(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_provisional_partner_profile(text, text, text, text) TO authenticated;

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
  p_docs jsonb DEFAULT '[]'::jsonb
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
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour soumettre un dossier KYC.';
  END IF;

  IF p_profile_choice NOT IN ('merchant', 'closer', 'courier') THEN
    RAISE EXCEPTION 'Profil public invalide : %.', p_profile_choice;
  END IF;

  IF jsonb_typeof(p_docs) <> 'array' OR jsonb_array_length(p_docs) <> 3 THEN
    RAISE EXCEPTION 'Les 3 pièces KYC (recto, verso, selfie) sont obligatoires.';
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
          city = trim(p_city),
          district = trim(p_district)
      WHERE id = v_user_id;

      PERFORM set_config('livret_express.updating_provisional_role', 'off', true);
    ELSE
      UPDATE public.profiles
      SET full_name = trim(p_full_name),
          phone = trim(p_phone),
          email = lower(trim(p_email)),
          city = trim(p_city),
          district = trim(p_district)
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
      trim(p_city),
      trim(p_district),
      'pending_review',
      false
    );
  END IF;

  -- Vérifie qu'aucune candidature en attente n'est déjà ouverte
  IF EXISTS (
    SELECT 1 FROM public.partner_applications
    WHERE user_id = v_user_id AND status = 'pending_review'
  ) THEN
    RAISE EXCEPTION 'Une candidature est déjà en cours de vérification pour ce compte.';
  END IF;

  -- Enregistre les consentements légaux en vigueur s'ils sont fournis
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

  IF v_distinct_kinds <> 3 THEN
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
      'profile_choice', p_profile_choice
    )
  );

  RETURN v_app_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb
) TO authenticated;


-- Décision KYC atomique côté base : met à jour candidature, profil, traces d'approbation/refus
-- et journal d'audit dans une seule transaction SQL.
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
    IF (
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
