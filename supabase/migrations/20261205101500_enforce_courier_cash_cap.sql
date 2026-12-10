-- ============================================================================
-- Migration 0015 : Suspension des nouvelles missions après dépassement du
-- plafond d'espèces détenues (accounting_rules.max_courier_cash_holding_xaf)
--
-- Règle métier appliquée (sans règle de paiement inventée) :
--   - Le montant détenu est calculé uniquement à partir des livraisons en
--     espèces livrées et non encore réconciliées (deliveries.reconciliation_id IS NULL).
--   - Si aucune règle active ou aucun max_courier_cash_holding_xaf n'est défini
--     par la Direction, aucun seuil arbitraire n'est inventé.
--   - Le mécanisme n'empêche pas de terminer une livraison déjà en cours ni de
--     déclarer honnêtement les espèces reçues au client. En revanche, dès que le
--     montant non réconcilié dépasse max_courier_cash_holding_xaf, il suspend
--     les nouvelles missions jusqu'à réconciliation en caisse :
--       * toute nouvelle affectation (assign_order_to_courier),
--       * toute remise entrepôt au Livreur (warehouse_transition_order -> handover_to_courier),
--       * toute prise en charge Livreur (courier_update_delivery_step -> picked_up).
--   - La réconciliation (reconcile_courier_cash) reste toujours autorisée pour
--     permettre de remettre physiquement les fonds et régulariser la situation,
--     tout en journalisant le dépassement constaté dans audit_logs.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_courier_unreconciled_cash_xaf(
  p_courier_id uuid
)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(d.cash_collected_xaf), 0)::bigint
  FROM public.deliveries d
  JOIN public.orders o ON o.id = d.order_id
  WHERE d.courier_id = p_courier_id
    AND d.collection_method = 'cash'
    AND d.cash_collected_xaf > 0
    AND d.reconciliation_id IS NULL
    AND o.status = 'delivered';
$$;

REVOKE ALL ON FUNCTION public.get_courier_unreconciled_cash_xaf(uuid) FROM PUBLIC, anon, authenticated;


CREATE OR REPLACE FUNCTION public.assert_courier_within_cash_holding_cap(
  p_courier_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rule public.accounting_rules%ROWTYPE;
  v_held_cash_xaf bigint := 0;
BEGIN
  IF p_courier_id IS NULL THEN
    RETURN;
  END IF;

  SELECT *
  INTO v_rule
  FROM public.accounting_rules
  WHERE effective_from <= now()
    AND (effective_until IS NULL OR effective_until > now())
  ORDER BY effective_from DESC
  LIMIT 1;

  IF NOT FOUND OR v_rule.max_courier_cash_holding_xaf IS NULL THEN
    RETURN;
  END IF;

  v_held_cash_xaf := public.get_courier_unreconciled_cash_xaf(p_courier_id);

  IF v_held_cash_xaf > v_rule.max_courier_cash_holding_xaf THEN
    RAISE EXCEPTION 'Nouvelles missions suspendues : ce Livreur détient % FCFA d''espèces non réconciliées après dépassement du plafond autorisé (% FCFA). Une réconciliation en caisse est requise avant toute nouvelle affectation ou prise en charge.',
      v_held_cash_xaf,
      v_rule.max_courier_cash_holding_xaf;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.assert_courier_within_cash_holding_cap(uuid) FROM PUBLIC, anon, authenticated;


-- 1. Mise à jour de assign_order_to_courier : bloque si le Livreur dépasse déjà son plafond d'espèces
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

  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable.';
  END IF;

  IF v_order.status IS DISTINCT FROM 'ready_for_pickup' THEN
    RAISE EXCEPTION 'Seule une commande prête à être prise en charge (ready_for_pickup) peut être affectée à un Livreur.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.deliveries d WHERE d.order_id = p_order_id
  ) THEN
    RAISE EXCEPTION 'Cette commande est déjà affectée à un Livreur et ne peut pas être réaffectée arbitrairement.';
  END IF;

  SELECT id, role, account_status, full_name
  INTO v_courier
  FROM public.profiles
  WHERE id = p_courier_id;

  IF NOT FOUND OR v_courier.role IS DISTINCT FROM 'courier' OR v_courier.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Le destinataire sélectionné doit être un Livreur approuvé.';
  END IF;

  -- Vérification serveur du plafond d'espèces configuré par la Direction
  PERFORM public.assert_courier_within_cash_holding_cap(p_courier_id);

  INSERT INTO public.deliveries (
    order_id,
    courier_id,
    assigned_by,
    fee_status
  )
  VALUES (
    p_order_id,
    p_courier_id,
    v_actor_id,
    'awaiting_proposal'
  )
  RETURNING id INTO v_delivery_id;

  INSERT INTO public.audit_logs (
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    metadata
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


-- 2. Mise à jour de warehouse_transition_order : bloque handover_to_courier si le Livreur dépasse son plafond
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

    -- Vérification serveur du plafond d'espèces configuré par la Direction avant remise au Livreur
    PERFORM public.assert_courier_within_cash_holding_cap(v_delivery.courier_id);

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


-- 3. Mise à jour de courier_update_delivery_step : bloque picked_up si le Livreur dépasse son plafond
-- Laisse passer delivered, delivery_failed et returned_to_warehouse pour les colis déjà en main.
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
     OR v_profile.role IS DISTINCT FROM 'courier'
     OR v_profile.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Action réservée à un Livreur approuvé.';
  END IF;

  IF p_target_status NOT IN ('picked_up', 'in_transit', 'delivered', 'delivery_failed', 'returned_to_warehouse') THEN
    RAISE EXCEPTION 'Statut non autorisé pour un Livreur : %.', p_target_status;
  END IF;

  SELECT * INTO v_delivery
  FROM public.deliveries
  WHERE id = p_delivery_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission de livraison introuvable.';
  END IF;

  IF v_delivery.courier_id IS DISTINCT FROM v_courier_id THEN
    RAISE EXCEPTION 'Cette mission ne vous est pas affectée.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_delivery.order_id
  FOR UPDATE;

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

    -- Vérification serveur du plafond d'espèces configuré par la Direction avant prise en charge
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


-- 4. Mise à jour de reconcile_courier_cash : reste toujours possible en cas de dépassement
-- pour remettre les fonds et régulariser, tout en journalisant le dépassement constaté.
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
  IF NOT FOUND OR v_courier.role IS DISTINCT FROM 'courier' THEN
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
      idempotency_key,
      event_type,
      reference_type,
      reference_id,
      order_id,
      delivery_id,
      accounting_rule_id,
      description,
      created_by
    )
    VALUES (
      'cod_collected:' || v_del.delivery_id::text,
      'cod_collected',
      'deliveries',
      v_del.delivery_id,
      v_del.order_id,
      v_del.delivery_id,
      v_rule.id,
      'COD espèces encaissées sur commande ' || v_del.tracking_code,
      v_actor_id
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
      idempotency_key,
      event_type,
      reference_type,
      reference_id,
      accounting_rule_id,
      description,
      created_by
    )
    VALUES (
      'courier_cash_deposited:' || v_rec_id::text,
      'courier_cash_deposited',
      'cash_reconciliations',
      v_rec_id,
      v_rule.id,
      'Dépôt d''espèces Livreur ' || v_courier.full_name || ' (réconciliation ' || v_rec_id::text || ')',
      v_actor_id
    )
    RETURNING id INTO v_tx_id;

    INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
    VALUES
      (v_tx_id, v_acc_clearing, p_received_cash_xaf, 0),
      (v_tx_id, v_acc_courier_cash, 0, p_received_cash_xaf);
  END IF;

  INSERT INTO public.cash_reconciliations (
    id,
    courier_id,
    expected_cash_xaf,
    declared_cash_xaf,
    received_cash_xaf,
    status,
    ledger_transaction_id,
    verified_by,
    notes
  )
  VALUES (
    v_rec_id,
    p_courier_id,
    v_expected_cash_xaf,
    p_declared_cash_xaf,
    p_received_cash_xaf,
    v_rec_status,
    v_tx_id,
    v_actor_id,
    v_clean_notes
  );

  UPDATE public.deliveries
  SET reconciliation_id = v_rec_id,
      updated_at = timezone('utc', now())
  WHERE id = ANY(v_delivery_ids)
    AND reconciliation_id IS NULL;

  IF v_variance <> 0 THEN
    INSERT INTO public.disputes (
      reconciliation_id,
      dispute_type,
      disputed_amount_xaf,
      status,
      opened_by,
      resolution_note
    )
    VALUES (
      v_rec_id,
      CASE
        WHEN v_variance < 0 THEN 'cash_shortage'::public.dispute_type
        ELSE 'cash_surplus'::public.dispute_type
      END,
      ABS(v_variance),
      'open',
      v_actor_id,
      v_clean_notes
    )
    RETURNING id INTO v_dispute_id;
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
    v_actor_id,
    v_actor.role,
    'courier_cash_reconciled',
    'cash_reconciliations',
    v_rec_id::text,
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
