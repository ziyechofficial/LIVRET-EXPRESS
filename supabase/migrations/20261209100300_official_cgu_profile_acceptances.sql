-- ============================================================================
-- Migration locale : Enregistrement du profil et de la formule dans
-- `legal_acceptances`, publication des CGU et de la Politique de confidentialité
-- v1.0-provisoire (historique immuable conservé) et RPC de ré-acceptation.
-- ============================================================================

-- 1. Colonnes profil sélectionné & formule choisie dans l'historique immuable
ALTER TABLE public.legal_acceptances
  ADD COLUMN IF NOT EXISTS profile_choice text
    CHECK (profile_choice IS NULL OR profile_choice IN ('merchant', 'closer', 'courier', 'direction', 'admin')),
  ADD COLUMN IF NOT EXISTS intended_plan_code public.plan_code;

-- 2. Publication de la version v1.0-provisoire des CGU et Confidentialité
--    (l'historique des versions précédentes et de leurs acceptations est conservé intact)
UPDATE public.legal_documents
SET is_current = false
WHERE doc_type IN ('cgu'::public.legal_doc_type, 'privacy_policy'::public.legal_doc_type)
  AND is_current = true
  AND version <> '1.0-provisoire';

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
  '1.0-provisoire',
  'Conditions Générales d''Utilisation et d''Engagement — LIVRET EXPRESS',
  E'# LIVRET EXPRESS — CONDITIONS GÉNÉRALES D''UTILISATION ET D''ENGAGEMENT\n\nVersion provisoire – Document destiné à l''inscription des utilisateurs.\n\n## 1. Conditions pour les commerçants\n- Standard : 7 500 FCFA / mois (1 boutique)\n- PRO : 12 500 FCFA / mois (jusqu''à 3 boutiques)\n- PRO MAX : 17 500 FCFA / mois (boutiques illimitées)\n\n## 2. Conditions pour les closers\n- Rémunération prévue : 500 FCFA par commande effectivement confirmée.\n\n## 3. Conditions pour les livreurs\n- Respect des missions, preuves de livraison et remise des fonds encaissés.\n\n## 4. Conditions communes à tous les utilisateurs\n- Sécurité des identifiants, intégrité des données et conformité.\n\n## 5. Protection des données personnelles\n- Documents d''identité et selfies non accessibles publiquement.\n\n## 6. Acceptation\n- La soumission de l''inscription ne constitue pas une activation automatique du compte.',
  encode(sha256(convert_to('cgu-v1.0-provisoire-livret-express', 'UTF8')), 'hex'),
  'published',
  true,
  NULL
WHERE NOT EXISTS (
  SELECT 1
  FROM public.legal_documents
  WHERE doc_type = 'cgu'::public.legal_doc_type
    AND version = '1.0-provisoire'
);

UPDATE public.legal_documents
SET is_current = true
WHERE doc_type = 'cgu'::public.legal_doc_type
  AND version = '1.0-provisoire';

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
  '1.0-provisoire',
  'Politique de Confidentialité — LIVRET EXPRESS',
  E'# Politique de Confidentialité — LIVRET EXPRESS\n\nVersion provisoire — Pays de lancement : Tchad • Devise de référence : FCFA (XAF).\n\nLes informations collectées (identité, coordonnées, boutiques, pièces d''identité, selfies de vérification, commandes, livraisons, paiements et commissions) sont utilisées uniquement pour les finalités annoncées, protégées contre les accès non autorisés et conservées pendant la durée justifiée par les obligations légales et opérationnelles. Les documents d''identité et les selfies ne sont jamais accessibles publiquement.',
  encode(sha256(convert_to('privacy-v1.0-provisoire-livret-express', 'UTF8')), 'hex'),
  'published',
  true,
  NULL
WHERE NOT EXISTS (
  SELECT 1
  FROM public.legal_documents
  WHERE doc_type = 'privacy_policy'::public.legal_doc_type
    AND version = '1.0-provisoire'
);

UPDATE public.legal_documents
SET is_current = true
WHERE doc_type = 'privacy_policy'::public.legal_doc_type
  AND version = '1.0-provisoire';

-- 3. Mise à jour de submit_kyc_application pour enregistrer profil & formule
--    dans legal_acceptances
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
  v_payment_provider public.payment_provider;
  v_payment_reference text;
  v_resolved_plan public.plan_code;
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

  IF jsonb_typeof(p_docs) <> 'array' OR jsonb_array_length(p_docs) <> (CASE WHEN v_id_doc_type = 'passport' THEN 2 ELSE 3 END) THEN
    IF v_id_doc_type = 'passport' THEN
      RAISE EXCEPTION 'Les 2 captures (page d''identité du passeport et selfie) sont obligatoires.';
    ELSE
      RAISE EXCEPTION 'Les 3 pièces KYC (recto, verso et selfie) sont obligatoires.';
    END IF;
  END IF;

  v_resolved_plan := CASE
    WHEN p_profile_choice = 'merchant' THEN COALESCE(NULLIF(trim(COALESCE(p_intended_plan_code, '')), ''), 'standard')::public.plan_code
    ELSE NULL
  END;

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
      id, role, full_name, phone, email, city, district, account_status, is_internal_account
    )
    VALUES (
      v_user_id, v_target_role, trim(p_full_name), trim(p_phone), lower(trim(p_email)),
      NULLIF(trim(COALESCE(p_city, '')), ''), NULLIF(trim(COALESCE(p_district, '')), ''),
      'pending_review', false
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

    INSERT INTO public.legal_acceptances (
      user_id, legal_document_id, doc_type, version_snapshot, profile_choice, intended_plan_code
    )
    VALUES (
      v_user_id, v_cgu_doc.id, v_cgu_doc.doc_type, v_cgu_doc.version, p_profile_choice, v_resolved_plan
    )
    ON CONFLICT (user_id, legal_document_id) DO NOTHING;
  END IF;

  IF p_privacy_document_id IS NOT NULL THEN
    SELECT * INTO v_privacy_doc
    FROM public.legal_documents
    WHERE id = p_privacy_document_id AND doc_type = 'privacy_policy' AND is_current = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La version de la Politique de confidentialité sélectionnée n''est plus en vigueur.';
    END IF;

    INSERT INTO public.legal_acceptances (
      user_id, legal_document_id, doc_type, version_snapshot, profile_choice, intended_plan_code
    )
    VALUES (
      v_user_id, v_privacy_doc.id, v_privacy_doc.doc_type, v_privacy_doc.version, p_profile_choice, v_resolved_plan
    )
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
    user_id, requested_role, id_document_type, intended_plan_code,
    intended_payment_provider, intended_payment_reference,
    business_name, business_category, business_city, business_district, business_landmark,
    vehicle_type, vehicle_plate, preferred_zones, closer_availability, closer_experience,
    submission_number, status
  )
  VALUES (
    v_user_id, v_target_role, v_id_doc_type, v_resolved_plan,
    v_payment_provider, v_payment_reference,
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
    v_next_submission, 'pending_review'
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
      SELECT 1 FROM storage.objects so
      WHERE so.bucket_id = 'kyc-documents'
        AND so.name = v_storage_path
        AND (storage.foldername(so.name))[1] = v_user_id::text
    ) THEN
      RAISE EXCEPTION 'La pièce KYC (%) n''a pas été trouvée dans le stockage privé kyc-documents.', v_doc_kind;
    END IF;

    INSERT INTO public.kyc_documents (
      application_id, user_id, doc_kind, storage_path, mime_type, file_sha256
    )
    VALUES (
      v_app_id, v_user_id, v_doc_kind, v_storage_path, v_mime_type, v_file_sha
    );
  END LOOP;

  SELECT COUNT(DISTINCT doc_kind) INTO v_distinct_kinds
  FROM public.kyc_documents WHERE application_id = v_app_id;

  IF v_id_doc_type = 'passport' THEN
    IF NOT EXISTS (SELECT 1 FROM public.kyc_documents WHERE application_id = v_app_id AND doc_kind = 'id_front')
       OR NOT EXISTS (SELECT 1 FROM public.kyc_documents WHERE application_id = v_app_id AND doc_kind = 'selfie') THEN
      RAISE EXCEPTION 'Le passeport (photo) et le selfie en direct sont obligatoires.';
    END IF;
  ELSIF v_distinct_kinds <> 3 THEN
    RAISE EXCEPTION 'Les 3 types de pièces (id_front, id_back, selfie) sont requis.';
  END IF;

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_user_id, v_target_role, 'kyc_application_submitted', 'partner_applications', v_app_id::text,
    jsonb_build_object(
      'submission_number', v_next_submission,
      'profile_choice', p_profile_choice,
      'intended_plan_code', v_resolved_plan,
      'id_document_type', v_id_doc_type,
      'intended_payment_provider', v_payment_provider
    )
  );

  RETURN v_app_id;
END;
$$;

-- 4. RPC de ré-acceptation pour les utilisateurs existants lorsqu'une nouvelle
--    version majeure des CGU ou de la Politique de confidentialité est publiée
CREATE OR REPLACE FUNCTION public.accept_current_legal_documents(
  p_cgu_document_id uuid,
  p_privacy_document_id uuid,
  p_profile_choice text DEFAULT NULL,
  p_intended_plan_code text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_cgu_doc public.legal_documents%ROWTYPE;
  v_privacy_doc public.legal_documents%ROWTYPE;
  v_resolved_profile text;
  v_resolved_plan public.plan_code;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil introuvable.';
  END IF;

  SELECT * INTO v_cgu_doc
  FROM public.legal_documents
  WHERE id = p_cgu_document_id AND doc_type = 'cgu' AND is_current = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Version CGU non active ou introuvable.';
  END IF;

  SELECT * INTO v_privacy_doc
  FROM public.legal_documents
  WHERE id = p_privacy_document_id AND doc_type = 'privacy_policy' AND is_current = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Version Politique de confidentialité non active ou introuvable.';
  END IF;

  v_resolved_profile := COALESCE(
    NULLIF(trim(COALESCE(p_profile_choice, '')), ''),
    CASE
      WHEN v_profile.role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max') THEN 'merchant'
      WHEN v_profile.role = 'closer' THEN 'closer'
      WHEN v_profile.role = 'courier' THEN 'courier'
      WHEN v_profile.role = 'direction' THEN 'direction'
      ELSE 'admin'
    END
  );

  v_resolved_plan := CASE
    WHEN v_resolved_profile = 'merchant' THEN COALESCE(
      NULLIF(trim(COALESCE(p_intended_plan_code, '')), '')::public.plan_code,
      CASE v_profile.role
        WHEN 'merchant_pro_max' THEN 'pro_max'::public.plan_code
        WHEN 'merchant_pro' THEN 'pro'::public.plan_code
        ELSE 'standard'::public.plan_code
      END
    )
    ELSE NULL
  END;

  INSERT INTO public.legal_acceptances (
    user_id, legal_document_id, doc_type, version_snapshot, profile_choice, intended_plan_code
  )
  VALUES
    (v_user_id, v_cgu_doc.id, v_cgu_doc.doc_type, v_cgu_doc.version, v_resolved_profile, v_resolved_plan),
    (v_user_id, v_privacy_doc.id, v_privacy_doc.doc_type, v_privacy_doc.version, v_resolved_profile, v_resolved_plan)
  ON CONFLICT (user_id, legal_document_id) DO NOTHING;

  RETURN jsonb_build_object(
    'cgu_version', v_cgu_doc.version,
    'privacy_version', v_privacy_doc.version,
    'profile_choice', v_resolved_profile,
    'intended_plan_code', v_resolved_plan
  );
END;
$$;

REVOKE ALL ON FUNCTION public.accept_current_legal_documents(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_current_legal_documents(uuid, uuid, text, text) TO authenticated;
