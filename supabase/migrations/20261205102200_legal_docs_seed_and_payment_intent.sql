-- ============================================================================
-- Migration 0022 : Publication initiale CGU / Confidentialité v1.0 et
-- mémorisation du mode de paiement souhaité (Mobile Money / Cash / Stripe)
-- ============================================================================

-- 1. Permet les documents légaux officiels initiaux avant création d'un compte Direction
ALTER TABLE public.legal_documents
  ALTER COLUMN published_by DROP NOT NULL;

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
SELECT
  'cgu'::public.legal_doc_type,
  '1.0',
  'Conditions Générales d''Utilisation — LIVRET EXPRESS',
  E'# Conditions Générales d''Utilisation (CGU) — LIVRET EXPRESS\n\n## 1. Objet\nLIVRET EXPRESS met à disposition des commerçants, livreurs et téléopérateurs (closers) au Tchad une plateforme de gestion des commandes, stocks, confirmations et livraisons.\n\n## 2. Vérification d''identité (KYC)\nTout compte partenaire doit fournir des informations exactes et des justificatifs capturés en direct (NNI recto/verso ou passeport, et selfie de vérification). Aucun compte partenaire n''est activé sans validation manuelle par notre équipe habilitée.\n\n## 3. Abonnements et paiements\nLes formules commerçants (Standard, PRO, PRO MAX) sont activées uniquement après approbation du dossier et confirmation du paiement (Mobile Money, espèces/agence ou Stripe).\n\n## 4. Obligations et conformité\nLes utilisateurs s''engagent à respecter les lois en vigueur en République du Tchad, à ne transmettre aucune marchandise illicite et à préserver la confidentialité des données clients.',
  encode(sha256(convert_to('cgu-v1.0-livret-express', 'UTF8')), 'hex'),
  'published',
  true,
  NULL
WHERE NOT EXISTS (
  SELECT 1
  FROM public.legal_documents
  WHERE doc_type = 'cgu'::public.legal_doc_type
    AND is_current = true
);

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
SELECT
  'privacy_policy'::public.legal_doc_type,
  '1.0',
  'Politique de Confidentialité — LIVRET EXPRESS',
  E'# Politique de Confidentialité — LIVRET EXPRESS\n\n## 1. Données collectées\nLIVRET EXPRESS collecte uniquement les données nécessaires à l''ouverture du compte partenaire, à la vérification d''identité KYC (pièce d''identité et selfie pris en direct), ainsi qu''à l''exécution des livraisons et de la comptabilité.\n\n## 2. Stockage sécurisé des pièces\nLes captures de pièces d''identité, selfies et justificatifs de paiement sont conservés dans un espace privé chiffré accessible uniquement aux personnes habilitées à la vérification KYC ou comptable.\n\n## 3. Traçabilité et droits\nChaque validation et consentement légal est horodaté dans le journal d''audit. Vous pouvez demander la mise à jour ou la fermeture de votre compte auprès du support officiel LIVRET EXPRESS.',
  encode(sha256(convert_to('privacy-v1.0-livret-express', 'UTF8')), 'hex'),
  'published',
  true,
  NULL
WHERE NOT EXISTS (
  SELECT 1
  FROM public.legal_documents
  WHERE doc_type = 'privacy_policy'::public.legal_doc_type
    AND is_current = true
);

-- 2. Intention de paiement sur partner_applications (Mobile Money / Cash / Stripe)
ALTER TABLE public.partner_applications
  ADD COLUMN IF NOT EXISTS intended_payment_provider public.payment_provider,
  ADD COLUMN IF NOT EXISTS intended_payment_reference text;

-- 3. Mise à jour de submit_kyc_application avec mode de paiement souhaité
DROP FUNCTION IF EXISTS public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb, text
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
  p_id_document_type text DEFAULT 'nni',
  p_intended_payment_provider text DEFAULT NULL,
  p_intended_payment_reference text DEFAULT NULL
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
  v_payment_provider public.payment_provider;
  v_payment_reference text;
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

  IF p_profile_choice = 'merchant' AND NULLIF(trim(COALESCE(p_intended_payment_provider, '')), '') IS NOT NULL THEN
    IF lower(trim(p_intended_payment_provider)) NOT IN ('airtel_money', 'moov_money', 'cash_agency', 'stripe', 'bank_transfer') THEN
      RAISE EXCEPTION 'Mode de paiement non reconnu : %.', p_intended_payment_provider;
    END IF;
    v_payment_provider := lower(trim(p_intended_payment_provider))::public.payment_provider;
    v_payment_reference := NULLIF(trim(COALESCE(p_intended_payment_reference, '')), '');
  ELSE
    v_payment_provider := NULL;
    v_payment_reference := NULL;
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
    intended_payment_provider,
    intended_payment_reference,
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
    v_payment_provider,
    v_payment_reference,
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
      'id_document_type', v_id_doc_type,
      'intended_payment_provider', v_payment_provider
    )
  );

  RETURN v_app_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb, text, text, text
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text, text, text, jsonb, jsonb, text, uuid, uuid, jsonb, text, text, text
) TO authenticated;
