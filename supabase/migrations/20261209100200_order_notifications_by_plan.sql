-- ============================================================================
-- Migration locale : Génération automatique des notifications Commerçant selon
-- le niveau prévu par son forfait (`final_only` en Standard vs `all_movements`
-- en PRO et PRO MAX).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_merchant_on_order_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_notif_level text;
  v_should_notify boolean := false;
  v_title text;
  v_body text;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' AND NEW.status NOT IN ('confirmed', 'delivered') THEN
    RETURN NEW;
  END IF;

  SELECT sp.notifications_level
  INTO v_notif_level
  FROM public.subscriptions s
  JOIN public.subscription_plans sp ON sp.code = s.plan_code
  WHERE s.merchant_id = NEW.merchant_id
    AND s.status IN ('active', 'grace_period', 'past_due_locked')
  ORDER BY s.created_at DESC
  LIMIT 1;

  IF v_notif_level IS NULL THEN
    v_notif_level := CASE
      WHEN EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = NEW.merchant_id
          AND p.role IN ('merchant_pro', 'merchant_pro_max')
      ) THEN 'all_movements'
      ELSE 'final_only'
    END;
  END IF;

  IF v_notif_level = 'final_only' THEN
    v_should_notify := NEW.status IN ('confirmed', 'delivered');
  ELSE
    v_should_notify := NEW.status IN (
      'confirmed',
      'preparing',
      'ready_for_pickup',
      'picked_up',
      'in_transit',
      'delivered',
      'delivery_failed',
      'returned_to_warehouse',
      'returned_to_merchant',
      'canceled'
    );
  END IF;

  IF NOT v_should_notify THEN
    RETURN NEW;
  END IF;

  v_title := CASE NEW.status
    WHEN 'confirmed' THEN 'Commande confirmée'
    WHEN 'preparing' THEN 'Commande en préparation'
    WHEN 'ready_for_pickup' THEN 'Commande prête en entrepôt'
    WHEN 'picked_up' THEN 'Commande remise au livreur'
    WHEN 'in_transit' THEN 'Commande en livraison'
    WHEN 'delivered' THEN 'Commande livrée'
    WHEN 'delivery_failed' THEN 'Échec de livraison'
    WHEN 'returned_to_warehouse' THEN 'Commande retournée à l''entrepôt'
    WHEN 'returned_to_merchant' THEN 'Commande retournée au commerçant'
    WHEN 'canceled' THEN 'Commande annulée'
    ELSE 'Mise à jour de commande'
  END;

  v_body := format(
    'Commande %s (%s) — nouveau statut : %s.',
    NEW.tracking_code,
    COALESCE(NULLIF(trim(NEW.customer_name), ''), 'Client'),
    v_title
  );

  INSERT INTO public.notifications (
    user_id,
    order_id,
    event_type,
    title,
    body,
    is_read
  )
  VALUES (
    NEW.merchant_id,
    NEW.id,
    'order_status_' || NEW.status::text,
    v_title,
    v_body,
    false
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_notify_merchant_status ON public.orders;

CREATE TRIGGER trg_orders_notify_merchant_status
  AFTER INSERT OR UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_merchant_on_order_status();
