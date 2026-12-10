-- ============================================================================
-- Migration : Profil cumulé Livreur + Closer (même e-mail & interface fusionnée)
--
-- Objectif :
--   - Permettre à un Livreur d'être également Closer (et inversement) sous le
--     même compte / la même adresse e-mail, sans jamais auto-activer le profil :
--     l'activation reste strictement soumise à l'approbation Direction/Admin.
--   - Ajouter `can_deliver` et `can_close` sur `profiles`, et `also_closer` /
--     `also_courier` sur `partner_applications`.
--   - Mettre à jour les fonctions helper SQL, triggers, politiques RLS et RPCs
--     (`closer_*`, `courier_*`, `assign_order_to_*`, `submit_kyc_application`,
--      `review_kyc_application`, `reconcile_courier_cash`, `payouts`) pour
--     reconnaître `(role = 'courier' OR can_deliver)` et `(role = 'closer' OR can_close)`.
-- ============================================================================

-- 1. Colonnes de capacité sur profiles & partner_applications
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS can_deliver boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_close boolean NOT NULL DEFAULT false;

UPDATE public.profiles
SET
  can_deliver = CASE WHEN role = 'courier' THEN true ELSE can_deliver END,
  can_close   = CASE WHEN role = 'closer'  THEN true ELSE can_close   END;

ALTER TABLE public.partner_applications
  ADD COLUMN IF NOT EXISTS also_closer boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS also_courier boolean NOT NULL DEFAULT false;

-- Autoriser la valeur 'courier_closer' dans legal_acceptances.profile_choice
DO $$
DECLARE
  v_conname text;
BEGIN
  SELECT conname
  INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.legal_acceptances'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%profile_choice%';

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.legal_acceptances DROP CONSTRAINT %I', v_conname);
  END IF;
END $$;

ALTER TABLE public.legal_acceptances
  ADD CONSTRAINT legal_acceptances_profile_choice_check
  CHECK (
    profile_choice IS NULL
    OR profile_choice IN ('merchant', 'closer', 'courier', 'courier_closer', 'direction', 'admin')
  );

-- 2. Synchronisation automatique et protection des colonnes can_deliver / can_close
CREATE OR REPLACE FUNCTION public.sync_profile_courier_closer_capabilities()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.role = 'courier' THEN
    NEW.can_deliver := true;
  ELSIF NEW.role = 'closer' THEN
    NEW.can_close := true;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_sync_capabilities ON public.profiles;
CREATE TRIGGER trg_profiles_sync_capabilities
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_courier_closer_capabilities();

CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_role public.user_role;
  v_actor_status public.account_status;
  v_can_review_kyc boolean;
BEGIN
  IF pg_trigger_depth() >= 2
     AND current_setting('livret_express.syncing_merchant_role', true) = 'on'
     AND current_user NOT IN ('authenticated', 'anon') THEN
    IF NEW.role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max')
       AND OLD.role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max')
       AND NEW.account_status IS NOT DISTINCT FROM OLD.account_status
       AND NEW.is_internal_account IS NOT DISTINCT FROM OLD.is_internal_account
       AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by
       AND NEW.approved_by IS NOT DISTINCT FROM OLD.approved_by
       AND NEW.approved_at IS NOT DISTINCT FROM OLD.approved_at
       AND NEW.can_close IS NOT DISTINCT FROM OLD.can_close
       AND NEW.can_deliver IS NOT DISTINCT FROM OLD.can_deliver THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Synchronisation de forfait non conforme sur le profil.';
  END IF;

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

  IF v_actor_id = OLD.id THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.is_internal_account IS DISTINCT FROM OLD.is_internal_account
       OR NEW.created_by IS DISTINCT FROM OLD.created_by
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.can_close IS DISTINCT FROM OLD.can_close
       OR NEW.can_deliver IS DISTINCT FROM OLD.can_deliver THEN
      RAISE EXCEPTION 'Modification des champs de rôle, d''approbation, de cumul ou internes interdite.';
    END IF;
    RETURN NEW;
  END IF;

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

    IF (NEW.can_close IS DISTINCT FROM OLD.can_close OR NEW.can_deliver IS DISTINCT FROM OLD.can_deliver)
       AND current_setting('livret_express.approving_capabilities', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'Les capacités Livreur/Closer ne peuvent être modifiées que via l''approbation officielle du dossier.';
    END IF;

    IF NEW.account_status = 'approved' AND NEW.approved_by IS DISTINCT FROM v_actor_id THEN
      RAISE EXCEPTION 'Le champ approved_by doit correspondre à l''administrateur authentifié.';
    END IF;

    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Action non autorisée sur ce profil.';
END;
$$;

-- 3. Fonctions helper SQL pour vérifier les capacités approuvées
CREATE OR REPLACE FUNCTION public.is_approved_courier()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.account_status = 'approved'
      AND (p.role = 'courier' OR p.can_deliver = true)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_closer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.account_status = 'approved'
      AND (p.role = 'closer' OR p.can_close = true)
  );
$$;

REVOKE ALL ON FUNCTION public.is_approved_courier() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_approved_closer() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_approved_courier() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_closer() TO authenticated, anon;

-- 4. Validation du cycle de vie des candidatures (autorise le cumul Livreur <-> Closer)
CREATE OR REPLACE FUNCTION public.validate_partner_application_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile_role public.user_role;
  v_is_internal boolean;
  v_can_close boolean;
  v_can_deliver boolean;
BEGIN
  SELECT role, is_internal_account, can_close, can_deliver
  INTO v_profile_role, v_is_internal, v_can_close, v_can_deliver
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
    ELSIF v_profile_role IN ('courier', 'closer') THEN
      IF NEW.requested_role NOT IN ('courier', 'closer') THEN
        RAISE EXCEPTION 'Un compte Livreur ou Closer ne peut cumuler qu''avec Livreur ou Closer.';
      END IF;
      -- Empêche un cumul illégitime vers commerçant, mais autorise courier <-> closer
      IF NEW.requested_role IS DISTINCT FROM v_profile_role
         AND NOT (NEW.also_closer OR NEW.also_courier) THEN
        RAISE EXCEPTION 'Le rôle demandé ne correspond pas au profil du candidat.';
      END IF;
    ELSIF NEW.requested_role IS DISTINCT FROM v_profile_role THEN
      RAISE EXCEPTION 'Le rôle demandé ne correspond pas au profil du candidat.';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.requested_role IS DISTINCT FROM OLD.requested_role
       OR NEW.also_closer IS DISTINCT FROM OLD.also_closer
       OR NEW.also_courier IS DISTINCT FROM OLD.also_courier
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

-- 5. Mise à jour des triggers sur orders, deliveries, delivery_events, delivery_proofs
CREATE OR REPLACE FUNCTION public.validate_order_update_by_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_role public.user_role;
  v_status public.account_status;
  v_can_dispatch boolean;
  v_can_warehouse boolean;
  v_is_closer boolean;
  v_is_courier boolean;
BEGIN
  IF auth.uid() IS NULL AND current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour modifier une commande.';
  END IF;

  v_role := public.current_user_role();
  v_status := public.current_user_account_status();
  v_can_dispatch := public.has_admin_permission('can_dispatch');
  v_can_warehouse := public.has_admin_permission('can_manage_warehouse');
  v_is_closer := public.is_approved_closer();
  v_is_courier := public.is_approved_courier();

  IF v_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Compte non approuvé.';
  END IF;

  IF v_role = 'direction' THEN
    RETURN NEW;
  END IF;

  IF NEW.merchant_id IS DISTINCT FROM OLD.merchant_id
     OR NEW.store_id IS DISTINCT FROM OLD.store_id
     OR NEW.tracking_code IS DISTINCT FROM OLD.tracking_code
     OR NEW.accounting_rule_id IS DISTINCT FROM OLD.accounting_rule_id THEN
    RAISE EXCEPTION 'Modification des références immuables de la commande interdite.';
  END IF;

  IF v_role = 'admin' THEN
    IF NOT (v_can_dispatch OR v_can_warehouse) THEN
      RAISE EXCEPTION 'Permissions Administrateur insuffisantes sur cette commande.';
    END IF;
    RETURN NEW;
  END IF;

  -- Si l'utilisateur est Closer autorisé ET affecté à cette commande en phase confirmation
  IF v_is_closer
     AND OLD.confirmation_mode = 'closer'
     AND OLD.closer_id = v_actor_id
     AND OLD.status IN ('new', 'pending_confirmation')
     AND NEW.status IN ('pending_confirmation', 'confirmed', 'canceled') THEN
    IF NEW.cod_amount_xaf IS DISTINCT FROM OLD.cod_amount_xaf
       OR NEW.closer_id IS DISTINCT FROM OLD.closer_id
       OR NEW.warehouse_id IS DISTINCT FROM OLD.warehouse_id THEN
      RAISE EXCEPTION 'Un Closer ne peut pas modifier le montant COD ni les affectations.';
    END IF;
    RETURN NEW;
  END IF;

  IF v_role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max') THEN
    IF OLD.merchant_id IS DISTINCT FROM v_actor_id THEN
      RAISE EXCEPTION 'Accès refusé sur cette commande.';
    END IF;
    IF NEW.closer_id IS DISTINCT FROM OLD.closer_id
       OR NEW.warehouse_id IS DISTINCT FROM OLD.warehouse_id
       OR NEW.prepared_by IS DISTINCT FROM OLD.prepared_by THEN
      RAISE EXCEPTION 'Un commerçant ne peut pas modifier les affectations internes.';
    END IF;
    IF OLD.status NOT IN ('new', 'pending_confirmation')
       AND NEW.cod_amount_xaf IS DISTINCT FROM OLD.cod_amount_xaf THEN
      RAISE EXCEPTION 'Le montant COD ne peut plus être modifié après confirmation.';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (
        (OLD.confirmation_mode = 'merchant' AND OLD.status IN ('new', 'pending_confirmation') AND NEW.status IN ('pending_confirmation', 'confirmed', 'canceled'))
        OR (OLD.status IN ('new', 'pending_confirmation') AND NEW.status = 'canceled')
      ) THEN
        RAISE EXCEPTION 'Transition de statut non autorisée pour un commerçant.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- Si l'utilisateur est Livreur autorisé ET affecté à la livraison de cette commande
  IF v_is_courier THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.order_id = OLD.id AND d.courier_id = v_actor_id
    ) THEN
      IF v_is_closer THEN
        RAISE EXCEPTION 'Action Closer/Livreur non autorisée : vous n''êtes ni le Closer en phase d''appel ni le Livreur assigné à cette commande.';
      END IF;
      RAISE EXCEPTION 'Livreur non assigné à cette commande.';
    END IF;
    IF NEW.cod_amount_xaf IS DISTINCT FROM OLD.cod_amount_xaf
       OR NEW.closer_id IS DISTINCT FROM OLD.closer_id
       OR NEW.warehouse_id IS DISTINCT FROM OLD.warehouse_id THEN
      RAISE EXCEPTION 'Un livreur ne peut pas modifier les données commerciales de la commande.';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status
       AND NEW.status NOT IN ('picked_up', 'in_transit', 'delivered', 'delivery_failed', 'returned_to_warehouse') THEN
      RAISE EXCEPTION 'Statut de commande non autorisé pour un livreur.';
    END IF;
    RETURN NEW;
  END IF;

  IF v_is_closer THEN
    RAISE EXCEPTION 'Ce Closer n''est pas affecté à cette commande en attente de confirmation.';
  END IF;

  RAISE EXCEPTION 'Rôle non autorisé à modifier une commande.';
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_delivery_event_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_delivery public.deliveries%ROWTYPE;
  v_has_delivery boolean := false;
  v_actor_role public.user_role;
  v_actor_status public.account_status;
  v_can_dispatch boolean;
  v_can_warehouse boolean;
  v_is_closer boolean;
  v_is_courier boolean;
BEGIN
  IF auth.uid() IS NULL AND current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NOT NULL AND NEW.actor_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Le champ actor_id doit correspondre à l''utilisateur authentifié.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = NEW.order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable pour cet événement.';
  END IF;

  v_actor_role := public.current_user_role();
  v_actor_status := public.current_user_account_status();
  v_can_dispatch := public.has_admin_permission('can_dispatch');
  v_can_warehouse := public.has_admin_permission('can_manage_warehouse');
  v_is_closer := public.is_approved_closer();
  v_is_courier := public.is_approved_courier();

  IF v_actor_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Compte non approuvé.';
  END IF;

  SELECT * INTO v_delivery FROM public.deliveries WHERE order_id = NEW.order_id;
  v_has_delivery := FOUND;

  IF NEW.status IN ('picked_up', 'in_transit', 'delivered') THEN
    IF NOT v_has_delivery OR v_delivery.fee_status IS DISTINCT FROM 'approved' OR v_delivery.approved_fee_xaf IS NULL THEN
      RAISE EXCEPTION 'Impossible d''enregistrer ce statut tant que le tarif du livreur n''est pas approuvé.';
    END IF;
  END IF;

  IF v_actor_role = 'direction' THEN
    RETURN NEW;
  END IF;

  IF v_actor_role = 'admin' THEN
    IF v_can_dispatch AND NEW.status IN ('new', 'pending_confirmation', 'confirmed', 'ready_for_pickup', 'canceled') THEN
      RETURN NEW;
    END IF;
    IF v_can_warehouse AND NEW.status IN ('preparing', 'ready_for_pickup', 'returned_to_warehouse', 'returned_to_merchant') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Cet administrateur n''est pas habilité à enregistrer le statut %.', NEW.status;
  END IF;

  IF v_is_closer
     AND v_order.confirmation_mode = 'closer'
     AND v_order.closer_id = NEW.actor_id
     AND NEW.status IN ('pending_confirmation', 'confirmed', 'canceled') THEN
    RETURN NEW;
  END IF;

  IF v_actor_role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max') THEN
    IF v_order.merchant_id = NEW.actor_id AND (
      NEW.status = 'new'
      OR (v_order.confirmation_mode = 'merchant' AND NEW.status IN ('pending_confirmation', 'confirmed'))
      OR (NEW.status = 'canceled' AND v_order.status IN ('new', 'pending_confirmation'))
    ) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Ce commerçant ne peut pas enregistrer ce statut sur cette commande.';
  END IF;

  IF v_is_courier
     AND v_has_delivery
     AND v_delivery.courier_id = NEW.actor_id
     AND NEW.status IN ('picked_up', 'in_transit', 'delivered', 'delivery_failed', 'returned_to_warehouse') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Rôle non autorisé à enregistrer un événement de livraison.';
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_delivery_proof_uploader()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delivery_courier uuid;
  v_delivery_order uuid;
  v_uploader public.profiles%ROWTYPE;
BEGIN
  SELECT courier_id, order_id
  INTO v_delivery_courier, v_delivery_order
  FROM public.deliveries
  WHERE id = NEW.delivery_id;

  SELECT * INTO v_uploader FROM public.profiles WHERE id = NEW.uploaded_by;

  IF v_delivery_courier IS DISTINCT FROM NEW.uploaded_by
     OR NOT FOUND
     OR (v_uploader.role IS DISTINCT FROM 'courier' AND v_uploader.can_deliver IS NOT TRUE) THEN
    RAISE EXCEPTION 'Seul le livreur assigné à cette mission peut déposer une preuve photographique.';
  END IF;

  IF v_delivery_order IS DISTINCT FROM NEW.order_id THEN
    RAISE EXCEPTION 'La preuve ne correspond pas à la commande de cette livraison.';
  END IF;

  IF NEW.storage_path NOT LIKE (NEW.uploaded_by::text || '/%') THEN
    RAISE EXCEPTION 'Le chemin de stockage de la preuve doit être isolé dans le dossier du livreur.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_delivery_updates()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_role public.user_role;
  v_actor_status public.account_status;
  v_can_dispatch boolean;
  v_can_approve_fees boolean;
  v_can_warehouse boolean;
BEGIN
  IF auth.uid() IS NULL AND current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour modifier une mission de livraison.';
  END IF;

  v_actor_role := public.current_user_role();
  v_actor_status := public.current_user_account_status();
  v_can_dispatch := public.has_admin_permission('can_dispatch');
  v_can_approve_fees := public.has_admin_permission('can_approve_courier_fees');
  v_can_warehouse := public.has_admin_permission('can_manage_warehouse');

  IF v_actor_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Compte non approuvé.';
  END IF;

  IF NEW.order_id IS DISTINCT FROM OLD.order_id
     OR NEW.assigned_by IS DISTINCT FROM OLD.assigned_by THEN
    RAISE EXCEPTION 'Les références d''affectation de la livraison ne peuvent pas être modifiées.';
  END IF;

  IF v_actor_role = 'direction' THEN
    RETURN NEW;
  END IF;

  IF public.is_approved_courier() AND v_actor_role IS DISTINCT FROM 'admin' THEN
    IF OLD.courier_id IS DISTINCT FROM v_actor_id OR NEW.courier_id IS DISTINCT FROM OLD.courier_id THEN
      RAISE EXCEPTION 'Livreur non autorisé sur cette mission.';
    END IF;

    IF NEW.approved_fee_xaf IS DISTINCT FROM OLD.approved_fee_xaf
       OR NEW.fee_decided_by IS DISTINCT FROM OLD.fee_decided_by
       OR NEW.fee_decided_at IS DISTINCT FROM OLD.fee_decided_at
       OR NEW.fee_decision_note IS DISTINCT FROM OLD.fee_decision_note
       OR NEW.handover_by IS DISTINCT FROM OLD.handover_by THEN
      RAISE EXCEPTION 'Seul un Administrateur habilité ou la Direction peut valider le tarif ou la remise en entrepôt.';
    END IF;

    IF NEW.fee_status IS DISTINCT FROM OLD.fee_status THEN
      IF NOT (OLD.fee_status IN ('awaiting_proposal', 'rejected') AND NEW.fee_status = 'awaiting_approval' AND NEW.proposed_fee_xaf IS NOT NULL) THEN
        RAISE EXCEPTION 'Un livreur ne peut que soumettre une proposition de tarif (awaiting_approval).';
      END IF;
    ELSIF OLD.fee_status = 'approved' AND NEW.proposed_fee_xaf IS DISTINCT FROM OLD.proposed_fee_xaf THEN
      RAISE EXCEPTION 'Le tarif proposé ne peut plus être modifié après approbation.';
    END IF;

    RETURN NEW;
  END IF;

  IF v_actor_role = 'admin' THEN
    IF NEW.courier_id IS DISTINCT FROM OLD.courier_id AND NOT v_can_dispatch THEN
      RAISE EXCEPTION 'Permission can_dispatch requise pour réaffecter un livreur.';
    END IF;

    IF (NEW.fee_status IS DISTINCT FROM OLD.fee_status
        OR NEW.approved_fee_xaf IS DISTINCT FROM OLD.approved_fee_xaf
        OR NEW.fee_decided_by IS DISTINCT FROM OLD.fee_decided_by
        OR NEW.fee_decided_at IS DISTINCT FROM OLD.fee_decided_at) THEN
      IF NOT v_can_approve_fees THEN
        RAISE EXCEPTION 'Permission can_approve_courier_fees requise pour statuer sur le tarif livreur.';
      END IF;
      IF NEW.fee_decided_by IS DISTINCT FROM v_actor_id THEN
        RAISE EXCEPTION 'Le champ fee_decided_by doit correspondre à l''administrateur authentifié.';
      END IF;
    END IF;

    IF NEW.handover_by IS DISTINCT FROM OLD.handover_by THEN
      IF NOT v_can_warehouse OR NEW.handover_by IS DISTINCT FROM v_actor_id THEN
        RAISE EXCEPTION 'Permission can_manage_warehouse requise pour attester la remise colis.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Modification de livraison non autorisée.';
END;
$$;

-- 6. Mise à jour des politiques RLS utilisant current_user_role() = 'courier' / 'closer'
DROP POLICY IF EXISTS delivery_fee_history_insert_policy ON public.delivery_fee_history;
CREATE POLICY delivery_fee_history_insert_policy ON public.delivery_fee_history
  FOR INSERT
  WITH CHECK (
    actor_id = auth.uid()
    AND (
      public.is_direction()
      OR public.has_admin_permission('can_approve_courier_fees')
      OR (
        public.is_approved_courier()
        AND action = 'proposed'
        AND EXISTS (
          SELECT 1 FROM public.deliveries d
          WHERE d.id = delivery_fee_history.delivery_id AND d.courier_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS delivery_events_insert_policy ON public.delivery_events;
CREATE POLICY delivery_events_insert_policy ON public.delivery_events
  FOR INSERT
  WITH CHECK (
    public.is_approved_user()
    AND actor_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.id = delivery_events.order_id
        AND (
          public.is_direction()
          OR (
            public.has_admin_permission('can_dispatch')
            AND delivery_events.status IN ('new', 'pending_confirmation', 'confirmed', 'ready_for_pickup', 'canceled')
          )
          OR (
            public.has_admin_permission('can_manage_warehouse')
            AND delivery_events.status IN ('preparing', 'ready_for_pickup', 'returned_to_warehouse', 'returned_to_merchant')
          )
          OR (
            o.closer_id = auth.uid()
            AND o.confirmation_mode = 'closer'
            AND public.is_approved_closer()
            AND delivery_events.status IN ('pending_confirmation', 'confirmed', 'canceled')
          )
          OR (
            o.merchant_id = auth.uid()
            AND public.current_user_role() IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max')
            AND (
              delivery_events.status = 'new'
              OR (o.confirmation_mode = 'merchant' AND delivery_events.status IN ('pending_confirmation', 'confirmed'))
              OR (delivery_events.status = 'canceled' AND o.status IN ('new', 'pending_confirmation'))
            )
          )
          OR (
            public.is_approved_courier()
            AND delivery_events.status IN ('picked_up', 'in_transit', 'delivered', 'delivery_failed', 'returned_to_warehouse')
            AND EXISTS (
              SELECT 1
              FROM public.deliveries d
              WHERE d.order_id = o.id
                AND d.courier_id = auth.uid()
                AND (
                  delivery_events.status NOT IN ('picked_up', 'in_transit', 'delivered')
                  OR (d.fee_status = 'approved' AND d.approved_fee_xaf IS NOT NULL)
                )
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS delivery_proofs_select_policy ON public.delivery_proofs;
CREATE POLICY delivery_proofs_select_policy ON public.delivery_proofs
  FOR SELECT
  USING (
    (uploaded_by = auth.uid() AND public.is_approved_courier())
    OR public.is_direction()
    OR public.has_admin_permission('can_view_delivery_proofs')
  );

DROP POLICY IF EXISTS delivery_proofs_insert_policy ON public.delivery_proofs;
CREATE POLICY delivery_proofs_insert_policy ON public.delivery_proofs
  FOR INSERT
  WITH CHECK (
    uploaded_by = auth.uid()
    AND public.is_approved_courier()
  );

DROP POLICY IF EXISTS storage_delivery_proofs_insert_courier ON storage.objects;
CREATE POLICY storage_delivery_proofs_insert_courier ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'delivery-proofs'
    AND public.is_approved_courier()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS storage_delivery_proofs_select_restricted ON storage.objects;
CREATE POLICY storage_delivery_proofs_select_restricted ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'delivery-proofs'
    AND (
      ((storage.foldername(name))[1] = auth.uid()::text AND public.is_approved_courier())
      OR public.is_direction()
      OR public.has_admin_permission('can_view_delivery_proofs')
    )
  );

-- 7. Onboarding / KYC : support du choix combiné ('courier_closer' / p_also_closer / p_also_courier)
--    ET ajout du second rôle sur un compte Livreur/Closer existant avec le même e-mail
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

  IF p_profile_choice NOT IN ('merchant', 'closer', 'courier', 'courier_closer') THEN
    RAISE EXCEPTION 'Seuls les profils publics Commerçant, Closer, Livreur ou Livreur+Closer peuvent être initialisés ici.';
  END IF;

  v_target_role := CASE p_profile_choice
    WHEN 'merchant' THEN 'merchant_standard'::public.user_role
    WHEN 'closer' THEN 'closer'::public.user_role
    WHEN 'courier' THEN 'courier'::public.user_role
    WHEN 'courier_closer' THEN 'courier'::public.user_role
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

  -- Si le compte est déjà approuvé en tant que Livreur ou Closer, on le laisse intact :
  -- il s'apprête à déposer une demande complémentaire (cumul Livreur + Closer) sous validation admin.
  IF v_existing.account_status = 'approved' THEN
    IF v_existing.role IN ('courier', 'closer')
       AND p_profile_choice IN ('courier', 'closer', 'courier_closer') THEN
      RETURN;
    END IF;
    RAISE EXCEPTION 'Ce compte est déjà actif et ne peut pas changer de catégorie vers ce profil.';
  END IF;

  IF v_existing.account_status NOT IN ('pending_review', 'rejected') THEN
    RAISE EXCEPTION 'Ce compte n''est pas éligible à une mise à jour provisoire (%).', v_existing.account_status;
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

DROP FUNCTION IF EXISTS public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text,
  text, text, jsonb, jsonb, text, uuid, uuid, jsonb, text, text, text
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
  p_intended_payment_reference text DEFAULT NULL,
  p_also_closer boolean DEFAULT false,
  p_also_courier boolean DEFAULT false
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
  v_also_closer boolean := false;
  v_also_courier boolean := false;
  v_is_dual_courier_closer boolean := false;
  v_legal_profile_choice text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour soumettre un dossier KYC.';
  END IF;

  IF p_profile_choice NOT IN ('merchant', 'closer', 'courier', 'courier_closer') THEN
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
    WHEN 'courier_closer' THEN 'courier'::public.user_role
  END;

  v_also_closer := COALESCE(p_also_closer, false) OR (p_profile_choice = 'courier_closer');
  v_also_courier := COALESCE(p_also_courier, false) OR (p_profile_choice = 'courier_closer');

  SELECT * INTO v_existing_profile FROM public.profiles WHERE id = v_user_id FOR UPDATE;
  v_has_profile := FOUND;

  IF v_has_profile THEN
    IF v_existing_profile.is_internal_account
       OR v_existing_profile.role IN ('direction', 'admin') THEN
      RAISE EXCEPTION 'Un compte interne ne peut pas soumettre une candidature partenaire.';
    END IF;

    IF v_existing_profile.account_status = 'approved' THEN
      -- Un Livreur approuvé (ou Closer approuvé) peut demander le rôle complémentaire avec le même e-mail
      IF v_existing_profile.role NOT IN ('courier', 'closer')
         OR p_profile_choice NOT IN ('courier', 'closer', 'courier_closer') THEN
        RAISE EXCEPTION 'Ce compte actif ne peut pas soumettre une candidature pour ce profil.';
      END IF;

      IF v_existing_profile.role = 'courier' AND p_profile_choice IN ('closer', 'courier_closer') THEN
        v_also_closer := true;
      ELSIF v_existing_profile.role = 'closer' AND p_profile_choice IN ('courier', 'courier_closer') THEN
        v_also_courier := true;
      END IF;

      IF (v_existing_profile.role = 'courier' OR v_existing_profile.can_deliver)
         AND (v_existing_profile.role = 'closer' OR v_existing_profile.can_close) THEN
        RAISE EXCEPTION 'Ce compte dispose déjà des deux accès Livreur et Closer.';
      END IF;

      IF NOT (v_also_closer OR v_also_courier) THEN
        RAISE EXCEPTION 'Ce compte est déjà actif pour ce profil.';
      END IF;

      -- On conserve le rôle principal existant et son statut approuvé pendant l'examen du cumul
      v_target_role := v_existing_profile.role;

      UPDATE public.profiles
      SET full_name = trim(p_full_name),
          phone = trim(p_phone),
          city = COALESCE(NULLIF(trim(COALESCE(p_city, '')), ''), city),
          district = COALESCE(NULLIF(trim(COALESCE(p_district, '')), ''), district)
      WHERE id = v_user_id;
    ELSIF v_existing_profile.account_status IN ('pending_review', 'rejected') THEN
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
      RAISE EXCEPTION 'Ce compte n''est pas éligible à une soumission KYC (%).', v_existing_profile.account_status;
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

  IF p_profile_choice <> 'merchant' THEN
    IF v_target_role = 'courier' AND v_also_closer THEN
      v_is_dual_courier_closer := true;
    ELSIF v_target_role = 'closer' AND v_also_courier THEN
      v_is_dual_courier_closer := true;
    ELSIF v_also_closer AND v_also_courier THEN
      v_is_dual_courier_closer := true;
    END IF;
  END IF;

  v_legal_profile_choice := CASE
    WHEN v_is_dual_courier_closer THEN 'courier_closer'
    ELSE p_profile_choice
  END;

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
      v_user_id, v_cgu_doc.id, v_cgu_doc.doc_type, v_cgu_doc.version, v_legal_profile_choice, v_resolved_plan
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
      v_user_id, v_privacy_doc.id, v_privacy_doc.doc_type, v_privacy_doc.version, v_legal_profile_choice, v_resolved_plan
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
    user_id, requested_role, also_closer, also_courier,
    id_document_type, intended_plan_code,
    intended_payment_provider, intended_payment_reference,
    business_name, business_category, business_city, business_district, business_landmark,
    vehicle_type, vehicle_plate, preferred_zones, closer_availability, closer_experience,
    submission_number, status
  )
  VALUES (
    v_user_id, v_target_role, v_also_closer, v_also_courier,
    v_id_doc_type, v_resolved_plan,
    v_payment_provider, v_payment_reference,
    CASE WHEN p_profile_choice = 'merchant' THEN NULLIF(trim(COALESCE(p_business_name, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'merchant' THEN NULLIF(trim(COALESCE(p_business_category, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'merchant' THEN NULLIF(trim(COALESCE(p_business_city, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'merchant' THEN NULLIF(trim(COALESCE(p_business_district, '')), '') ELSE NULL END,
    CASE WHEN p_profile_choice = 'merchant' THEN NULLIF(trim(COALESCE(p_business_landmark, '')), '') ELSE NULL END,
    CASE WHEN (v_target_role = 'courier' OR v_also_courier) THEN NULLIF(trim(COALESCE(p_vehicle_type, '')), '') ELSE NULL END,
    CASE WHEN (v_target_role = 'courier' OR v_also_courier) THEN NULLIF(trim(COALESCE(p_vehicle_plate, '')), '') ELSE NULL END,
    CASE WHEN (v_target_role = 'courier' OR v_also_courier) THEN COALESCE(p_preferred_zones, '[]'::jsonb) ELSE '[]'::jsonb END,
    CASE WHEN (v_target_role = 'closer' OR v_also_closer) THEN p_closer_availability ELSE NULL END,
    CASE WHEN (v_target_role = 'closer' OR v_also_closer) THEN NULLIF(trim(COALESCE(p_closer_experience, '')), '') ELSE NULL END,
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
      'profile_choice', v_legal_profile_choice,
      'also_closer', v_also_closer,
      'also_courier', v_also_courier,
      'intended_plan_code', v_resolved_plan,
      'id_document_type', v_id_doc_type,
      'intended_payment_provider', v_payment_provider
    )
  );

  RETURN v_app_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text,
  text, text, jsonb, jsonb, text, uuid, uuid, jsonb, text, text, text, boolean, boolean
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.submit_kyc_application(
  text, text, text, text, text, text, text, text, text, text, text, text,
  text, text, jsonb, jsonb, text, uuid, uuid, jsonb, text, text, text, boolean, boolean
) TO authenticated;

-- 8. Mise à jour de review_kyc_application : active les capacités can_deliver / can_close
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
  v_was_already_approved boolean := false;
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
      IF NOT EXISTS (SELECT 1 FROM public.kyc_documents WHERE application_id = v_app.id AND doc_kind = 'id_front')
         OR NOT EXISTS (SELECT 1 FROM public.kyc_documents WHERE application_id = v_app.id AND doc_kind = 'selfie') THEN
        RAISE EXCEPTION 'Impossible d''approuver un dossier Passeport dont la photo passeport et le selfie sont incomplets.';
      END IF;
    ELSE
      IF (
        SELECT COUNT(DISTINCT doc_kind)
        FROM public.kyc_documents
        WHERE application_id = v_app.id
      ) < 3 THEN
        RAISE EXCEPTION 'Impossible d''approuver un dossier dont les 3 pièces KYC sont incomplètes.';
      END IF;
    END IF;
  END IF;

  SELECT * INTO v_applicant
  FROM public.profiles
  WHERE id = v_app.user_id
  FOR UPDATE;

  IF NOT FOUND OR v_applicant.is_internal_account OR v_applicant.role IN ('direction', 'admin') THEN
    RAISE EXCEPTION 'Compte candidat introuvable ou non éligible.';
  END IF;

  v_was_already_approved := (v_applicant.account_status = 'approved');

  UPDATE public.partner_applications
  SET status = p_decision::public.application_status,
      reviewed_by = v_reviewer_id,
      reviewed_at = v_now,
      rejection_reason = CASE WHEN p_decision = 'rejected' THEN v_clean_reason ELSE NULL END
  WHERE id = v_app.id;

  IF p_decision = 'approved' THEN
    PERFORM set_config('livret_express.approving_capabilities', 'on', true);

    UPDATE public.profiles
    SET account_status = 'approved',
        approved_by = v_reviewer_id,
        approved_at = COALESCE(approved_at, v_now),
        can_deliver = (can_deliver OR v_app.requested_role = 'courier' OR COALESCE(v_app.also_courier, false)),
        can_close = (can_close OR v_app.requested_role = 'closer' OR COALESCE(v_app.also_closer, false))
    WHERE id = v_app.user_id;

    PERFORM set_config('livret_express.approving_capabilities', 'off', true);
  ELSIF NOT v_was_already_approved THEN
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
      'also_closer', COALESCE(v_app.also_closer, false),
      'also_courier', COALESCE(v_app.also_courier, false),
      'rejection_reason', CASE WHEN p_decision = 'rejected' THEN v_clean_reason ELSE NULL END
    )
  );
END;
$$;

-- 9. Mise à jour des RPCs Closer et Livreur pour accepter les profils cumulés

CREATE OR REPLACE FUNCTION public.assign_order_to_closer(
  p_order_id uuid,
  p_closer_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor RECORD;
  v_can_dispatch boolean := false;
  v_order public.orders%ROWTYPE;
  v_closer RECORD;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF p_order_id IS NULL OR p_closer_id IS NULL THEN
    RAISE EXCEPTION 'La commande et le Closer sont obligatoires.';
  END IF;

  SELECT id, role, account_status
  INTO v_actor
  FROM public.profiles
  WHERE id = v_actor_id;

  IF NOT FOUND OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Votre compte doit être approuvé pour attribuer une commande.';
  END IF;

  IF v_actor.role = 'direction' THEN
    v_can_dispatch := true;
  ELSIF v_actor.role = 'admin' THEN
    SELECT ap.can_dispatch
    INTO v_can_dispatch
    FROM public.admin_permissions ap
    WHERE ap.admin_id = v_actor_id;

    v_can_dispatch := COALESCE(v_can_dispatch, false);
  END IF;

  IF NOT v_can_dispatch THEN
    RAISE EXCEPTION 'Permission insuffisante : accès réservé à la Direction ou à un Administrateur habilité (can_dispatch).';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable.';
  END IF;

  IF v_order.needs_verification
     OR v_order.customer_name IS NULL
     OR v_order.customer_phone IS NULL
     OR v_order.zone_id IS NULL
     OR v_order.delivery_landmark IS NULL
     OR v_order.cod_amount_xaf IS NULL THEN
    RAISE EXCEPTION 'Cette commande nécessite une vérification préalable (zone, téléphone, adresse ou montant XAF) avant attribution à un Closer.';
  END IF;

  IF v_order.confirmation_mode <> 'closer' THEN
    RAISE EXCEPTION 'Seules les commandes en mode confirmation Closer peuvent être dispatchées à un Closer.';
  END IF;

  IF v_order.closer_id IS NOT NULL THEN
    RAISE EXCEPTION 'Cette commande a déjà un Closer attribué et ne peut pas être réattribuée arbitrairement.';
  END IF;

  IF v_order.status NOT IN ('new', 'pending_confirmation') THEN
    RAISE EXCEPTION 'Cette commande a déjà été traitée et ne peut plus être attribuée à un Closer.';
  END IF;

  SELECT id, role, can_close, account_status, full_name
  INTO v_closer
  FROM public.profiles
  WHERE id = p_closer_id;

  IF NOT FOUND
     OR v_closer.account_status <> 'approved'
     OR (v_closer.role <> 'closer' AND v_closer.can_close IS NOT TRUE) THEN
    RAISE EXCEPTION 'Le destinataire sélectionné doit être un Closer approuvé.';
  END IF;

  UPDATE public.orders
  SET
    closer_id = p_closer_id,
    status = 'pending_confirmation',
    updated_at = timezone('utc', now())
  WHERE id = p_order_id
    AND confirmation_mode = 'closer'
    AND closer_id IS NULL
    AND status IN ('new', 'pending_confirmation');

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Impossible d''attribuer cette commande dans son état actuel.';
  END IF;

  INSERT INTO public.delivery_events (order_id, status, actor_id, note)
  VALUES (
    p_order_id,
    'pending_confirmation',
    v_actor_id,
    format('Commande attribuée manuellement au Closer %s.', v_closer.full_name)
  );

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_actor_id,
    v_actor.role,
    'order_assigned_to_closer',
    'order',
    p_order_id::text,
    jsonb_build_object(
      'tracking_code', v_order.tracking_code,
      'previous_status', v_order.status,
      'new_status', 'pending_confirmation',
      'closer_id', p_closer_id,
      'closer_name', v_closer.full_name
    )
  );

  RETURN jsonb_build_object(
    'order_id', p_order_id,
    'tracking_code', v_order.tracking_code,
    'closer_id', p_closer_id,
    'status', 'pending_confirmation'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.closer_process_order(
  p_order_id uuid,
  p_action text,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_closer_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_new_status public.order_status;
  v_rule public.accounting_rules%ROWTYPE;
  v_has_rule boolean := false;
  v_commission_credited boolean := false;
  v_tx_id uuid;
  v_acc_merchant uuid;
  v_acc_closer uuid;
  v_acc_warehouse uuid;
  v_acc_platform uuid;
BEGIN
  v_closer_id := auth.uid();
  IF v_closer_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_closer_id;
  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR (v_profile.role IS DISTINCT FROM 'closer' AND v_profile.can_close IS NOT TRUE) THEN
    RAISE EXCEPTION 'Action réservée à un Closer approuvé.';
  END IF;

  IF p_action NOT IN ('confirm', 'postpone', 'unreachable', 'cancel') THEN
    RAISE EXCEPTION 'Action Closer non autorisée : %.', p_action;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable.';
  END IF;

  IF v_order.confirmation_mode IS DISTINCT FROM 'closer'
     OR v_order.closer_id IS DISTINCT FROM v_closer_id THEN
    RAISE EXCEPTION 'Cette commande ne vous est pas attribuée pour confirmation.';
  END IF;

  IF v_order.status NOT IN ('new', 'pending_confirmation') THEN
    RAISE EXCEPTION 'Cette commande n''est plus en attente de confirmation (%).', v_order.status;
  END IF;

  v_new_status := CASE p_action
    WHEN 'confirm' THEN 'confirmed'::public.order_status
    WHEN 'cancel' THEN 'canceled'::public.order_status
    ELSE 'pending_confirmation'::public.order_status
  END;

  UPDATE public.orders
  SET status = v_new_status,
      confirmed_by = CASE WHEN p_action = 'confirm' THEN v_closer_id ELSE confirmed_by END,
      confirmed_at = CASE WHEN p_action = 'confirm' THEN now() ELSE confirmed_at END
  WHERE id = v_order.id;

  INSERT INTO public.delivery_events (order_id, status, note, actor_id)
  VALUES (
    v_order.id,
    v_new_status,
    COALESCE(
      NULLIF(trim(COALESCE(p_note, '')), ''),
      CASE p_action
        WHEN 'confirm' THEN 'Commande confirmée par le Closer.'
        WHEN 'postpone' THEN 'Client joignable — confirmation reportée.'
        WHEN 'unreachable' THEN 'Tentative d''appel — client injoignable.'
        ELSE 'Commande annulée après échange Closer.'
      END
    ),
    v_closer_id
  );

  IF p_action = 'confirm' THEN
    IF v_order.accounting_rule_id IS NOT NULL THEN
      SELECT * INTO v_rule FROM public.accounting_rules WHERE id = v_order.accounting_rule_id;
      v_has_rule := FOUND;
    ELSE
      SELECT * INTO v_rule
      FROM public.accounting_rules
      WHERE effective_from <= now()
        AND (effective_until IS NULL OR effective_until > now())
      ORDER BY effective_from DESC
      LIMIT 1;
      v_has_rule := FOUND;
    END IF;

    IF v_has_rule AND v_rule.confirmation_fee_total_xaf > 0 THEN
      INSERT INTO public.ledger_accounts (account_code, account_type, owner_id, currency)
      VALUES
        ('MERCHANT-' || v_order.merchant_id::text, 'merchant_payable', v_order.merchant_id, 'XAF'),
        ('CLOSER-' || v_closer_id::text, 'closer_payable', v_closer_id, 'XAF')
      ON CONFLICT (account_type, owner_id) DO NOTHING;

      SELECT id INTO v_acc_merchant FROM public.ledger_accounts
      WHERE account_type = 'merchant_payable' AND owner_id = v_order.merchant_id;

      SELECT id INTO v_acc_closer FROM public.ledger_accounts
      WHERE account_type = 'closer_payable' AND owner_id = v_closer_id;

      SELECT id INTO v_acc_warehouse FROM public.ledger_accounts
      WHERE account_type = 'warehouse_operating_revenue' AND owner_id IS NULL AND warehouse_id IS NULL;

      SELECT id INTO v_acc_platform FROM public.ledger_accounts
      WHERE account_type = 'platform_confirmation_revenue' AND owner_id IS NULL AND warehouse_id IS NULL;

      IF v_acc_merchant IS NOT NULL
         AND (v_rule.closer_share_xaf = 0 OR v_acc_closer IS NOT NULL)
         AND (v_rule.warehouse_share_xaf = 0 OR v_acc_warehouse IS NOT NULL)
         AND (v_rule.platform_confirmation_share_xaf = 0 OR v_acc_platform IS NOT NULL) THEN

        INSERT INTO public.ledger_transactions (
          idempotency_key,
          event_type,
          reference_type,
          reference_id,
          order_id,
          accounting_rule_id,
          description,
          created_by
        )
        VALUES (
          'order_confirmed_closer:' || v_order.id::text,
          'order_confirmed_closer',
          'orders',
          v_order.id,
          v_order.id,
          v_rule.id,
          'Frais de confirmation Closer sur commande ' || v_order.tracking_code,
          v_closer_id
        )
        ON CONFLICT (idempotency_key) DO NOTHING
        RETURNING id INTO v_tx_id;

        IF v_tx_id IS NOT NULL THEN
          INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
          VALUES (v_tx_id, v_acc_merchant, v_rule.confirmation_fee_total_xaf, 0);

          IF v_rule.closer_share_xaf > 0 THEN
            INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
            VALUES (v_tx_id, v_acc_closer, 0, v_rule.closer_share_xaf);
          END IF;

          IF v_rule.warehouse_share_xaf > 0 THEN
            INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
            VALUES (v_tx_id, v_acc_warehouse, 0, v_rule.warehouse_share_xaf);
          END IF;

          IF v_rule.platform_confirmation_share_xaf > 0 THEN
            INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
            VALUES (v_tx_id, v_acc_platform, 0, v_rule.platform_confirmation_share_xaf);
          END IF;

          v_commission_credited := true;
        END IF;
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'status', v_new_status,
    'commission_credited', v_commission_credited,
    'has_accounting_rule', v_has_rule
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_order_to_courier(
  p_order_id uuid,
  p_courier_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor RECORD;
  v_can_dispatch boolean := false;
  v_order public.orders%ROWTYPE;
  v_courier RECORD;
  v_delivery_id uuid;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF p_order_id IS NULL OR p_courier_id IS NULL THEN
    RAISE EXCEPTION 'La commande et le Livreur sont obligatoires.';
  END IF;

  SELECT id, role, account_status
  INTO v_actor
  FROM public.profiles
  WHERE id = v_actor_id;

  IF NOT FOUND OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Votre compte doit être approuvé pour affecter un Livreur.';
  END IF;

  IF v_actor.role = 'direction' THEN
    v_can_dispatch := true;
  ELSIF v_actor.role = 'admin' THEN
    SELECT ap.can_dispatch
    INTO v_can_dispatch
    FROM public.admin_permissions ap
    WHERE ap.admin_id = v_actor_id;

    v_can_dispatch := COALESCE(v_can_dispatch, false);
  END IF;

  IF NOT v_can_dispatch THEN
    RAISE EXCEPTION 'Permission insuffisante : accès réservé à la Direction ou à un Administrateur habilité (can_dispatch).';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable.';
  END IF;

  IF v_order.needs_verification
     OR v_order.customer_name IS NULL
     OR v_order.customer_phone IS NULL
     OR v_order.zone_id IS NULL
     OR v_order.delivery_landmark IS NULL
     OR v_order.cod_amount_xaf IS NULL THEN
    RAISE EXCEPTION 'Cette commande nécessite une vérification préalable (zone, téléphone, adresse ou montant XAF) avant affectation à un Livreur.';
  END IF;

  IF v_order.status IS DISTINCT FROM 'ready_for_pickup' THEN
    RAISE EXCEPTION 'Seule une commande prête à être prise en charge (ready_for_pickup) peut être affectée à un Livreur.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.deliveries d WHERE d.order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'Cette commande est déjà affectée à un Livreur et ne peut pas être réaffectée arbitrairement.';
  END IF;

  SELECT id, role, can_deliver, account_status, full_name
  INTO v_courier
  FROM public.profiles
  WHERE id = p_courier_id;

  IF NOT FOUND
     OR v_courier.account_status IS DISTINCT FROM 'approved'
     OR (v_courier.role IS DISTINCT FROM 'courier' AND v_courier.can_deliver IS NOT TRUE) THEN
    RAISE EXCEPTION 'Le destinataire sélectionné doit être un Livreur approuvé.';
  END IF;

  PERFORM public.assert_courier_within_cash_holding_cap(p_courier_id);

  INSERT INTO public.deliveries (
    order_id, courier_id, assigned_by, fee_status
  )
  VALUES (
    p_order_id, p_courier_id, v_actor_id, 'awaiting_proposal'
  )
  RETURNING id INTO v_delivery_id;

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_actor_id,
    v_actor.role,
    'order_assigned_to_courier',
    'delivery',
    v_delivery_id::text,
    jsonb_build_object(
      'order_id', p_order_id,
      'tracking_code', v_order.tracking_code,
      'courier_id', p_courier_id,
      'courier_name', v_courier.full_name,
      'fee_status', 'awaiting_proposal'
    )
  );

  RETURN jsonb_build_object(
    'delivery_id', v_delivery_id,
    'order_id', p_order_id,
    'tracking_code', v_order.tracking_code,
    'courier_id', p_courier_id,
    'fee_status', 'awaiting_proposal'
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.courier_propose_delivery_fee(
  p_delivery_id uuid,
  p_proposed_fee_xaf bigint,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_courier_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_delivery public.deliveries%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_clean_note text;
BEGIN
  v_courier_id := auth.uid();
  IF v_courier_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_courier_id;
  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR (v_profile.role IS DISTINCT FROM 'courier' AND v_profile.can_deliver IS NOT TRUE) THEN
    RAISE EXCEPTION 'Action réservée à un Livreur approuvé.';
  END IF;

  IF p_proposed_fee_xaf IS NULL OR p_proposed_fee_xaf <= 0 THEN
    RAISE EXCEPTION 'Le tarif proposé doit être strictement supérieur à 0 FCFA.';
  END IF;

  SELECT * INTO v_delivery FROM public.deliveries WHERE id = p_delivery_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission de livraison introuvable.';
  END IF;

  IF v_delivery.courier_id IS DISTINCT FROM v_courier_id THEN
    RAISE EXCEPTION 'Cette mission ne vous est pas affectée.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_delivery.order_id FOR UPDATE;
  IF NOT FOUND OR v_order.status IS DISTINCT FROM 'ready_for_pickup' OR v_delivery.pickup_at IS NOT NULL THEN
    RAISE EXCEPTION 'Le tarif ne peut être proposé qu''avant la récupération du colis (statut ready_for_pickup).';
  END IF;

  IF v_delivery.fee_status = 'approved' THEN
    RAISE EXCEPTION 'Le tarif de cette mission est déjà approuvé et ne peut plus être modifié.';
  END IF;

  v_clean_note := NULLIF(trim(COALESCE(p_note, '')), '');

  UPDATE public.deliveries
  SET
    proposed_fee_xaf = p_proposed_fee_xaf,
    fee_status = 'awaiting_approval',
    fee_decision_note = v_clean_note,
    updated_at = timezone('utc', now())
  WHERE id = v_delivery.id;

  INSERT INTO public.delivery_fee_history (
    delivery_id, actor_id, actor_role, action, amount_xaf, note
  )
  VALUES (
    v_delivery.id, v_courier_id, 'courier', 'proposed', p_proposed_fee_xaf, v_clean_note
  );

  RETURN jsonb_build_object(
    'delivery_id', v_delivery.id,
    'fee_status', 'awaiting_approval',
    'proposed_fee_xaf', p_proposed_fee_xaf
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.courier_record_delivery_proof(
  p_delivery_id uuid,
  p_proof_type public.proof_type,
  p_storage_path text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_courier_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_delivery public.deliveries%ROWTYPE;
BEGIN
  v_courier_id := auth.uid();
  IF v_courier_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_courier_id;
  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR (v_profile.role IS DISTINCT FROM 'courier' AND v_profile.can_deliver IS NOT TRUE) THEN
    RAISE EXCEPTION 'Action réservée à un Livreur approuvé.';
  END IF;

  SELECT * INTO v_delivery FROM public.deliveries WHERE id = p_delivery_id FOR UPDATE;
  IF NOT FOUND OR v_delivery.courier_id IS DISTINCT FROM v_courier_id THEN
    RAISE EXCEPTION 'Mission introuvable ou non affectée à ce Livreur.';
  END IF;

  RETURN public.internal_register_delivery_proof(
    v_delivery.id, v_delivery.order_id, v_courier_id, p_proof_type, p_storage_path
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.courier_update_delivery_step(
  p_delivery_id uuid,
  p_target_status public.order_status,
  p_note text DEFAULT NULL,
  p_failed_reason text DEFAULT NULL,
  p_collection_method public.collection_method DEFAULT NULL,
  p_cash_collected_xaf bigint DEFAULT NULL,
  p_proof_storage_path text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_courier_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_delivery public.deliveries%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_clean_note text;
  v_clean_failed_reason text;
  v_cash_collected bigint := 0;
  v_proof_id uuid := NULL;
  v_item RECORD;
  v_inv public.inventory_items%ROWTYPE;
  v_rule public.accounting_rules%ROWTYPE;
  v_has_rule boolean := false;
BEGIN
  v_courier_id := auth.uid();
  IF v_courier_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_courier_id;
  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR (v_profile.role IS DISTINCT FROM 'courier' AND v_profile.can_deliver IS NOT TRUE) THEN
    RAISE EXCEPTION 'Action réservée à un Livreur approuvé.';
  END IF;

  IF p_target_status NOT IN ('picked_up', 'in_transit', 'delivered', 'delivery_failed', 'returned_to_warehouse') THEN
    RAISE EXCEPTION 'Statut non autorisé pour un Livreur : %.', p_target_status;
  END IF;

  SELECT * INTO v_delivery FROM public.deliveries WHERE id = p_delivery_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission de livraison introuvable.';
  END IF;

  IF v_delivery.courier_id IS DISTINCT FROM v_courier_id THEN
    RAISE EXCEPTION 'Cette mission ne vous est pas affectée.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_delivery.order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande associée introuvable.';
  END IF;

  v_clean_note := NULLIF(trim(COALESCE(p_note, '')), '');
  v_clean_failed_reason := NULLIF(trim(COALESCE(p_failed_reason, '')), '');

  IF p_target_status IN ('picked_up', 'in_transit', 'delivered') THEN
    IF v_delivery.fee_status IS DISTINCT FROM 'approved' OR v_delivery.approved_fee_xaf IS NULL THEN
      RAISE EXCEPTION 'Le tarif du Livreur doit être approuvé avant cette étape (%).', p_target_status;
    END IF;
  END IF;

  IF p_target_status = 'picked_up' THEN
    IF v_order.status IS DISTINCT FROM 'ready_for_pickup' THEN
      RAISE EXCEPTION 'La prise en charge (picked_up) nécessite le statut ready_for_pickup (actuel : %).', v_order.status;
    END IF;

    PERFORM public.assert_courier_within_cash_holding_cap(v_courier_id);

    IF p_proof_storage_path IS NOT NULL THEN
      v_proof_id := public.internal_register_delivery_proof(
        v_delivery.id, v_order.id, v_courier_id, 'pickup'::public.proof_type, p_proof_storage_path
      );
    END IF;

    IF v_order.warehouse_id IS NOT NULL THEN
      FOR v_item IN
        SELECT product_id, SUM(quantity)::integer AS qty
        FROM public.order_items
        WHERE order_id = v_order.id AND product_id IS NOT NULL
        GROUP BY product_id
      LOOP
        SELECT * INTO v_inv
        FROM public.inventory_items
        WHERE product_id = v_item.product_id AND warehouse_id = v_order.warehouse_id
        FOR UPDATE;

        IF FOUND AND v_inv.quantity_reserved >= v_item.qty THEN
          UPDATE public.inventory_items
          SET quantity_reserved = quantity_reserved - v_item.qty
          WHERE id = v_inv.id;

          INSERT INTO public.inventory_movements (
            inventory_item_id, warehouse_id, movement_type, quantity_delta, reference_order_id, notes, performed_by
          )
          VALUES (
            v_inv.id, v_order.warehouse_id, 'outbound_dispatch', -v_item.qty, v_order.id,
            'Prise en charge par le livreur pour ' || v_order.tracking_code, v_courier_id
          );
        END IF;
      END LOOP;
    END IF;

    UPDATE public.deliveries
    SET pickup_at = COALESCE(pickup_at, timezone('utc', now())),
        updated_at = timezone('utc', now())
    WHERE id = v_delivery.id;

  ELSIF p_target_status = 'in_transit' THEN
    IF v_order.status IS DISTINCT FROM 'picked_up' THEN
      RAISE EXCEPTION 'Le passage en transit nécessite le statut picked_up (actuel : %).', v_order.status;
    END IF;

  ELSIF p_target_status = 'delivered' THEN
    IF v_order.status NOT IN ('picked_up', 'in_transit') THEN
      RAISE EXCEPTION 'La confirmation de livraison nécessite le statut picked_up ou in_transit (actuel : %).', v_order.status;
    END IF;

    IF p_collection_method IS NULL THEN
      RAISE EXCEPTION 'Veuillez sélectionner le mode d''encaissement (collection_method).';
    END IF;

    IF p_collection_method = 'cash' THEN
      IF p_cash_collected_xaf IS NULL OR p_cash_collected_xaf < 0 THEN
        RAISE EXCEPTION 'Veuillez renseigner un montant d''espèces encaissées positif ou nul.';
      END IF;
      v_cash_collected := p_cash_collected_xaf;
    ELSE
      v_cash_collected := 0;
    END IF;

    IF p_proof_storage_path IS NOT NULL THEN
      v_proof_id := public.internal_register_delivery_proof(
        v_delivery.id, v_order.id, v_courier_id, 'delivered'::public.proof_type, p_proof_storage_path
      );
    ELSIF NOT EXISTS (
      SELECT 1 FROM public.delivery_proofs dp
      WHERE dp.delivery_id = v_delivery.id AND dp.proof_type = 'delivered'
    ) THEN
      RAISE EXCEPTION 'Une preuve photographique de livraison (bucket privé delivery-proofs) est requise.';
    END IF;

    UPDATE public.deliveries
    SET delivered_at = timezone('utc', now()),
        collection_method = p_collection_method,
        cash_collected_xaf = v_cash_collected,
        updated_at = timezone('utc', now())
    WHERE id = v_delivery.id;

  ELSIF p_target_status = 'delivery_failed' THEN
    IF v_order.status NOT IN ('picked_up', 'in_transit') THEN
      RAISE EXCEPTION 'L''échec de livraison ne peut être enregistré que depuis picked_up ou in_transit (actuel : %).', v_order.status;
    END IF;

    IF v_clean_failed_reason IS NULL OR char_length(v_clean_failed_reason) < 3 THEN
      RAISE EXCEPTION 'Veuillez préciser le motif de l''échec de livraison (3 caractères minimum).';
    END IF;

    IF p_proof_storage_path IS NOT NULL THEN
      v_proof_id := public.internal_register_delivery_proof(
        v_delivery.id, v_order.id, v_courier_id, 'delivery_failed'::public.proof_type, p_proof_storage_path
      );
    ELSIF NOT EXISTS (
      SELECT 1 FROM public.delivery_proofs dp
      WHERE dp.delivery_id = v_delivery.id AND dp.proof_type = 'delivery_failed'
    ) THEN
      RAISE EXCEPTION 'Une preuve photographique de tentative / d''échec (bucket privé delivery-proofs) est requise.';
    END IF;

    UPDATE public.deliveries
    SET failed_reason = v_clean_failed_reason,
        updated_at = timezone('utc', now())
    WHERE id = v_delivery.id;

  ELSIF p_target_status = 'returned_to_warehouse' THEN
    IF v_order.status NOT IN ('picked_up', 'in_transit', 'delivery_failed') THEN
      RAISE EXCEPTION 'Le retour vers l''entrepôt n''est pas autorisé depuis le statut %.', v_order.status;
    END IF;

    IF p_proof_storage_path IS NOT NULL THEN
      v_proof_id := public.internal_register_delivery_proof(
        v_delivery.id, v_order.id, v_courier_id, 'returned'::public.proof_type, p_proof_storage_path
      );
    END IF;
  END IF;

  UPDATE public.orders
  SET status = p_target_status,
      updated_at = timezone('utc', now())
  WHERE id = v_order.id;

  INSERT INTO public.delivery_events (order_id, status, note, actor_id)
  VALUES (
    v_order.id,
    p_target_status,
    COALESCE(
      v_clean_note,
      v_clean_failed_reason,
      CASE p_target_status
        WHEN 'picked_up' THEN 'Colis pris en charge par le Livreur.'
        WHEN 'in_transit' THEN 'Colis en cours de livraison.'
        WHEN 'delivered' THEN 'Colis livré au destinataire (' || p_collection_method::text || ').'
        WHEN 'delivery_failed' THEN 'Échec de livraison signalé par le Livreur.'
        ELSE 'Colis retourné vers l''entrepôt par le Livreur.'
      END
    ),
    v_courier_id
  );

  IF v_order.accounting_rule_id IS NOT NULL THEN
    SELECT * INTO v_rule FROM public.accounting_rules WHERE id = v_order.accounting_rule_id;
    v_has_rule := FOUND;
  ELSE
    SELECT * INTO v_rule
    FROM public.accounting_rules
    WHERE effective_from <= now()
      AND (effective_until IS NULL OR effective_until > now())
    ORDER BY effective_from DESC
    LIMIT 1;
    v_has_rule := FOUND;
  END IF;

  RETURN jsonb_build_object(
    'delivery_id', v_delivery.id,
    'order_id', v_order.id,
    'status', p_target_status,
    'proof_id', v_proof_id,
    'has_accounting_rule', v_has_rule,
    'has_cash_cap', (v_has_rule AND v_rule.max_courier_cash_holding_xaf IS NOT NULL),
    'has_failed_delivery_pct', (v_has_rule AND v_rule.failed_delivery_courier_pct IS NOT NULL)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_courier_financial_rules_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_rule public.accounting_rules%ROWTYPE;
  v_has_rule boolean := false;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR (v_profile.role NOT IN ('courier', 'direction', 'admin') AND v_profile.can_deliver IS NOT TRUE) THEN
    RAISE EXCEPTION 'Accès non autorisé.';
  END IF;

  SELECT * INTO v_rule
  FROM public.accounting_rules
  WHERE effective_from <= now()
    AND (effective_until IS NULL OR effective_until > now())
  ORDER BY effective_from DESC
  LIMIT 1;
  v_has_rule := FOUND;

  RETURN jsonb_build_object(
    'has_accounting_rule', v_has_rule,
    'rule_name', CASE WHEN v_has_rule THEN v_rule.rule_name ELSE NULL END,
    'max_courier_cash_holding_xaf', CASE WHEN v_has_rule THEN v_rule.max_courier_cash_holding_xaf ELSE NULL END,
    'failed_delivery_courier_pct', CASE WHEN v_has_rule THEN v_rule.failed_delivery_courier_pct ELSE NULL END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.reconcile_courier_cash(
  p_courier_id uuid,
  p_declared_cash_xaf bigint,
  p_received_cash_xaf bigint,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_can_reconcile boolean := false;
  v_courier public.profiles%ROWTYPE;
  v_rule public.accounting_rules%ROWTYPE;
  v_expected_cash_xaf bigint := 0;
  v_delivery_ids uuid[] := ARRAY[]::uuid[];
  v_variance bigint := 0;
  v_exceeded_cash_cap boolean := false;
  v_rec_status public.reconciliation_status;
  v_rec_id uuid;
  v_tx_id uuid := NULL;
  v_acc_courier_cash uuid;
  v_acc_clearing uuid;
  v_acc_merchant uuid;
  v_del RECORD;
  v_cod_tx_id uuid;
  v_dispute_id uuid := NULL;
  v_clean_notes text;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Votre compte doit être approuvé pour effectuer une réconciliation.';
  END IF;

  IF v_actor.role = 'direction' THEN
    v_can_reconcile := true;
  ELSIF v_actor.role = 'admin' THEN
    SELECT ap.can_reconcile_cash
    INTO v_can_reconcile
    FROM public.admin_permissions ap
    WHERE ap.admin_id = v_actor_id;
    v_can_reconcile := COALESCE(v_can_reconcile, false);
  END IF;

  IF NOT v_can_reconcile THEN
    RAISE EXCEPTION 'Permission insuffisante : accès réservé à la Direction ou à un Administrateur habilité (can_reconcile_cash).';
  END IF;

  SELECT * INTO v_courier FROM public.profiles WHERE id = p_courier_id;
  IF NOT FOUND OR (v_courier.role IS DISTINCT FROM 'courier' AND v_courier.can_deliver IS NOT TRUE) THEN
    RAISE EXCEPTION 'Livreur introuvable.';
  END IF;

  IF p_declared_cash_xaf IS NULL OR p_declared_cash_xaf < 0
     OR p_received_cash_xaf IS NULL OR p_received_cash_xaf < 0 THEN
    RAISE EXCEPTION 'Les montants déclarés et reçus doivent être positifs ou nuls.';
  END IF;

  SELECT * INTO v_rule
  FROM public.accounting_rules
  WHERE effective_from <= now()
    AND (effective_until IS NULL OR effective_until > now())
  ORDER BY effective_from DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Réconciliation bloquée : aucune règle comptable active n''est publiée par la Direction.';
  END IF;

  IF v_rule.max_courier_cash_holding_xaf IS NULL THEN
    RAISE EXCEPTION 'Réconciliation bloquée : le plafond d''espèces Livreur (max_courier_cash_holding_xaf) n''est pas encore configuré par la Direction.';
  END IF;

  INSERT INTO public.ledger_accounts (account_code, account_type, owner_id, currency)
  VALUES ('COURIER-CASH-' || p_courier_id::text, 'courier_cash_custody', p_courier_id, 'XAF')
  ON CONFLICT (account_type, owner_id) DO NOTHING;

  SELECT id INTO v_acc_courier_cash
  FROM public.ledger_accounts
  WHERE account_type = 'courier_cash_custody' AND owner_id = p_courier_id;

  SELECT id INTO v_acc_clearing
  FROM public.ledger_accounts
  WHERE account_type = 'platform_cash_clearing' AND owner_id IS NULL AND warehouse_id IS NULL;

  IF v_acc_courier_cash IS NULL OR v_acc_clearing IS NULL THEN
    RAISE EXCEPTION 'Comptes du grand livre manquants pour enregistrer la réconciliation.';
  END IF;

  FOR v_del IN
    SELECT d.id AS delivery_id, d.order_id, d.cash_collected_xaf, o.merchant_id, o.tracking_code
    FROM public.deliveries d
    JOIN public.orders o ON o.id = d.order_id
    WHERE d.courier_id = p_courier_id
      AND d.collection_method = 'cash'
      AND d.cash_collected_xaf > 0
      AND d.reconciliation_id IS NULL
      AND o.status = 'delivered'
    ORDER BY d.delivered_at ASC NULLS LAST, d.created_at ASC
    FOR UPDATE OF d
  LOOP
    v_expected_cash_xaf := v_expected_cash_xaf + v_del.cash_collected_xaf;
    v_delivery_ids := array_append(v_delivery_ids, v_del.delivery_id);

    INSERT INTO public.ledger_accounts (account_code, account_type, owner_id, currency)
    VALUES ('MERCHANT-' || v_del.merchant_id::text, 'merchant_payable', v_del.merchant_id, 'XAF')
    ON CONFLICT (account_type, owner_id) DO NOTHING;

    SELECT id INTO v_acc_merchant
    FROM public.ledger_accounts
    WHERE account_type = 'merchant_payable' AND owner_id = v_del.merchant_id;

    INSERT INTO public.ledger_transactions (
      idempotency_key, event_type, reference_type, reference_id,
      order_id, delivery_id, accounting_rule_id, description, created_by
    )
    VALUES (
      'cod_collected:' || v_del.delivery_id::text, 'cod_collected', 'deliveries', v_del.delivery_id,
      v_del.order_id, v_del.delivery_id, v_rule.id, 'COD espèces encaissées sur commande ' || v_del.tracking_code, v_actor_id
    )
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING id INTO v_cod_tx_id;

    IF v_cod_tx_id IS NOT NULL THEN
      INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
      VALUES
        (v_cod_tx_id, v_acc_courier_cash, v_del.cash_collected_xaf, 0),
        (v_cod_tx_id, v_acc_merchant, 0, v_del.cash_collected_xaf);
    END IF;
  END LOOP;

  IF COALESCE(array_length(v_delivery_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Aucune livraison encaissée en espèces n''est en attente de réconciliation pour ce Livreur.';
  END IF;

  v_exceeded_cash_cap := (v_expected_cash_xaf > v_rule.max_courier_cash_holding_xaf);
  v_variance := p_received_cash_xaf - v_expected_cash_xaf;
  v_rec_status := CASE
    WHEN v_variance = 0 THEN 'matched'::public.reconciliation_status
    ELSE 'variance_open'::public.reconciliation_status
  END;
  v_clean_notes := NULLIF(trim(COALESCE(p_notes, '')), '');
  v_rec_id := gen_random_uuid();

  IF p_received_cash_xaf > 0 THEN
    INSERT INTO public.ledger_transactions (
      idempotency_key, event_type, reference_type, reference_id,
      accounting_rule_id, description, created_by
    )
    VALUES (
      'courier_cash_deposited:' || v_rec_id::text, 'courier_cash_deposited', 'cash_reconciliations', v_rec_id,
      v_rule.id, 'Dépôt d''espèces Livreur ' || v_courier.full_name || ' (réconciliation ' || v_rec_id::text || ')', v_actor_id
    )
    RETURNING id INTO v_tx_id;

    INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
    VALUES
      (v_tx_id, v_acc_clearing, p_received_cash_xaf, 0),
      (v_tx_id, v_acc_courier_cash, 0, p_received_cash_xaf);
  END IF;

  INSERT INTO public.cash_reconciliations (
    id, courier_id, expected_cash_xaf, declared_cash_xaf, received_cash_xaf,
    status, ledger_transaction_id, verified_by, notes
  )
  VALUES (
    v_rec_id, p_courier_id, v_expected_cash_xaf, p_declared_cash_xaf, p_received_cash_xaf,
    v_rec_status, v_tx_id, v_actor_id, v_clean_notes
  );

  UPDATE public.deliveries
  SET reconciliation_id = v_rec_id,
      updated_at = timezone('utc', now())
  WHERE id = ANY(v_delivery_ids)
    AND reconciliation_id IS NULL;

  IF v_variance <> 0 THEN
    INSERT INTO public.disputes (
      reconciliation_id, dispute_type, disputed_amount_xaf, status, opened_by, resolution_note
    )
    VALUES (
      v_rec_id,
      CASE WHEN v_variance < 0 THEN 'cash_shortage'::public.dispute_type ELSE 'cash_surplus'::public.dispute_type END,
      ABS(v_variance), 'open', v_actor_id, v_clean_notes
    )
    RETURNING id INTO v_dispute_id;
  END IF;

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_actor_id, v_actor.role, 'courier_cash_reconciled', 'cash_reconciliations', v_rec_id::text,
    jsonb_build_object(
      'courier_id', p_courier_id,
      'delivery_count', array_length(v_delivery_ids, 1),
      'expected_cash_xaf', v_expected_cash_xaf,
      'declared_cash_xaf', p_declared_cash_xaf,
      'received_cash_xaf', p_received_cash_xaf,
      'variance_xaf', v_variance,
      'exceeded_cash_cap', v_exceeded_cash_cap,
      'max_courier_cash_holding_xaf', v_rule.max_courier_cash_holding_xaf,
      'status', v_rec_status,
      'ledger_transaction_id', v_tx_id,
      'dispute_id', v_dispute_id
    )
  );

  RETURN jsonb_build_object(
    'reconciliation_id', v_rec_id,
    'expected_cash_xaf', v_expected_cash_xaf,
    'received_cash_xaf', p_received_cash_xaf,
    'variance_xaf', v_variance,
    'exceeded_cash_cap', v_exceeded_cash_cap,
    'status', v_rec_status,
    'ledger_transaction_id', v_tx_id,
    'dispute_id', v_dispute_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.request_courier_payout(
  p_amount_xaf bigint,
  p_payment_method public.payment_provider
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_courier_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_acc_id uuid;
  v_net_balance bigint := 0;
  v_pending_payouts bigint := 0;
  v_available bigint := 0;
  v_payout_id uuid;
BEGIN
  v_courier_id := auth.uid();
  IF v_courier_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_courier_id;
  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR (v_profile.role IS DISTINCT FROM 'courier' AND v_profile.can_deliver IS NOT TRUE) THEN
    RAISE EXCEPTION 'Seul un Livreur approuvé peut demander un reversement.';
  END IF;

  IF p_amount_xaf IS NULL OR p_amount_xaf <= 0 THEN
    RAISE EXCEPTION 'Le montant du reversement demandé doit être strictement supérieur à 0 FCFA.';
  END IF;

  IF p_payment_method NOT IN ('airtel_money', 'moov_money', 'bank_transfer', 'cash_agency') THEN
    RAISE EXCEPTION 'Mode de reversement local invalide.';
  END IF;

  PERFORM public.internal_accrue_courier_fees(v_courier_id, v_courier_id);

  SELECT id INTO v_acc_id
  FROM public.ledger_accounts
  WHERE account_type = 'courier_fee_payable' AND owner_id = v_courier_id;

  SELECT COALESCE(net_credit_balance_xaf, 0)
  INTO v_net_balance
  FROM public.v_ledger_account_balances
  WHERE account_id = v_acc_id;

  SELECT COALESCE(SUM(amount_xaf), 0)::bigint
  INTO v_pending_payouts
  FROM public.payouts
  WHERE beneficiary_id = v_courier_id
    AND status IN ('requested', 'approved');

  v_available := COALESCE(v_net_balance, 0) - COALESCE(v_pending_payouts, 0);

  IF p_amount_xaf > v_available THEN
    RAISE EXCEPTION 'Solde disponible insuffisant pour ce reversement (disponible : % FCFA, demandé : % FCFA).',
      GREATEST(0, v_available), p_amount_xaf;
  END IF;

  INSERT INTO public.payouts (
    beneficiary_id, beneficiary_role, ledger_account_id, amount_xaf, payment_method, status
  )
  VALUES (
    v_courier_id, 'courier', v_acc_id, p_amount_xaf, p_payment_method, 'requested'
  )
  RETURNING id INTO v_payout_id;

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_courier_id,
    'courier',
    'courier_payout_requested',
    'payouts',
    v_payout_id::text,
    jsonb_build_object(
      'amount_xaf', p_amount_xaf,
      'payment_method', p_payment_method
    )
  );

  RETURN v_payout_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_direction_courier_payout(
  p_courier_id uuid,
  p_amount_xaf bigint,
  p_payment_method public.payment_provider
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_courier public.profiles%ROWTYPE;
  v_acc_id uuid;
  v_net_balance bigint := 0;
  v_pending_payouts bigint := 0;
  v_available bigint := 0;
  v_payout_id uuid;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND
     OR v_actor.role IS DISTINCT FROM 'direction'
     OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Seule la Direction approuvée peut préparer un reversement Livreur.';
  END IF;

  SELECT * INTO v_courier FROM public.profiles WHERE id = p_courier_id;
  IF NOT FOUND OR (v_courier.role IS DISTINCT FROM 'courier' AND v_courier.can_deliver IS NOT TRUE) THEN
    RAISE EXCEPTION 'Livreur introuvable.';
  END IF;

  IF p_amount_xaf IS NULL OR p_amount_xaf <= 0 THEN
    RAISE EXCEPTION 'Le montant doit être strictement supérieur à 0 FCFA.';
  END IF;

  IF p_payment_method NOT IN ('airtel_money', 'moov_money', 'bank_transfer', 'cash_agency') THEN
    RAISE EXCEPTION 'Mode de reversement local invalide.';
  END IF;

  PERFORM public.internal_accrue_courier_fees(p_courier_id, v_actor_id);

  SELECT id INTO v_acc_id
  FROM public.ledger_accounts
  WHERE account_type = 'courier_fee_payable' AND owner_id = p_courier_id;

  SELECT COALESCE(net_credit_balance_xaf, 0)
  INTO v_net_balance
  FROM public.v_ledger_account_balances
  WHERE account_id = v_acc_id;

  SELECT COALESCE(SUM(amount_xaf), 0)::bigint
  INTO v_pending_payouts
  FROM public.payouts
  WHERE beneficiary_id = p_courier_id
    AND status IN ('requested', 'approved');

  v_available := COALESCE(v_net_balance, 0) - COALESCE(v_pending_payouts, 0);
  IF p_amount_xaf > v_available THEN
    RAISE EXCEPTION 'Solde disponible insuffisant (disponible : % FCFA, montant : % FCFA).',
      GREATEST(0, v_available), p_amount_xaf;
  END IF;

  INSERT INTO public.payouts (
    beneficiary_id, beneficiary_role, ledger_account_id, amount_xaf,
    payment_method, status, approved_by, approved_at
  )
  VALUES (
    p_courier_id, 'courier', v_acc_id, p_amount_xaf,
    p_payment_method, 'approved', v_actor_id, timezone('utc', now())
  )
  RETURNING id INTO v_payout_id;

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_actor_id,
    'direction',
    'courier_payout_created_approved',
    'payouts',
    v_payout_id::text,
    jsonb_build_object(
      'courier_id', p_courier_id,
      'amount_xaf', p_amount_xaf,
      'payment_method', p_payment_method
    )
  );

  RETURN v_payout_id;
END;
$$;
