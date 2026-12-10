-- ============================================================================
-- Migration 0017 : Gestion sécurisée des boutiques, catalogue produits et
-- séparation stricte entre stock boutique commerçant et stock entrepôt
-- LIVRET EXPRESS (inventory_items).
-- ============================================================================

-- 1. Table dédiée au stock déclaratif en boutique (séparée de inventory_items)
-- inventory_items / inventory_movements restent exclusivement réservés aux
-- entrepôts de la plateforme gérés par la Direction et les Admin can_manage_warehouse.
CREATE TABLE IF NOT EXISTS public.merchant_store_stocks (
  product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  merchant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_merchant_store_stocks_merchant_store
  ON public.merchant_store_stocks(merchant_id, store_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_merchant_store_stocks_updated_at'
  ) THEN
    CREATE TRIGGER trg_merchant_store_stocks_updated_at
      BEFORE UPDATE ON public.merchant_store_stocks
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END;
$$;

ALTER TABLE public.merchant_store_stocks ENABLE ROW LEVEL SECURITY;

-- Lecture seule pour le commerçant propriétaire ou la Direction ;
-- aucune écriture directe autorisée depuis les clients PUBLIC, anon ou authenticated.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.merchant_store_stocks FROM PUBLIC, anon, authenticated;
REVOKE SELECT ON public.merchant_store_stocks FROM PUBLIC, anon;
GRANT SELECT ON public.merchant_store_stocks TO authenticated;

DROP POLICY IF EXISTS merchant_store_stocks_write_policy ON public.merchant_store_stocks;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'merchant_store_stocks' AND policyname = 'merchant_store_stocks_select_policy'
  ) THEN
    CREATE POLICY merchant_store_stocks_select_policy ON public.merchant_store_stocks
      FOR SELECT
      USING (
        merchant_id = auth.uid()
        OR public.is_direction()
      );
  END IF;
END;
$$;

-- Verrou structurel complémentaire sur merchant_store_stocks (même en contexte privilégié) :
-- vérifie la cohérence produit <-> boutique <-> propriétaire et le forfait allows_inventory = true.
CREATE OR REPLACE FUNCTION public.validate_merchant_store_stock_integrity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_product public.products%ROWTYPE;
  v_store public.stores%ROWTYPE;
  v_sub_status public.subscription_status;
  v_allows_inventory boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.merchant_id IS DISTINCT FROM OLD.merchant_id THEN
    RAISE EXCEPTION 'Le propriétaire d''un stock boutique ne peut pas être modifié.';
  END IF;

  SELECT * INTO v_product FROM public.products WHERE id = NEW.product_id;
  IF NOT FOUND OR v_product.merchant_id IS DISTINCT FROM NEW.merchant_id THEN
    RAISE EXCEPTION 'Le produit ciblé n''appartient pas à ce commerçant.';
  END IF;

  IF v_product.store_id IS DISTINCT FROM NEW.store_id THEN
    RAISE EXCEPTION 'La boutique du stock ne correspond pas à la boutique du produit.';
  END IF;

  SELECT * INTO v_store FROM public.stores WHERE id = NEW.store_id;
  IF NOT FOUND OR v_store.merchant_id IS DISTINCT FROM NEW.merchant_id THEN
    RAISE EXCEPTION 'La boutique ciblée n''appartient pas à ce commerçant.';
  END IF;

  SELECT s.status, sp.allows_inventory
  INTO v_sub_status, v_allows_inventory
  FROM public.subscriptions s
  JOIN public.subscription_plans sp ON sp.code = s.plan_code
  WHERE s.merchant_id = NEW.merchant_id
    AND s.status IN ('active', 'grace_period')
  ORDER BY s.created_at DESC
  LIMIT 1;

  IF v_sub_status IS DISTINCT FROM 'active' OR COALESCE(v_allows_inventory, false) = false THEN
    RAISE EXCEPTION 'Un abonnement PRO ou PRO MAX actif est requis pour enregistrer un stock boutique.';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_merchant_store_stocks_validate_integrity'
  ) THEN
    CREATE TRIGGER trg_merchant_store_stocks_validate_integrity
      BEFORE INSERT OR UPDATE ON public.merchant_store_stocks
      FOR EACH ROW
      EXECUTE FUNCTION public.validate_merchant_store_stock_integrity();
  END IF;
END;
$$;


-- 2. Verrou base de données sur products :
--    - empêche tout transfert de merchant_id
--    - impose le forfait autorisant le catalogue/stock (allows_inventory = true)
--    - vérifie la cohérence boutique <-> commerçant
CREATE OR REPLACE FUNCTION public.enforce_product_entitlement_and_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_store public.stores%ROWTYPE;
  v_allows_inventory boolean := false;
  v_sub_status public.subscription_status;
BEGIN
  IF auth.uid() IS NULL AND current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.merchant_id IS DISTINCT FROM OLD.merchant_id THEN
    RAISE EXCEPTION 'Le propriétaire d''un produit ne peut pas être modifié.';
  END IF;

  IF public.is_direction() THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_store FROM public.stores WHERE id = NEW.store_id;
  IF NOT FOUND OR v_store.merchant_id IS DISTINCT FROM NEW.merchant_id THEN
    RAISE EXCEPTION 'La boutique associée n''appartient pas à ce commerçant.';
  END IF;

  IF (TG_OP = 'INSERT' OR NEW.is_active = true) AND v_store.is_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'La boutique sélectionnée doit être active pour gérer ce produit.';
  END IF;

  SELECT s.status, sp.allows_inventory
  INTO v_sub_status, v_allows_inventory
  FROM public.subscriptions s
  JOIN public.subscription_plans sp ON sp.code = s.plan_code
  WHERE s.merchant_id = NEW.merchant_id
    AND s.status IN ('active', 'grace_period')
  ORDER BY s.created_at DESC
  LIMIT 1;

  IF v_sub_status IS DISTINCT FROM 'active' OR COALESCE(v_allows_inventory, false) = false THEN
    RAISE EXCEPTION 'Un abonnement PRO ou PRO MAX actif est requis pour gérer le catalogue produits.';
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_products_enforce_entitlement'
  ) THEN
    CREATE TRIGGER trg_products_enforce_entitlement
      BEFORE INSERT OR UPDATE ON public.products
      FOR EACH ROW
      EXECUTE FUNCTION public.enforce_product_entitlement_and_owner();
  END IF;
END;
$$;


-- 3. RPC transactionnelles pour les boutiques du commerçant
CREATE OR REPLACE FUNCTION public.merchant_create_store(
  p_name text,
  p_category text,
  p_city text,
  p_district text,
  p_landmark text,
  p_phone text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_merchant_id uuid;
  v_store_id uuid;
BEGIN
  v_merchant_id := auth.uid();
  IF v_merchant_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF NOT public.is_approved_merchant() OR NOT public.has_active_merchant_subscription(v_merchant_id) THEN
    RAISE EXCEPTION 'Un compte commerçant approuvé avec abonnement actif est requis pour ajouter une boutique.';
  END IF;

  INSERT INTO public.stores (
    merchant_id,
    name,
    category,
    city,
    district,
    landmark,
    phone,
    is_active
  )
  VALUES (
    v_merchant_id,
    trim(p_name),
    NULLIF(trim(COALESCE(p_category, '')), ''),
    trim(p_city),
    trim(p_district),
    trim(p_landmark),
    trim(p_phone),
    true
  )
  RETURNING id INTO v_store_id;

  RETURN v_store_id;
END;
$$;

REVOKE ALL ON FUNCTION public.merchant_create_store(text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merchant_create_store(text, text, text, text, text, text) TO authenticated;


CREATE OR REPLACE FUNCTION public.merchant_update_store(
  p_store_id uuid,
  p_name text,
  p_category text,
  p_city text,
  p_district text,
  p_landmark text,
  p_phone text,
  p_is_active boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_merchant_id uuid;
  v_store public.stores%ROWTYPE;
BEGIN
  v_merchant_id := auth.uid();
  IF v_merchant_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF NOT public.is_approved_merchant() OR NOT public.has_active_merchant_subscription(v_merchant_id) THEN
    RAISE EXCEPTION 'Un abonnement actif est requis pour modifier une boutique.';
  END IF;

  SELECT * INTO v_store
  FROM public.stores
  WHERE id = p_store_id
  FOR UPDATE;

  IF NOT FOUND OR v_store.merchant_id IS DISTINCT FROM v_merchant_id THEN
    RAISE EXCEPTION 'Boutique introuvable ou n''appartenant pas à ce compte commerçant.';
  END IF;

  IF p_is_active = false AND v_store.is_active = true THEN
    IF EXISTS (
      SELECT 1
      FROM public.orders o
      WHERE o.store_id = v_store.id
        AND o.status NOT IN ('delivered', 'returned_to_merchant', 'canceled', 'refunded')
    ) THEN
      RAISE EXCEPTION 'Impossible de désactiver cette boutique tant que des commandes en cours lui sont rattachées.';
    END IF;
  END IF;

  UPDATE public.stores
  SET
    name = trim(p_name),
    category = NULLIF(trim(COALESCE(p_category, '')), ''),
    city = trim(p_city),
    district = trim(p_district),
    landmark = trim(p_landmark),
    phone = trim(p_phone),
    is_active = p_is_active,
    updated_at = timezone('utc', now())
  WHERE id = v_store.id;

  RETURN jsonb_build_object('store_id', v_store.id, 'is_active', p_is_active);
END;
$$;

REVOKE ALL ON FUNCTION public.merchant_update_store(
  uuid, text, text, text, text, text, text, boolean
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.merchant_update_store(
  uuid, text, text, text, text, text, text, boolean
) TO authenticated;


-- 4. RPC transactionnelles pour le catalogue produits & stock déclaratif boutique
CREATE OR REPLACE FUNCTION public.merchant_upsert_product(
  p_store_id uuid,
  p_name text,
  p_sku text,
  p_unit_price_xaf bigint,
  p_store_stock_quantity integer,
  p_is_active boolean DEFAULT true,
  p_product_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_merchant_id uuid;
  v_store public.stores%ROWTYPE;
  v_allows_inventory boolean := false;
  v_existing public.products%ROWTYPE;
  v_product_id uuid;
BEGIN
  v_merchant_id := auth.uid();
  IF v_merchant_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF NOT public.is_approved_merchant() OR NOT public.has_active_merchant_subscription(v_merchant_id) THEN
    RAISE EXCEPTION 'Un compte commerçant approuvé avec abonnement actif est requis.';
  END IF;

  SELECT sp.allows_inventory
  INTO v_allows_inventory
  FROM public.subscriptions s
  JOIN public.subscription_plans sp ON sp.code = s.plan_code
  WHERE s.merchant_id = v_merchant_id
    AND s.status = 'active'
  ORDER BY s.created_at DESC
  LIMIT 1;

  IF COALESCE(v_allows_inventory, false) = false THEN
    RAISE EXCEPTION 'Le catalogue produits est réservé aux forfaits PRO et PRO MAX.';
  END IF;

  IF p_unit_price_xaf IS NULL OR p_unit_price_xaf < 0 THEN
    RAISE EXCEPTION 'Le prix unitaire du produit doit être positif ou nul.';
  END IF;

  IF p_store_stock_quantity IS NULL OR p_store_stock_quantity < 0 THEN
    RAISE EXCEPTION 'Le stock boutique déclaré doit être positif ou nul.';
  END IF;

  SELECT * INTO v_store
  FROM public.stores
  WHERE id = p_store_id AND merchant_id = v_merchant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Boutique introuvable ou n''appartenant pas à ce commerçant.';
  END IF;

  IF p_product_id IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.products
    WHERE id = p_product_id
    FOR UPDATE;

    IF NOT FOUND OR v_existing.merchant_id IS DISTINCT FROM v_merchant_id THEN
      RAISE EXCEPTION 'Produit introuvable ou n''appartenant pas à ce commerçant.';
    END IF;

    UPDATE public.products
    SET
      store_id = p_store_id,
      sku = NULLIF(trim(COALESCE(p_sku, '')), ''),
      name = trim(p_name),
      unit_price_xaf = p_unit_price_xaf,
      is_active = COALESCE(p_is_active, true),
      updated_at = timezone('utc', now())
    WHERE id = p_product_id
    RETURNING id INTO v_product_id;
  ELSE
    INSERT INTO public.products (
      store_id,
      merchant_id,
      sku,
      name,
      unit_price_xaf,
      is_active
    )
    VALUES (
      p_store_id,
      v_merchant_id,
      NULLIF(trim(COALESCE(p_sku, '')), ''),
      trim(p_name),
      p_unit_price_xaf,
      COALESCE(p_is_active, true)
    )
    RETURNING id INTO v_product_id;
  END IF;

  -- Met à jour uniquement le stock déclaratif boutique du commerçant
  -- (ne touche JAMAIS inventory_items ni inventory_movements d'entrepôt LIVRET EXPRESS)
  INSERT INTO public.merchant_store_stocks (
    product_id,
    store_id,
    merchant_id,
    quantity
  )
  VALUES (
    v_product_id,
    p_store_id,
    v_merchant_id,
    p_store_stock_quantity
  )
  ON CONFLICT (product_id) DO UPDATE SET
    store_id = EXCLUDED.store_id,
    quantity = EXCLUDED.quantity,
    updated_at = timezone('utc', now());

  RETURN v_product_id;
END;
$$;

REVOKE ALL ON FUNCTION public.merchant_upsert_product(
  uuid, text, text, bigint, integer, boolean, uuid
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.merchant_upsert_product(
  uuid, text, text, bigint, integer, boolean, uuid
) TO authenticated;
