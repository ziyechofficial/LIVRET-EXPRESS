-- ============================================================================
-- Migration 0011 : Fonctions RPC atomiques pour l'Étape 6
--   - Création manuelle de commande commerçant (avec articles + événement)
--   - Confirmation / annulation par le commerçant (mode merchant)
--   - File de confirmation du Closer (sans commission si règle non définie)
--   - Opérations d'entrepôt par Administrateur habilité (can_manage_warehouse)
-- ============================================================================

-- 1. Création manuelle d'une commande par le commerçant authentifié
CREATE OR REPLACE FUNCTION public.create_merchant_manual_order(
  p_store_id uuid,
  p_confirmation_mode public.confirmation_mode,
  p_customer_name text,
  p_customer_phone text,
  p_zone_id uuid,
  p_delivery_landmark text,
  p_cod_amount_xaf bigint,
  p_items jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_merchant_id uuid;
  v_profile public.profiles%ROWTYPE;
  v_store public.stores%ROWTYPE;
  v_zone_active boolean;
  v_rule_id uuid;
  v_initial_status public.order_status;
  v_order_id uuid;
  v_item jsonb;
  v_product_id uuid;
  v_product_label text;
  v_qty integer;
  v_unit_price bigint;
  v_prod public.products%ROWTYPE;
BEGIN
  v_merchant_id := auth.uid();
  IF v_merchant_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_merchant_id;
  IF NOT FOUND
     OR v_profile.account_status IS DISTINCT FROM 'approved'
     OR v_profile.role NOT IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max') THEN
    RAISE EXCEPTION 'Seul un commerçant approuvé peut créer une commande.';
  END IF;

  IF NOT public.has_active_merchant_subscription(v_merchant_id) THEN
    RAISE EXCEPTION 'Un abonnement actif est requis pour créer une nouvelle commande.';
  END IF;

  SELECT * INTO v_store
  FROM public.stores
  WHERE id = p_store_id AND merchant_id = v_merchant_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Boutique introuvable, inactive ou n''appartenant pas à ce commerçant.';
  END IF;

  SELECT is_active INTO v_zone_active FROM public.geo_zones WHERE id = p_zone_id;
  IF COALESCE(v_zone_active, false) = false THEN
    RAISE EXCEPTION 'Zone géographique invalide ou inactive.';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) < 1 THEN
    RAISE EXCEPTION 'Une commande doit contenir au moins un article.';
  END IF;

  -- Attache la règle comptable en vigueur si elle a été configurée par la Direction (sinon NULL)
  SELECT id INTO v_rule_id
  FROM public.accounting_rules
  WHERE effective_from <= now()
    AND (effective_until IS NULL OR effective_until > now())
  ORDER BY effective_from DESC
  LIMIT 1;

  v_initial_status := CASE
    WHEN p_confirmation_mode = 'closer' THEN 'pending_confirmation'::public.order_status
    ELSE 'new'::public.order_status
  END;

  INSERT INTO public.orders (
    tracking_code,
    store_id,
    merchant_id,
    source,
    confirmation_mode,
    accounting_rule_id,
    customer_name,
    customer_phone,
    zone_id,
    delivery_landmark,
    cod_amount_xaf,
    status
  )
  VALUES (
    public.generate_public_tracking_code(),
    v_store.id,
    v_merchant_id,
    'manual',
    p_confirmation_mode,
    v_rule_id,
    trim(p_customer_name),
    trim(p_customer_phone),
    p_zone_id,
    trim(p_delivery_landmark),
    p_cod_amount_xaf,
    v_initial_status
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := NULLIF(trim(COALESCE(v_item->>'product_id', '')), '')::uuid;
    v_qty := (v_item->>'quantity')::integer;

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'La quantité de chaque article doit être supérieure à zéro.';
    END IF;

    IF v_product_id IS NOT NULL THEN
      SELECT * INTO v_prod
      FROM public.products
      WHERE id = v_product_id
        AND merchant_id = v_merchant_id
        AND store_id = v_store.id
        AND is_active = true;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Produit invalide ou n''appartenant pas à cette boutique.';
      END IF;

      v_product_label := v_prod.name;
      v_unit_price := v_prod.unit_price_xaf;
    ELSE
      v_product_label := trim(COALESCE(v_item->>'product_label', ''));
      v_unit_price := COALESCE((v_item->>'unit_price_xaf')::bigint, -1);

      IF char_length(v_product_label) < 1 OR v_unit_price < 0 THEN
        RAISE EXCEPTION 'Libellé et prix unitaire valide requis pour chaque article.';
      END IF;
    END IF;

    INSERT INTO public.order_items (
      order_id,
      product_id,
      product_label,
      quantity,
      unit_price_xaf
    )
    VALUES (
      v_order_id,
      v_product_id,
      v_product_label,
      v_qty,
      v_unit_price
    );
  END LOOP;

  INSERT INTO public.delivery_events (order_id, status, note, actor_id)
  VALUES (
    v_order_id,
    v_initial_status,
    CASE
      WHEN p_confirmation_mode = 'closer' THEN 'Commande créée — en attente de confirmation Closer.'
      ELSE 'Commande créée — confirmation directe commerçant.'
    END,
    v_merchant_id
  );

  RETURN v_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_merchant_manual_order(
  uuid, public.confirmation_mode, text, text, uuid, text, bigint, jsonb
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.create_merchant_manual_order(
  uuid, public.confirmation_mode, text, text, uuid, text, bigint, jsonb
) TO authenticated;


-- 2. Confirmation directe ou annulation par le commerçant (sans commission Closer)
CREATE OR REPLACE FUNCTION public.merchant_decide_order(
  p_order_id uuid,
  p_action text,
  p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_merchant_id uuid;
  v_order public.orders%ROWTYPE;
  v_new_status public.order_status;
BEGIN
  v_merchant_id := auth.uid();
  IF v_merchant_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF p_action NOT IN ('confirm', 'cancel') THEN
    RAISE EXCEPTION 'Action invalide : %.', p_action;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.merchant_id IS DISTINCT FROM v_merchant_id THEN
    RAISE EXCEPTION 'Commande introuvable ou accès refusé.';
  END IF;

  IF v_order.status NOT IN ('new', 'pending_confirmation') THEN
    RAISE EXCEPTION 'Cette commande ne peut plus être modifiée depuis le statut %.', v_order.status;
  END IF;

  IF p_action = 'confirm' THEN
    IF v_order.confirmation_mode IS DISTINCT FROM 'merchant' THEN
      RAISE EXCEPTION 'Cette commande est configurée pour une confirmation par Closer.';
    END IF;
    v_new_status := 'confirmed';
  ELSE
    v_new_status := 'canceled';
  END IF;

  UPDATE public.orders
  SET status = v_new_status,
      confirmed_by = CASE WHEN v_new_status = 'confirmed' THEN v_merchant_id ELSE confirmed_by END,
      confirmed_at = CASE WHEN v_new_status = 'confirmed' THEN now() ELSE confirmed_at END
  WHERE id = v_order.id;

  INSERT INTO public.delivery_events (order_id, status, note, actor_id)
  VALUES (
    v_order.id,
    v_new_status,
    COALESCE(
      NULLIF(trim(COALESCE(p_note, '')), ''),
      CASE
        WHEN v_new_status = 'confirmed' THEN 'Confirmée directement par le commerçant (aucune commission Closer).'
        ELSE 'Annulée par le commerçant avant expédition.'
      END
    ),
    v_merchant_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.merchant_decide_order(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merchant_decide_order(uuid, text, text) TO authenticated;


-- 3. Traitement par le Closer attribué (sans modifier les montants ou champs sensibles)
-- Ne crédite aucune commission si aucune règle comptable active n'est configurée.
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
     OR v_profile.role IS DISTINCT FROM 'closer'
     OR v_profile.account_status IS DISTINCT FROM 'approved' THEN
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

  -- Crédit comptable uniquement si la commande est confirmée ET qu'une règle configurée existe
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
      -- S'assure que les comptes nominatifs existent dans le grand livre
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

REVOKE ALL ON FUNCTION public.closer_process_order(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.closer_process_order(uuid, text, text) TO authenticated;


-- 4. Réception de stock en entrepôt par Administrateur habilité (can_manage_warehouse)
CREATE OR REPLACE FUNCTION public.warehouse_record_stock_receipt(
  p_product_id uuid,
  p_warehouse_id uuid,
  p_quantity integer,
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_item_id uuid;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL OR NOT (public.is_direction() OR public.has_admin_permission('can_manage_warehouse')) THEN
    RAISE EXCEPTION 'Accès réservé à la Direction ou à un Administrateur habilité entrepôt.';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'La quantité reçue doit être strictement positive.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id AND is_active = true) THEN
    RAISE EXCEPTION 'Produit introuvable ou inactif.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.warehouses WHERE id = p_warehouse_id AND is_active = true) THEN
    RAISE EXCEPTION 'Entrepôt introuvable ou inactif.';
  END IF;

  INSERT INTO public.inventory_items (product_id, warehouse_id, quantity_available)
  VALUES (p_product_id, p_warehouse_id, p_quantity)
  ON CONFLICT (product_id, warehouse_id) DO UPDATE
    SET quantity_available = public.inventory_items.quantity_available + EXCLUDED.quantity_available
  RETURNING id INTO v_item_id;

  INSERT INTO public.inventory_movements (
    inventory_item_id,
    warehouse_id,
    movement_type,
    quantity_delta,
    notes,
    performed_by
  )
  VALUES (
    v_item_id,
    p_warehouse_id,
    'inbound_receipt',
    p_quantity,
    COALESCE(NULLIF(trim(COALESCE(p_notes, '')), ''), 'Réception de stock en entrepôt'),
    v_actor_id
  );

  RETURN v_item_id;
END;
$$;

REVOKE ALL ON FUNCTION public.warehouse_record_stock_receipt(uuid, uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.warehouse_record_stock_receipt(uuid, uuid, integer, text) TO authenticated;


-- 5. Transitions d'entrepôt sur une commande (préparation, emballage, remise, retour)
CREATE OR REPLACE FUNCTION public.warehouse_transition_order(
  p_order_id uuid,
  p_action text,
  p_warehouse_id uuid DEFAULT NULL,
  p_packaging_type_id uuid DEFAULT NULL,
  p_restock_on_return boolean DEFAULT false,
  p_note text DEFAULT NULL
)
RETURNS public.order_status
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_order public.orders%ROWTYPE;
  v_delivery public.deliveries%ROWTYPE;
  v_target_warehouse_id uuid;
  v_new_status public.order_status;
  v_item RECORD;
  v_inv public.inventory_items%ROWTYPE;
  v_pkg public.packaging_types%ROWTYPE;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL OR NOT (public.is_direction() OR public.has_admin_permission('can_manage_warehouse')) THEN
    RAISE EXCEPTION 'Accès réservé à la Direction ou à un Administrateur habilité entrepôt.';
  END IF;

  IF p_action NOT IN ('start_preparing', 'mark_ready', 'handover_to_courier', 'receive_return', 'return_to_merchant') THEN
    RAISE EXCEPTION 'Opération d''entrepôt inconnue : %.', p_action;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable.';
  END IF;

  v_target_warehouse_id := COALESCE(p_warehouse_id, v_order.warehouse_id);

  IF p_action = 'start_preparing' THEN
    IF v_order.status IS DISTINCT FROM 'confirmed' THEN
      RAISE EXCEPTION 'Seule une commande confirmée peut passer en préparation (statut actuel : %).', v_order.status;
    END IF;
    IF v_target_warehouse_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.warehouses WHERE id = v_target_warehouse_id AND is_active = true
    ) THEN
      RAISE EXCEPTION 'Un entrepôt actif doit être sélectionné pour préparer cette commande.';
    END IF;

    -- Réserve les quantités disponibles pour les articles liés à un produit en stock
    FOR v_item IN
      SELECT product_id, SUM(quantity)::integer AS qty
      FROM public.order_items
      WHERE order_id = v_order.id AND product_id IS NOT NULL
      GROUP BY product_id
    LOOP
      SELECT * INTO v_inv
      FROM public.inventory_items
      WHERE product_id = v_item.product_id AND warehouse_id = v_target_warehouse_id
      FOR UPDATE;

      IF NOT FOUND OR v_inv.quantity_available < v_item.qty THEN
        RAISE EXCEPTION 'Stock insuffisant en entrepôt pour préparer cet article (disponible : %, requis : %).',
          COALESCE(v_inv.quantity_available, 0), v_item.qty;
      END IF;

      UPDATE public.inventory_items
      SET quantity_available = quantity_available - v_item.qty,
          quantity_reserved = quantity_reserved + v_item.qty
      WHERE id = v_inv.id;

      INSERT INTO public.inventory_movements (
        inventory_item_id, warehouse_id, movement_type, quantity_delta, reference_order_id, notes, performed_by
      )
      VALUES (
        v_inv.id, v_target_warehouse_id, 'reservation', -v_item.qty, v_order.id,
        'Réservation pour préparation commande ' || v_order.tracking_code, v_actor_id
      );
    END LOOP;

    v_new_status := 'preparing';
    UPDATE public.orders
    SET status = v_new_status,
        warehouse_id = v_target_warehouse_id
    WHERE id = v_order.id;

  ELSIF p_action = 'mark_ready' THEN
    IF v_order.status NOT IN ('confirmed', 'preparing') THEN
      RAISE EXCEPTION 'Impossible de marquer prêt depuis le statut %.', v_order.status;
    END IF;
    IF v_target_warehouse_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.warehouses WHERE id = v_target_warehouse_id AND is_active = true
    ) THEN
      RAISE EXCEPTION 'Un entrepôt actif est requis.';
    END IF;

    -- Si la commande passe directement de confirmed à ready_for_pickup, vérifie et prélève le stock
    IF v_order.status = 'confirmed' THEN
      FOR v_item IN
        SELECT product_id, SUM(quantity)::integer AS qty
        FROM public.order_items
        WHERE order_id = v_order.id AND product_id IS NOT NULL
        GROUP BY product_id
      LOOP
        SELECT * INTO v_inv
        FROM public.inventory_items
        WHERE product_id = v_item.product_id AND warehouse_id = v_target_warehouse_id
        FOR UPDATE;

        IF NOT FOUND OR v_inv.quantity_available < v_item.qty THEN
          RAISE EXCEPTION 'Stock insuffisant en entrepôt (disponible : %, requis : %).',
            COALESCE(v_inv.quantity_available, 0), v_item.qty;
        END IF;

        UPDATE public.inventory_items
        SET quantity_available = quantity_available - v_item.qty,
            quantity_reserved = quantity_reserved + v_item.qty
        WHERE id = v_inv.id;

        INSERT INTO public.inventory_movements (
          inventory_item_id, warehouse_id, movement_type, quantity_delta, reference_order_id, notes, performed_by
        )
        VALUES (
          v_inv.id, v_target_warehouse_id, 'preparation_pack', -v_item.qty, v_order.id,
          'Préparation et emballage commande ' || v_order.tracking_code, v_actor_id
        );
      END LOOP;
    END IF;

    IF p_packaging_type_id IS NOT NULL THEN
      SELECT * INTO v_pkg
      FROM public.packaging_types
      WHERE id = p_packaging_type_id AND warehouse_id = v_target_warehouse_id AND is_active = true
      FOR UPDATE;

      IF NOT FOUND OR v_pkg.stock_quantity < 1 THEN
        RAISE EXCEPTION 'Stock d''emballage insuffisant ou type d''emballage invalide.';
      END IF;

      UPDATE public.packaging_types
      SET stock_quantity = stock_quantity - 1
      WHERE id = v_pkg.id;
    END IF;

    v_new_status := 'ready_for_pickup';
    UPDATE public.orders
    SET status = v_new_status,
        warehouse_id = v_target_warehouse_id,
        packaging_type_id = COALESCE(p_packaging_type_id, packaging_type_id),
        prepared_by = v_actor_id,
        prepared_at = now()
    WHERE id = v_order.id;

  ELSIF p_action = 'handover_to_courier' THEN
    IF v_order.status IS DISTINCT FROM 'ready_for_pickup' THEN
      RAISE EXCEPTION 'La commande doit être prête (ready_for_pickup) avant remise au livreur.';
    END IF;

    SELECT * INTO v_delivery FROM public.deliveries WHERE order_id = v_order.id FOR UPDATE;
    IF NOT FOUND OR v_delivery.fee_status IS DISTINCT FROM 'approved' OR v_delivery.approved_fee_xaf IS NULL THEN
      RAISE EXCEPTION 'Remise impossible : aucun livreur affecté avec tarif approuvé.';
    END IF;

    -- Libère les réservations en sortie physique définitive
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
            'Remise au livreur pour ' || v_order.tracking_code, v_actor_id
          );
        END IF;
      END LOOP;
    END IF;

    v_new_status := 'picked_up';
    UPDATE public.deliveries
    SET handover_by = v_actor_id,
        pickup_at = now()
    WHERE id = v_delivery.id;

    UPDATE public.orders
    SET status = v_new_status
    WHERE id = v_order.id;

  ELSIF p_action = 'receive_return' THEN
    IF v_order.status NOT IN ('delivery_failed', 'in_transit', 'picked_up') THEN
      RAISE EXCEPTION 'Réception de retour impossible depuis le statut %.', v_order.status;
    END IF;

    v_new_status := 'returned_to_warehouse';
    UPDATE public.orders
    SET status = v_new_status
    WHERE id = v_order.id;

    IF p_restock_on_return AND v_target_warehouse_id IS NOT NULL THEN
      FOR v_item IN
        SELECT product_id, SUM(quantity)::integer AS qty
        FROM public.order_items
        WHERE order_id = v_order.id AND product_id IS NOT NULL
        GROUP BY product_id
      LOOP
        INSERT INTO public.inventory_items (product_id, warehouse_id, quantity_available)
        VALUES (v_item.product_id, v_target_warehouse_id, v_item.qty)
        ON CONFLICT (product_id, warehouse_id) DO UPDATE
          SET quantity_available = public.inventory_items.quantity_available + EXCLUDED.quantity_available
        RETURNING id INTO v_inv.id;

        INSERT INTO public.inventory_movements (
          inventory_item_id, warehouse_id, movement_type, quantity_delta, reference_order_id, notes, performed_by
        )
        VALUES (
          v_inv.id, v_target_warehouse_id, 'return_restock', v_item.qty, v_order.id,
          'Remise en stock suite au retour ' || v_order.tracking_code, v_actor_id
        );
      END LOOP;
    END IF;

  ELSIF p_action = 'return_to_merchant' THEN
    IF v_order.status IS DISTINCT FROM 'returned_to_warehouse' THEN
      RAISE EXCEPTION 'Le colis doit d''abord être réceptionné en entrepôt (returned_to_warehouse).';
    END IF;

    v_new_status := 'returned_to_merchant';
    UPDATE public.orders
    SET status = v_new_status
    WHERE id = v_order.id;
  END IF;

  INSERT INTO public.delivery_events (order_id, status, note, actor_id)
  VALUES (
    v_order.id,
    v_new_status,
    COALESCE(
      NULLIF(trim(COALESCE(p_note, '')), ''),
      'Action entrepôt (' || p_action || ')'
    ),
    v_actor_id
  );

  RETURN v_new_status;
END;
$$;

REVOKE ALL ON FUNCTION public.warehouse_transition_order(uuid, text, uuid, uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.warehouse_transition_order(uuid, text, uuid, uuid, boolean, text) TO authenticated;


-- 6. Signalement d'incident ou de produit endommagé avec déduction atomique du stock
CREATE OR REPLACE FUNCTION public.warehouse_report_incident(
  p_warehouse_id uuid,
  p_incident_type public.warehouse_incident_type,
  p_quantity integer,
  p_description text,
  p_order_id uuid DEFAULT NULL,
  p_product_id uuid DEFAULT NULL,
  p_deduct_damaged_stock boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_incident_id uuid;
  v_inv public.inventory_items%ROWTYPE;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL OR NOT (public.is_direction() OR public.has_admin_permission('can_manage_warehouse')) THEN
    RAISE EXCEPTION 'Accès réservé à la Direction ou à un Administrateur habilité entrepôt.';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'La quantité signalée doit être supérieure à zéro.';
  END IF;

  IF p_deduct_damaged_stock THEN
    IF p_product_id IS NULL THEN
      RAISE EXCEPTION 'Un produit doit être sélectionné pour sortir un stock endommagé.';
    END IF;

    SELECT * INTO v_inv
    FROM public.inventory_items
    WHERE product_id = p_product_id AND warehouse_id = p_warehouse_id
    FOR UPDATE;

    IF NOT FOUND OR v_inv.quantity_available < p_quantity THEN
      RAISE EXCEPTION 'Stock disponible insuffisant pour déclarer % unité(s) endommagée(s).', p_quantity;
    END IF;

    UPDATE public.inventory_items
    SET quantity_available = quantity_available - p_quantity,
        quantity_damaged = quantity_damaged + p_quantity
    WHERE id = v_inv.id;

    INSERT INTO public.inventory_movements (
      inventory_item_id, warehouse_id, movement_type, quantity_delta, reference_order_id, notes, performed_by
    )
    VALUES (
      v_inv.id, p_warehouse_id, 'damaged_writeoff', -p_quantity, p_order_id,
      'Sortie stock endommagé : ' || trim(p_description), v_actor_id
    );
  END IF;

  INSERT INTO public.warehouse_incidents (
    warehouse_id,
    order_id,
    product_id,
    incident_type,
    quantity,
    description,
    reported_by
  )
  VALUES (
    p_warehouse_id,
    p_order_id,
    p_product_id,
    p_incident_type,
    p_quantity,
    trim(p_description),
    v_actor_id
  )
  RETURNING id INTO v_incident_id;

  RETURN v_incident_id;
END;
$$;

REVOKE ALL ON FUNCTION public.warehouse_report_incident(
  uuid, public.warehouse_incident_type, integer, text, uuid, uuid, boolean
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.warehouse_report_incident(
  uuid, public.warehouse_incident_type, integer, text, uuid, uuid, boolean
) TO authenticated;
