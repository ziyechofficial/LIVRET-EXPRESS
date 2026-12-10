-- ============================================================================
-- Migration 0008 : Politiques Row Level Security (RLS), verrous complémentaires
-- et espaces privés Supabase Storage
-- ============================================================================

-- Garde-fou SQL : contrôle strict des champs modifiables sur deliveries selon le rôle (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.validate_delivery_update_by_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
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

  IF v_actor_role = 'courier' THEN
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

  RAISE EXCEPTION 'Rôle non autorisé à modifier cette livraison.';
END;
$$;

CREATE TRIGGER trg_deliveries_validate_update_by_role
  BEFORE UPDATE ON public.deliveries
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_delivery_update_by_role();

-- Vue comptable respectant les politiques RLS de l'utilisateur appelant
ALTER VIEW public.v_ledger_account_balances SET (security_invoker = true);

-- Activation RLS sur l'ensemble des tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kyc_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.legal_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.geo_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packaging_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warehouse_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_fee_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounting_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_reconciliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1. PROFILES & ADMIN PERMISSIONS
-- ----------------------------------------------------------------------------
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT
  USING (
    id = auth.uid()
    OR public.is_direction()
    OR public.is_approved_admin()
  );

-- Inscription publique limitée à merchant_standard / closer / courier en pending_review
-- Comptes internes Direction et Admin créés uniquement par la Direction
CREATE POLICY profiles_insert_policy ON public.profiles
  FOR INSERT
  WITH CHECK (
    (
      id = auth.uid()
      AND role IN ('merchant_standard', 'closer', 'courier')
      AND account_status = 'pending_review'
      AND is_internal_account = false
      AND created_by IS NULL
      AND approved_by IS NULL
      AND approved_at IS NULL
    )
    OR public.is_direction()
  );

-- Politique sans relecture directe de public.profiles (évite toute récursion RLS)
CREATE POLICY profiles_update_policy ON public.profiles
  FOR UPDATE
  USING (
    id = auth.uid()
    OR public.is_direction()
    OR (
      public.has_admin_permission('can_review_kyc')
      AND id <> auth.uid()
      AND role NOT IN ('direction', 'admin')
      AND is_internal_account = false
    )
  )
  WITH CHECK (
    public.is_direction()
    OR (
      public.has_admin_permission('can_review_kyc')
      AND id <> auth.uid()
      AND role NOT IN ('direction', 'admin')
      AND is_internal_account = false
    )
    OR (
      id = auth.uid()
      AND role = public.current_user_role()
      AND account_status = public.current_user_account_status()
      AND is_internal_account = public.current_user_is_internal()
      AND created_by IS NOT DISTINCT FROM public.current_user_created_by()
      AND approved_by IS NOT DISTINCT FROM public.current_user_approved_by()
      AND approved_at IS NOT DISTINCT FROM public.current_user_approved_at()
    )
  );

CREATE POLICY admin_permissions_select_policy ON public.admin_permissions
  FOR SELECT
  USING (admin_id = auth.uid() OR public.is_direction());

CREATE POLICY admin_permissions_write_policy ON public.admin_permissions
  FOR ALL
  USING (public.is_direction())
  WITH CHECK (public.is_direction());

-- ----------------------------------------------------------------------------
-- 2. KYC, DOCUMENTS LÉGAUX & AUDIT
-- ----------------------------------------------------------------------------
CREATE POLICY partner_applications_select_policy ON public.partner_applications
  FOR SELECT
  USING (
    user_id = auth.uid()
    OR public.is_direction()
    OR public.has_admin_permission('can_review_kyc')
  );

CREATE POLICY partner_applications_insert_policy ON public.partner_applications
  FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'pending_review'
    AND requested_role NOT IN ('direction', 'admin')
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND rejection_reason IS NULL
  );

CREATE POLICY partner_applications_update_policy ON public.partner_applications
  FOR UPDATE
  USING (public.is_direction() OR public.has_admin_permission('can_review_kyc'))
  WITH CHECK (public.is_direction() OR public.has_admin_permission('can_review_kyc'));

CREATE POLICY kyc_documents_select_policy ON public.kyc_documents
  FOR SELECT
  USING (
    user_id = auth.uid()
    OR public.is_direction()
    OR public.has_admin_permission('can_review_kyc')
  );

CREATE POLICY kyc_documents_insert_policy ON public.kyc_documents
  FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.partner_applications pa
      WHERE pa.id = kyc_documents.application_id
        AND pa.user_id = auth.uid()
        AND pa.status = 'pending_review'
    )
  );

CREATE POLICY legal_documents_select_policy ON public.legal_documents
  FOR SELECT
  USING (is_current = true OR public.is_direction());

CREATE POLICY legal_documents_write_policy ON public.legal_documents
  FOR ALL
  USING (public.is_direction())
  WITH CHECK (public.is_direction());

CREATE POLICY legal_acceptances_select_policy ON public.legal_acceptances
  FOR SELECT
  USING (
    user_id = auth.uid()
    OR public.is_direction()
    OR public.has_admin_permission('can_review_kyc')
  );

CREATE POLICY legal_acceptances_insert_policy ON public.legal_acceptances
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY audit_logs_select_policy ON public.audit_logs
  FOR SELECT
  USING (public.is_direction());

-- ----------------------------------------------------------------------------
-- 3. FORFAITS, ABONNEMENTS & PAIEMENTS
-- ----------------------------------------------------------------------------
CREATE POLICY subscription_plans_select_policy ON public.subscription_plans
  FOR SELECT
  USING (is_active = true OR public.is_direction());

CREATE POLICY subscription_plans_write_policy ON public.subscription_plans
  FOR ALL
  USING (public.is_direction())
  WITH CHECK (public.is_direction());

CREATE POLICY subscriptions_select_policy ON public.subscriptions
  FOR SELECT
  USING (
    merchant_id = auth.uid()
    OR public.is_direction()
    OR public.has_admin_permission('can_verify_local_payments')
  );

CREATE POLICY subscriptions_insert_policy ON public.subscriptions
  FOR INSERT
  WITH CHECK (
    (
      merchant_id = auth.uid()
      AND public.is_approved_merchant()
      AND status = 'pending_initial_payment'
      AND current_period_start IS NULL
      AND current_period_end IS NULL
      AND grace_until IS NULL
      AND external_customer_id IS NULL
      AND external_subscription_id IS NULL
      AND cancel_at_period_end = false
      AND canceled_at IS NULL
      AND activated_payment_id IS NULL
      AND activation_source IS NULL
      AND activated_by IS NULL
      AND activated_at IS NULL
    )
    OR (
      public.is_direction()
      AND status = 'pending_initial_payment'
      AND activated_payment_id IS NULL
      AND activation_source IS NULL
      AND activated_by IS NULL
      AND activated_at IS NULL
    )
  );

-- Un Administrateur can_verify_local_payments ne peut PAS modifier directement subscriptions.
-- Seule la Direction peut gérer les états hors activation (grâce, verrouillage, résiliation) ;
-- le passage à 'active' reste exclusivement réservé au déclencheur de paiement confirmé.
CREATE POLICY subscriptions_update_policy ON public.subscriptions
  FOR UPDATE
  USING (public.is_direction())
  WITH CHECK (
    public.is_direction()
    AND status IN ('pending_initial_payment', 'grace_period', 'past_due_locked', 'canceled')
  );

CREATE POLICY subscription_payments_select_policy ON public.subscription_payments
  FOR SELECT
  USING (
    merchant_id = auth.uid()
    OR public.is_direction()
    OR public.has_admin_permission('can_verify_local_payments')
  );

CREATE POLICY subscription_payments_insert_policy ON public.subscription_payments
  FOR INSERT
  WITH CHECK (
    merchant_id = auth.uid()
    AND public.is_approved_merchant()
    AND status = 'pending_verification'
    AND provider <> 'stripe'
    AND verified_by IS NULL
    AND verified_at IS NULL
    AND verification_notes IS NULL
    AND billing_period_start IS NULL
    AND billing_period_end IS NULL
    AND EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.id = subscription_payments.subscription_id
        AND s.merchant_id = auth.uid()
    )
  );

CREATE POLICY subscription_payments_update_policy ON public.subscription_payments
  FOR UPDATE
  USING (
    status = 'pending_verification'
    AND provider <> 'stripe'
    AND (public.is_direction() OR public.has_admin_permission('can_verify_local_payments'))
  )
  WITH CHECK (
    provider <> 'stripe'
    AND status IN ('confirmed', 'rejected')
    AND verified_by = auth.uid()
    AND verified_at IS NOT NULL
    AND (public.is_direction() OR public.has_admin_permission('can_verify_local_payments'))
  );

-- ----------------------------------------------------------------------------
-- 4. BOUTIQUES, INTÉGRATIONS, ZONES, ENTREPÔTS & STOCKS
-- ----------------------------------------------------------------------------
CREATE POLICY stores_select_policy ON public.stores
  FOR SELECT
  USING (
    merchant_id = auth.uid()
    OR public.is_direction()
    OR public.is_approved_admin()
  );

CREATE POLICY stores_insert_policy ON public.stores
  FOR INSERT
  WITH CHECK (
    (merchant_id = auth.uid() AND public.has_active_merchant_subscription(auth.uid()))
    OR public.is_direction()
  );

CREATE POLICY stores_update_policy ON public.stores
  FOR UPDATE
  USING (
    (merchant_id = auth.uid() AND public.has_active_merchant_subscription(auth.uid()))
    OR public.is_direction()
  )
  WITH CHECK (
    (merchant_id = auth.uid() AND public.has_active_merchant_subscription(auth.uid()))
    OR public.is_direction()
  );

CREATE POLICY stores_delete_policy ON public.stores
  FOR DELETE
  USING (public.is_direction());

-- Les secrets chiffrés d'intégration ne sont lisibles que par le commerçant propriétaire ou la Direction
CREATE POLICY store_integrations_select_policy ON public.store_integrations
  FOR SELECT
  USING (
    merchant_id = auth.uid()
    OR public.is_direction()
  );

CREATE POLICY store_integrations_write_policy ON public.store_integrations
  FOR ALL
  USING (
    (merchant_id = auth.uid() AND public.has_active_merchant_subscription(auth.uid()))
    OR public.is_direction()
  )
  WITH CHECK (
    (merchant_id = auth.uid() AND public.has_active_merchant_subscription(auth.uid()))
    OR public.is_direction()
  );

CREATE POLICY geo_zones_select_policy ON public.geo_zones
  FOR SELECT
  USING (is_active = true OR public.is_direction() OR public.has_admin_permission('can_manage_zones'));

CREATE POLICY geo_zones_write_policy ON public.geo_zones
  FOR ALL
  USING (public.is_direction() OR public.has_admin_permission('can_manage_zones'))
  WITH CHECK (public.is_direction() OR public.has_admin_permission('can_manage_zones'));

CREATE POLICY warehouses_select_policy ON public.warehouses
  FOR SELECT
  USING (public.is_approved_user());

CREATE POLICY warehouses_write_policy ON public.warehouses
  FOR ALL
  USING (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'))
  WITH CHECK (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'));

CREATE POLICY products_select_policy ON public.products
  FOR SELECT
  USING (
    merchant_id = auth.uid()
    OR public.is_direction()
    OR public.has_admin_permission('can_manage_warehouse')
    OR public.has_admin_permission('can_dispatch')
  );

CREATE POLICY products_insert_policy ON public.products
  FOR INSERT
  WITH CHECK (
    (merchant_id = auth.uid() AND public.has_active_merchant_subscription(auth.uid()))
    OR public.is_direction()
  );

CREATE POLICY products_update_policy ON public.products
  FOR UPDATE
  USING (
    (merchant_id = auth.uid() AND public.has_active_merchant_subscription(auth.uid()))
    OR public.is_direction()
  )
  WITH CHECK (
    (merchant_id = auth.uid() AND public.has_active_merchant_subscription(auth.uid()))
    OR public.is_direction()
  );

CREATE POLICY products_delete_policy ON public.products
  FOR DELETE
  USING (public.is_direction());

CREATE POLICY packaging_types_select_policy ON public.packaging_types
  FOR SELECT
  USING (public.is_approved_user());

CREATE POLICY packaging_types_write_policy ON public.packaging_types
  FOR ALL
  USING (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'))
  WITH CHECK (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'));

CREATE POLICY inventory_items_select_policy ON public.inventory_items
  FOR SELECT
  USING (
    public.is_direction()
    OR public.has_admin_permission('can_manage_warehouse')
    OR public.has_admin_permission('can_dispatch')
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = inventory_items.product_id AND p.merchant_id = auth.uid()
    )
  );

CREATE POLICY inventory_items_write_policy ON public.inventory_items
  FOR ALL
  USING (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'))
  WITH CHECK (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'));

CREATE POLICY inventory_movements_select_policy ON public.inventory_movements
  FOR SELECT
  USING (
    public.is_direction()
    OR public.has_admin_permission('can_manage_warehouse')
    OR EXISTS (
      SELECT 1
      FROM public.inventory_items ii
      JOIN public.products p ON p.id = ii.product_id
      WHERE ii.id = inventory_movements.inventory_item_id
        AND p.merchant_id = auth.uid()
        AND public.current_user_role() IN ('merchant_pro', 'merchant_pro_max')
    )
  );

CREATE POLICY inventory_movements_insert_policy ON public.inventory_movements
  FOR INSERT
  WITH CHECK (
    performed_by = auth.uid()
    AND (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'))
  );

CREATE POLICY warehouse_incidents_select_policy ON public.warehouse_incidents
  FOR SELECT
  USING (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'));

CREATE POLICY warehouse_incidents_insert_policy ON public.warehouse_incidents
  FOR INSERT
  WITH CHECK (
    reported_by = auth.uid()
    AND (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'))
  );

CREATE POLICY warehouse_incidents_update_policy ON public.warehouse_incidents
  FOR UPDATE
  USING (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'))
  WITH CHECK (
    (public.is_direction() OR public.has_admin_permission('can_manage_warehouse'))
    AND (status <> 'resolved' OR resolved_by = auth.uid())
  );

-- ----------------------------------------------------------------------------
-- 5. COMMANDES, LIVRAISONS & PREUVES PHOTO PRIVÉES
-- ----------------------------------------------------------------------------
CREATE POLICY orders_select_policy ON public.orders
  FOR SELECT
  USING (
    merchant_id = auth.uid()
    OR (closer_id = auth.uid() AND confirmation_mode = 'closer')
    OR EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.order_id = orders.id AND d.courier_id = auth.uid()
    )
    OR public.is_direction()
    OR public.is_approved_admin()
  );

CREATE POLICY orders_insert_policy ON public.orders
  FOR INSERT
  WITH CHECK (
    (
      merchant_id = auth.uid()
      AND status = 'new'
      AND confirmed_by IS NULL
      AND confirmed_at IS NULL
      AND prepared_by IS NULL
      AND prepared_at IS NULL
      AND closer_id IS NULL
      AND warehouse_id IS NULL
    )
    OR public.is_direction()
    OR public.has_admin_permission('can_dispatch')
  );

CREATE POLICY orders_update_policy ON public.orders
  FOR UPDATE
  USING (
    public.is_direction()
    OR public.has_admin_permission('can_dispatch')
    OR public.has_admin_permission('can_manage_warehouse')
    OR (closer_id = auth.uid() AND confirmation_mode = 'closer')
    OR (merchant_id = auth.uid() AND confirmation_mode = 'merchant')
    OR EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.order_id = orders.id AND d.courier_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_direction()
    OR public.has_admin_permission('can_dispatch')
    OR public.has_admin_permission('can_manage_warehouse')
    OR (closer_id = auth.uid() AND confirmation_mode = 'closer')
    OR (merchant_id = auth.uid() AND confirmation_mode = 'merchant')
    OR EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.order_id = orders.id AND d.courier_id = auth.uid()
    )
  );

CREATE POLICY order_items_select_policy ON public.order_items
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (
          o.merchant_id = auth.uid()
          OR (o.closer_id = auth.uid() AND o.confirmation_mode = 'closer')
          OR EXISTS (SELECT 1 FROM public.deliveries d WHERE d.order_id = o.id AND d.courier_id = auth.uid())
          OR public.is_direction()
          OR public.is_approved_admin()
        )
    )
  );

CREATE POLICY order_items_insert_policy ON public.order_items
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id
        AND (
          (o.merchant_id = auth.uid() AND o.status = 'new' AND public.has_active_merchant_subscription(o.merchant_id))
          OR public.is_direction()
          OR public.has_admin_permission('can_dispatch')
        )
    )
  );

CREATE POLICY deliveries_select_policy ON public.deliveries
  FOR SELECT
  USING (
    courier_id = auth.uid()
    OR public.is_direction()
    OR public.is_approved_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = deliveries.order_id AND o.merchant_id = auth.uid()
    )
  );

CREATE POLICY deliveries_insert_policy ON public.deliveries
  FOR INSERT
  WITH CHECK (
    assigned_by = auth.uid()
    AND fee_status = 'awaiting_proposal'
    AND approved_fee_xaf IS NULL
    AND fee_decided_by IS NULL
    AND fee_decided_at IS NULL
    AND pickup_at IS NULL
    AND delivered_at IS NULL
    AND (public.is_direction() OR public.has_admin_permission('can_dispatch'))
  );

CREATE POLICY deliveries_update_policy ON public.deliveries
  FOR UPDATE
  USING (
    courier_id = auth.uid()
    OR public.is_direction()
    OR public.has_admin_permission('can_dispatch')
    OR public.has_admin_permission('can_approve_courier_fees')
    OR public.has_admin_permission('can_manage_warehouse')
  )
  WITH CHECK (
    courier_id = auth.uid()
    OR public.is_direction()
    OR public.has_admin_permission('can_dispatch')
    OR public.has_admin_permission('can_approve_courier_fees')
    OR public.has_admin_permission('can_manage_warehouse')
  );

CREATE POLICY delivery_fee_history_select_policy ON public.delivery_fee_history
  FOR SELECT
  USING (
    public.is_direction()
    OR public.has_admin_permission('can_approve_courier_fees')
    OR public.has_admin_permission('can_dispatch')
    OR EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.id = delivery_fee_history.delivery_id AND d.courier_id = auth.uid()
    )
  );

CREATE POLICY delivery_fee_history_insert_policy ON public.delivery_fee_history
  FOR INSERT
  WITH CHECK (
    actor_id = auth.uid()
    AND (
      public.is_direction()
      OR public.has_admin_permission('can_approve_courier_fees')
      OR (
        public.current_user_role() = 'courier'
        AND action = 'proposed'
        AND EXISTS (
          SELECT 1 FROM public.deliveries d
          WHERE d.id = delivery_fee_history.delivery_id AND d.courier_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY delivery_events_select_policy ON public.delivery_events
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = delivery_events.order_id
        AND (
          o.merchant_id = auth.uid()
          OR (o.closer_id = auth.uid() AND o.confirmation_mode = 'closer')
          OR EXISTS (SELECT 1 FROM public.deliveries d WHERE d.order_id = o.id AND d.courier_id = auth.uid())
          OR public.is_direction()
          OR public.is_approved_admin()
        )
    )
  );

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
            AND public.current_user_role() = 'closer'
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
            public.current_user_role() = 'courier'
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

-- Preuves photographiques : EXCLUSIVEMENT livreur auteur, Direction ou Admin habilité
-- Interdit à tout commerçant (Standard, PRO, PRO MAX)
CREATE POLICY delivery_proofs_select_policy ON public.delivery_proofs
  FOR SELECT
  USING (
    (uploaded_by = auth.uid() AND public.current_user_role() = 'courier')
    OR public.is_direction()
    OR public.has_admin_permission('can_view_delivery_proofs')
  );

CREATE POLICY delivery_proofs_insert_policy ON public.delivery_proofs
  FOR INSERT
  WITH CHECK (
    uploaded_by = auth.uid()
    AND public.current_user_role() = 'courier'
    AND public.is_approved_user()
  );

CREATE POLICY notifications_select_policy ON public.notifications
  FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY notifications_update_policy ON public.notifications
  FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 6. COMPTABILITÉ, RÉCONCILIATIONS, LITIGES & REVERSEMENTS
-- ----------------------------------------------------------------------------
CREATE POLICY accounting_rules_select_policy ON public.accounting_rules
  FOR SELECT
  USING (public.is_direction() OR public.is_approved_admin());

CREATE POLICY accounting_rules_insert_policy ON public.accounting_rules
  FOR INSERT
  WITH CHECK (public.is_direction());

CREATE POLICY ledger_accounts_select_policy ON public.ledger_accounts
  FOR SELECT
  USING (
    owner_id = auth.uid()
    OR public.is_direction()
    OR (
      public.has_admin_permission('can_reconcile_cash')
      AND account_type IN ('courier_cash_custody', 'platform_cash_clearing', 'dispute_suspense')
    )
  );

CREATE POLICY ledger_lines_select_policy ON public.ledger_lines
  FOR SELECT
  USING (
    public.is_direction()
    OR EXISTS (
      SELECT 1 FROM public.ledger_accounts la
      WHERE la.id = ledger_lines.account_id
        AND (
          la.owner_id = auth.uid()
          OR (
            public.has_admin_permission('can_reconcile_cash')
            AND la.account_type IN ('courier_cash_custody', 'platform_cash_clearing', 'dispute_suspense')
          )
        )
    )
  );

CREATE POLICY ledger_transactions_select_policy ON public.ledger_transactions
  FOR SELECT
  USING (
    public.is_direction()
    OR EXISTS (
      SELECT 1
      FROM public.ledger_lines ll
      JOIN public.ledger_accounts la ON la.id = ll.account_id
      WHERE ll.transaction_id = ledger_transactions.id
        AND (
          la.owner_id = auth.uid()
          OR (
            public.has_admin_permission('can_reconcile_cash')
            AND la.account_type IN ('courier_cash_custody', 'platform_cash_clearing', 'dispute_suspense')
          )
        )
    )
  );

CREATE POLICY cash_reconciliations_select_policy ON public.cash_reconciliations
  FOR SELECT
  USING (
    courier_id = auth.uid()
    OR public.is_direction()
    OR public.has_admin_permission('can_reconcile_cash')
  );

CREATE POLICY cash_reconciliations_insert_policy ON public.cash_reconciliations
  FOR INSERT
  WITH CHECK (
    verified_by = auth.uid()
    AND (public.is_direction() OR public.has_admin_permission('can_reconcile_cash'))
  );

CREATE POLICY disputes_select_policy ON public.disputes
  FOR SELECT
  USING (
    public.is_direction()
    OR public.has_admin_permission('can_reconcile_cash')
    OR public.has_admin_permission('can_manage_warehouse')
  );

CREATE POLICY disputes_insert_policy ON public.disputes
  FOR INSERT
  WITH CHECK (
    opened_by = auth.uid()
    AND status = 'open'
    AND resolved_by IS NULL
    AND resolved_at IS NULL
    AND resolution_transaction_id IS NULL
    AND (
      public.is_direction()
      OR public.has_admin_permission('can_reconcile_cash')
      OR public.has_admin_permission('can_manage_warehouse')
    )
  );

CREATE POLICY disputes_update_policy ON public.disputes
  FOR UPDATE
  USING (public.is_direction())
  WITH CHECK (
    public.is_direction()
    AND (status <> 'resolved' OR resolved_by = auth.uid())
  );

CREATE POLICY payouts_select_policy ON public.payouts
  FOR SELECT
  USING (
    beneficiary_id = auth.uid()
    OR public.is_direction()
    OR public.has_admin_permission('can_reconcile_cash')
  );

CREATE POLICY payouts_insert_policy ON public.payouts
  FOR INSERT
  WITH CHECK (
    (
      beneficiary_id = auth.uid()
      AND public.is_approved_user()
      AND status = 'requested'
      AND ledger_transaction_id IS NULL
      AND approved_by IS NULL
      AND approved_at IS NULL
      AND paid_by IS NULL
      AND paid_at IS NULL
      AND EXISTS (
        SELECT 1 FROM public.ledger_accounts la
        WHERE la.id = payouts.ledger_account_id
          AND la.owner_id = auth.uid()
      )
    )
    OR public.is_direction()
  );

CREATE POLICY payouts_update_policy ON public.payouts
  FOR UPDATE
  USING (public.is_direction())
  WITH CHECK (
    public.is_direction()
    AND (status <> 'paid' OR paid_by = auth.uid())
  );

-- ----------------------------------------------------------------------------
-- 7. BUCKETS PRIVÉS SUPABASE STORAGE & POLITIQUES D'ACCÈS
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'kyc-documents',
    'kyc-documents',
    false,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  ),
  (
    'payment-proofs',
    'payment-proofs',
    false,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  ),
  (
    'delivery-proofs',
    'delivery-proofs',
    false,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  )
ON CONFLICT (id) DO NOTHING;

-- Bucket privé kyc-documents : dossier utilisateur -> proprio (en attente ou refusé) + Direction + Admin KYC
CREATE POLICY storage_kyc_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'kyc-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND public.current_user_account_status() IN ('pending_review', 'rejected')
  );

CREATE POLICY storage_kyc_select_authorized ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'kyc-documents'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_direction()
      OR public.has_admin_permission('can_review_kyc')
    )
  );

-- Bucket privé payment-proofs : justificatifs paiement abonnement & reçus reversement
CREATE POLICY storage_payment_proofs_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'payment-proofs'
    AND (
      ((storage.foldername(name))[1] = auth.uid()::text AND public.is_approved_merchant())
      OR public.is_direction()
      OR public.has_admin_permission('can_verify_local_payments')
    )
  );

CREATE POLICY storage_payment_proofs_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-proofs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_direction()
      OR public.has_admin_permission('can_verify_local_payments')
      OR public.has_admin_permission('can_reconcile_cash')
    )
  );

-- Bucket privé delivery-proofs : photos des livreurs STRICTEMENT interdites aux commerçants
CREATE POLICY storage_delivery_proofs_insert_courier ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'delivery-proofs'
    AND public.current_user_role() = 'courier'
    AND public.is_approved_user()
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY storage_delivery_proofs_select_restricted ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'delivery-proofs'
    AND (
      ((storage.foldername(name))[1] = auth.uid()::text AND public.current_user_role() = 'courier')
      OR public.is_direction()
      OR public.has_admin_permission('can_view_delivery_proofs')
    )
  );
