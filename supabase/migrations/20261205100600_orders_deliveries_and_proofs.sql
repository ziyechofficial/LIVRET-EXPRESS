-- ============================================================================
-- Migration 0006 : Commandes, livraisons, historique des tarifs livreur,
-- preuves photographiques privées et notifications
-- ============================================================================

CREATE TYPE public.order_source AS ENUM (
  'manual',
  'shopify',
  'youcan',
  'wix',
  'adafriq'
);

CREATE TYPE public.confirmation_mode AS ENUM (
  'merchant',
  'closer'
);

CREATE TYPE public.order_status AS ENUM (
  'new',
  'pending_confirmation',
  'confirmed',
  'preparing',
  'ready_for_pickup',
  'picked_up',
  'in_transit',
  'delivered',
  'delivery_failed',
  'returned_to_warehouse',
  'returned_to_merchant',
  'canceled',
  'refunded'
);

CREATE TYPE public.courier_fee_status AS ENUM (
  'awaiting_proposal',
  'awaiting_approval',
  'approved',
  'rejected'
);

CREATE TYPE public.delivery_fee_action AS ENUM (
  'proposed',
  'counter_proposed',
  'approved',
  'rejected'
);

CREATE TYPE public.collection_method AS ENUM (
  'cash',
  'airtel_money',
  'moov_money',
  'prepaid'
);

CREATE TYPE public.proof_type AS ENUM (
  'pickup',
  'delivered',
  'delivery_failed',
  'returned'
);

-- Commandes clients gérées sur la plateforme
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_code text NOT NULL UNIQUE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
  merchant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  source public.order_source NOT NULL DEFAULT 'manual',
  external_order_id text,
  confirmation_mode public.confirmation_mode NOT NULL,
  closer_id uuid REFERENCES public.profiles(id),
  confirmed_by uuid REFERENCES public.profiles(id),
  confirmed_at timestamptz,
  warehouse_id uuid REFERENCES public.warehouses(id),
  prepared_by uuid REFERENCES public.profiles(id),
  prepared_at timestamptz,
  packaging_type_id uuid REFERENCES public.packaging_types(id),
  accounting_rule_id uuid,
  customer_name text NOT NULL CHECK (char_length(trim(customer_name)) >= 2),
  customer_phone text NOT NULL CHECK (customer_phone ~ '^\+235[0-9]{8}$'),
  zone_id uuid NOT NULL REFERENCES public.geo_zones(id) ON DELETE RESTRICT,
  delivery_landmark text NOT NULL CHECK (char_length(trim(delivery_landmark)) >= 3),
  gps_lat numeric(9, 6),
  gps_lng numeric(9, 6),
  cod_amount_xaf bigint NOT NULL CHECK (cod_amount_xaf >= 0),
  status public.order_status NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_orders_external_import
  ON public.orders(store_id, source, external_order_id)
  WHERE external_order_id IS NOT NULL;

CREATE INDEX idx_orders_merchant_status ON public.orders(merchant_id, status, created_at DESC);
CREATE INDEX idx_orders_closer_status ON public.orders(closer_id, status) WHERE closer_id IS NOT NULL;
CREATE INDEX idx_orders_zone ON public.orders(zone_id);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Rattachement différé des clés étrangères de l'entrepôt vers orders
ALTER TABLE public.inventory_movements
  ADD CONSTRAINT fk_inventory_movements_order
  FOREIGN KEY (reference_order_id) REFERENCES public.orders(id) ON DELETE SET NULL;

ALTER TABLE public.warehouse_incidents
  ADD CONSTRAINT fk_warehouse_incidents_order
  FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE SET NULL;

-- Bloque la création de nouvelles commandes si KYC non approuvé ou abonnement non actif
-- (délai de grâce, suspension impayée et résiliation bloquent les nouvelles commandes)
CREATE OR REPLACE FUNCTION public.enforce_order_creation_eligibility()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store_owner uuid;
BEGIN
  SELECT merchant_id INTO v_store_owner FROM public.stores WHERE id = NEW.store_id AND is_active = true;
  IF v_store_owner IS DISTINCT FROM NEW.merchant_id THEN
    RAISE EXCEPTION 'La boutique est invalide, inactive ou n''appartient pas à ce commerçant.';
  END IF;

  IF NOT public.has_active_merchant_subscription(NEW.merchant_id) THEN
    RAISE EXCEPTION 'Compte non approuvé ou abonnement inactif : création de nouvelle commande bloquée.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_orders_eligibility
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_order_creation_eligibility();

-- Articles d'une commande
CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  product_label text NOT NULL CHECK (char_length(trim(product_label)) >= 1),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price_xaf bigint NOT NULL CHECK (unit_price_xaf >= 0)
);

CREATE INDEX idx_order_items_order ON public.order_items(order_id);

-- Missions de livraison et workflow d'approbation du tarif livreur
CREATE TABLE public.deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  courier_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assigned_by uuid NOT NULL REFERENCES public.profiles(id),
  proposed_fee_xaf bigint CHECK (proposed_fee_xaf IS NULL OR proposed_fee_xaf > 0),
  fee_status public.courier_fee_status NOT NULL DEFAULT 'awaiting_proposal',
  approved_fee_xaf bigint CHECK (approved_fee_xaf IS NULL OR approved_fee_xaf > 0),
  fee_decided_by uuid REFERENCES public.profiles(id),
  fee_decided_at timestamptz,
  fee_decision_note text,
  handover_by uuid REFERENCES public.profiles(id),
  pickup_at timestamptz,
  delivered_at timestamptz,
  failed_reason text,
  cash_collected_xaf bigint NOT NULL DEFAULT 0 CHECK (cash_collected_xaf >= 0),
  collection_method public.collection_method,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT deliveries_fee_approval_trace_check CHECK (
    fee_status <> 'approved'
    OR (approved_fee_xaf IS NOT NULL AND fee_decided_by IS NOT NULL AND fee_decided_at IS NOT NULL)
  )
);

CREATE INDEX idx_deliveries_courier_fee_status ON public.deliveries(courier_id, fee_status);

CREATE TRIGGER trg_deliveries_updated_at
  BEFORE UPDATE ON public.deliveries
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Verrou strict : aucune récupération ne peut démarrer avant approbation du tarif livreur
CREATE OR REPLACE FUNCTION public.enforce_approved_fee_before_pickup_on_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('picked_up', 'in_transit', 'delivered')
     AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.deliveries d
      WHERE d.order_id = NEW.id
        AND d.fee_status = 'approved'
        AND d.approved_fee_xaf IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Le tarif proposé par le livreur doit être approuvé avant de commencer la récupération.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_orders_require_approved_fee_for_pickup
  BEFORE UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_approved_fee_before_pickup_on_order();

-- Contrôle strict des champs et transitions de statut autorisés selon le rôle sur orders (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.validate_order_update_by_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_role public.user_role;
  v_status public.account_status;
  v_can_dispatch boolean;
  v_can_warehouse boolean;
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

  IF v_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Compte non approuvé.';
  END IF;

  IF v_role = 'direction' THEN
    RETURN NEW;
  END IF;

  -- Aucun acteur autre que Direction ne peut réattribuer la commande à un autre commerçant/boutique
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

  IF v_role = 'closer' THEN
    IF OLD.confirmation_mode <> 'closer' OR OLD.closer_id IS DISTINCT FROM v_actor_id THEN
      RAISE EXCEPTION 'Ce Closer n''est pas affecté à cette commande.';
    END IF;
    IF NEW.cod_amount_xaf IS DISTINCT FROM OLD.cod_amount_xaf
       OR NEW.closer_id IS DISTINCT FROM OLD.closer_id
       OR NEW.warehouse_id IS DISTINCT FROM OLD.warehouse_id THEN
      RAISE EXCEPTION 'Un Closer ne peut pas modifier le montant COD ni les affectations.';
    END IF;
    IF NEW.status NOT IN ('pending_confirmation', 'confirmed', 'canceled') THEN
      RAISE EXCEPTION 'Statut de commande non autorisé pour un Closer.';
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

  IF v_role = 'courier' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.deliveries d
      WHERE d.order_id = OLD.id AND d.courier_id = v_actor_id
    ) THEN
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

  RAISE EXCEPTION 'Rôle non autorisé à modifier une commande.';
END;
$$;

CREATE TRIGGER trg_orders_validate_update_by_role
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_order_update_by_role();

CREATE OR REPLACE FUNCTION public.enforce_approved_fee_on_delivery_timestamps()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF (NEW.pickup_at IS NOT NULL OR NEW.delivered_at IS NOT NULL)
     AND (NEW.fee_status IS DISTINCT FROM 'approved' OR NEW.approved_fee_xaf IS NULL) THEN
    RAISE EXCEPTION 'Impossible d''horodater une récupération ou livraison sans tarif approuvé.';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_deliveries_require_approved_fee
  BEFORE INSERT OR UPDATE OF pickup_at, delivered_at ON public.deliveries
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_approved_fee_on_delivery_timestamps();

-- Historique immuable de chaque proposition, modification et décision sur le tarif livreur
CREATE TABLE public.delivery_fee_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL REFERENCES public.deliveries(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES public.profiles(id),
  actor_role public.user_role NOT NULL,
  action public.delivery_fee_action NOT NULL,
  amount_xaf bigint NOT NULL CHECK (amount_xaf > 0),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_delivery_fee_history_delivery ON public.delivery_fee_history(delivery_id, created_at ASC);

CREATE TRIGGER trg_delivery_fee_history_immutable
  BEFORE UPDATE OR DELETE ON public.delivery_fee_history
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_row_mutation();

-- Journal chronologique immuable des événements de statut de chaque commande
CREATE TABLE public.delivery_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status public.order_status NOT NULL,
  note text,
  actor_id uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_delivery_events_order ON public.delivery_events(order_id, created_at ASC);

CREATE TRIGGER trg_delivery_events_immutable
  BEFORE UPDATE OR DELETE ON public.delivery_events
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_row_mutation();

-- Contrôle l'identité, l'affectation et les statuts autorisés à l'ajout d'un événement de livraison (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.validate_delivery_event_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_actor_role public.user_role;
  v_actor_status public.account_status;
  v_can_dispatch boolean;
  v_can_warehouse boolean;
  v_delivery public.deliveries%ROWTYPE;
  v_has_delivery boolean := false;
BEGIN
  IF auth.uid() IS NULL AND current_user NOT IN ('authenticated', 'anon') THEN
    SELECT * INTO v_order FROM public.orders WHERE id = NEW.order_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Commande introuvable pour cet événement.';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.actor_id IS DISTINCT FROM auth.uid() OR NEW.actor_id IS NULL THEN
    RAISE EXCEPTION 'L''auteur de l''événement doit correspondre à l''utilisateur authentifié.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = NEW.order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable pour cet événement.';
  END IF;

  v_actor_role := public.current_user_role();
  v_actor_status := public.current_user_account_status();
  v_can_dispatch := public.has_admin_permission('can_dispatch');
  v_can_warehouse := public.has_admin_permission('can_manage_warehouse');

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

  IF v_actor_role = 'closer' THEN
    IF v_order.confirmation_mode = 'closer'
       AND v_order.closer_id = NEW.actor_id
       AND NEW.status IN ('pending_confirmation', 'confirmed', 'canceled') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Ce Closer ne peut pas enregistrer ce statut sur cette commande.';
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

  IF v_actor_role = 'courier' THEN
    IF v_has_delivery
       AND v_delivery.courier_id = NEW.actor_id
       AND NEW.status IN ('picked_up', 'in_transit', 'delivered', 'delivery_failed', 'returned_to_warehouse') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Ce livreur ne peut pas enregistrer ce statut sur cette commande.';
  END IF;

  RAISE EXCEPTION 'Rôle non autorisé à enregistrer un événement de livraison.';
END;
$$;

CREATE TRIGGER trg_delivery_events_validate_insert
  BEFORE INSERT ON public.delivery_events
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_delivery_event_insert();

-- Preuves photographiques privées des livreurs (jamais visibles par les commerçants)
CREATE TABLE public.delivery_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL REFERENCES public.deliveries(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  proof_type public.proof_type NOT NULL,
  storage_path text NOT NULL,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_delivery_proofs_delivery ON public.delivery_proofs(delivery_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.validate_delivery_proof_uploader()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delivery_courier uuid;
  v_delivery_order uuid;
  v_uploader_role public.user_role;
BEGIN
  SELECT courier_id, order_id
  INTO v_delivery_courier, v_delivery_order
  FROM public.deliveries
  WHERE id = NEW.delivery_id;

  SELECT role INTO v_uploader_role FROM public.profiles WHERE id = NEW.uploaded_by;

  IF v_delivery_courier IS DISTINCT FROM NEW.uploaded_by OR v_uploader_role IS DISTINCT FROM 'courier' THEN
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

CREATE TRIGGER trg_delivery_proofs_validate_uploader
  BEFORE INSERT ON public.delivery_proofs
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_delivery_proof_uploader();

-- Notifications applicatives (filtrées côté métier selon le forfait Standard vs PRO / PRO MAX)
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
