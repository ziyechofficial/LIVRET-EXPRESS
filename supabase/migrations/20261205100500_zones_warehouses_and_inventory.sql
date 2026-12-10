-- ============================================================================
-- Migration 0005 : Zones géographiques, entrepôts, stocks, emballages et
-- opérations d'entrepôt (gérées par Administrateurs habilités)
-- ============================================================================

CREATE TYPE public.inventory_movement_type AS ENUM (
  'inbound_receipt',
  'reservation',
  'preparation_pack',
  'outbound_dispatch',
  'return_restock',
  'damaged_writeoff',
  'adjustment'
);

CREATE TYPE public.warehouse_incident_type AS ENUM (
  'damaged_product',
  'missing_item',
  'packaging_issue',
  'return_anomaly'
);

CREATE TYPE public.incident_status AS ENUM (
  'open',
  'resolved'
);

-- Zones géographiques du Tchad (N'Djamena + provinces), complétables par les admins autorisés
CREATE TABLE public.geo_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  region text NOT NULL,
  city text NOT NULL,
  district text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_geo_zones_region_city_district UNIQUE (region, city, district)
);

CREATE INDEX idx_geo_zones_city_active ON public.geo_zones(city, is_active);

CREATE TRIGGER trg_geo_zones_updated_at
  BEFORE UPDATE ON public.geo_zones
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Entrepôts logistiques (opérés par les Administrateurs habilités, sans profil Magasinier)
CREATE TABLE public.warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  city text NOT NULL,
  district text NOT NULL,
  address_landmark text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_warehouses_updated_at
  BEFORE UPDATE ON public.warehouses
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Catalogue produits des commerçants
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  merchant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sku text,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  unit_price_xaf bigint NOT NULL CHECK (unit_price_xaf >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_products_store ON public.products(store_id, is_active);
CREATE INDEX idx_products_merchant ON public.products(merchant_id);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_product_store_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store_owner uuid;
BEGIN
  SELECT merchant_id INTO v_store_owner FROM public.stores WHERE id = NEW.store_id;
  IF v_store_owner IS DISTINCT FROM NEW.merchant_id THEN
    RAISE EXCEPTION 'Le produit doit appartenir au même commerçant que la boutique associée.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_products_store_owner
  BEFORE INSERT OR UPDATE OF store_id, merchant_id ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_product_store_owner();

-- Types d'emballages par entrepôt (tarif unitaire configurable ou nul si inclus/non défini)
CREATE TABLE public.packaging_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  name text NOT NULL,
  unit_fee_xaf bigint CHECK (unit_fee_xaf IS NULL OR unit_fee_xaf >= 0),
  stock_quantity integer NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_packaging_types_updated_at
  BEFORE UPDATE ON public.packaging_types
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Niveaux de stock par produit et entrepôt
CREATE TABLE public.inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE CASCADE,
  quantity_available integer NOT NULL DEFAULT 0 CHECK (quantity_available >= 0),
  quantity_reserved integer NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
  quantity_damaged integer NOT NULL DEFAULT 0 CHECK (quantity_damaged >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_inventory_items_product_warehouse UNIQUE (product_id, warehouse_id)
);

CREATE INDEX idx_inventory_items_warehouse ON public.inventory_items(warehouse_id);

CREATE TRIGGER trg_inventory_items_updated_at
  BEFORE UPDATE ON public.inventory_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Journal immuable des mouvements de stock avec traçabilité stricte de l'auteur (Admin/Direction)
CREATE TABLE public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  movement_type public.inventory_movement_type NOT NULL,
  quantity_delta integer NOT NULL CHECK (quantity_delta <> 0),
  reference_order_id uuid,
  notes text,
  performed_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_inventory_movements_item ON public.inventory_movements(inventory_item_id, created_at DESC);
CREATE INDEX idx_inventory_movements_actor ON public.inventory_movements(performed_by, created_at DESC);

CREATE OR REPLACE FUNCTION public.validate_warehouse_actor()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_role public.user_role;
  v_status public.account_status;
  v_can_warehouse boolean;
BEGIN
  v_actor_id := CASE
    WHEN TG_TABLE_NAME = 'inventory_movements' THEN NEW.performed_by
    ELSE NEW.reported_by
  END;

  SELECT p.role, p.account_status, COALESCE(ap.can_manage_warehouse, false)
  INTO v_role, v_status, v_can_warehouse
  FROM public.profiles p
  LEFT JOIN public.admin_permissions ap ON ap.admin_id = p.id
  WHERE p.id = v_actor_id;

  IF v_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'L''auteur d''une opération d''entrepôt doit avoir un compte approuvé.';
  END IF;

  IF NOT (v_role = 'direction' OR (v_role = 'admin' AND v_can_warehouse)) THEN
    RAISE EXCEPTION 'Seul un Administrateur habilité (can_manage_warehouse) ou la Direction peut enregistrer un mouvement ou incident d''entrepôt.';
  END IF;

  IF TG_TABLE_NAME = 'inventory_movements' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.inventory_items ii
      WHERE ii.id = NEW.inventory_item_id AND ii.warehouse_id = NEW.warehouse_id
    ) THEN
      RAISE EXCEPTION 'L''entrepôt du mouvement ne correspond pas à celui de l''article en stock.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_inventory_movements_validate_actor
  BEFORE INSERT ON public.inventory_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_warehouse_actor();

CREATE TRIGGER trg_inventory_movements_immutable
  BEFORE UPDATE OR DELETE ON public.inventory_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_row_mutation();

-- Anomalies et produits endommagés signalés en entrepôt par un Administrateur habilité
CREATE TABLE public.warehouse_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  order_id uuid,
  product_id uuid REFERENCES public.products(id),
  incident_type public.warehouse_incident_type NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  description text NOT NULL CHECK (char_length(trim(description)) >= 5),
  reported_by uuid NOT NULL REFERENCES public.profiles(id),
  status public.incident_status NOT NULL DEFAULT 'open',
  resolution_note text,
  resolved_by uuid REFERENCES public.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_warehouse_incidents_status ON public.warehouse_incidents(status, created_at DESC);

CREATE TRIGGER trg_warehouse_incidents_validate_actor
  BEFORE INSERT ON public.warehouse_incidents
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_warehouse_actor();
