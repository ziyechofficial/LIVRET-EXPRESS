-- ============================================================================
-- Migration locale : Enregistrement du barème officiel de confirmation
-- (1 000 FCFA total : 500 FCFA Closer + 500 FCFA Entrepôt + 0 FCFA plateforme)
-- avec traçabilité et date d'entrée en vigueur, sans inventer d'autres tarifs.
-- ============================================================================

DO $$
DECLARE
  v_direction_id uuid;
  v_has_rule boolean := false;
  v_rule_id uuid;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.accounting_rules) INTO v_has_rule;

  IF NOT v_has_rule THEN
    SELECT id
    INTO v_direction_id
    FROM public.profiles
    WHERE role = 'direction' AND account_status = 'approved'
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_direction_id IS NOT NULL THEN
      INSERT INTO public.accounting_rules (
        rule_name,
        confirmation_fee_total_xaf,
        closer_share_xaf,
        warehouse_share_xaf,
        platform_confirmation_share_xaf,
        failed_delivery_courier_pct,
        max_courier_cash_holding_xaf,
        effective_from,
        effective_until,
        created_by
      )
      VALUES (
        'Barème officiel confirmation (1 000 FCFA : 500 Closer / 500 Entrepôt)',
        1000,
        500,
        500,
        0,
        NULL,
        NULL,
        now(),
        NULL,
        v_direction_id
      )
      RETURNING id INTO v_rule_id;

      INSERT INTO public.audit_logs (
        actor_id,
        actor_role,
        action,
        entity_type,
        entity_id,
        metadata
      )
      VALUES (
        v_direction_id,
        'direction'::public.user_role,
        'accounting_rule_seeded_official_confirmation',
        'accounting_rules',
        v_rule_id::text,
        jsonb_build_object(
          'confirmation_fee_total_xaf', 1000,
          'closer_share_xaf', 500,
          'warehouse_share_xaf', 500,
          'platform_confirmation_share_xaf', 0,
          'note', 'Barème officiel confirmé par le cahier des charges ; autres paramètres laissés à décider par la Direction.'
        )
      );
    END IF;
  END IF;
END;
$$;
