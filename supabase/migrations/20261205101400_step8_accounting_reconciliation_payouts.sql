-- ============================================================================
-- Migration 0014 : Étape 8 — Règles comptables Direction, réconciliation des
-- espèces (can_reconcile_cash / Direction) et reversements Livreurs (Direction)
-- ============================================================================

-- 1. Lien traçable entre livraisons encaissées en espèces et réconciliation de caisse
-- Indispensable pour distinguer les livraisons cash déjà réconciliées de celles en attente
-- et empêcher tout double comptage lors des réconciliations successives.
ALTER TABLE public.deliveries
  ADD COLUMN IF NOT EXISTS reconciliation_id uuid REFERENCES public.cash_reconciliations(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_deliveries_unreconciled_cash
  ON public.deliveries(courier_id)
  WHERE collection_method = 'cash' AND cash_collected_xaf > 0 AND reconciliation_id IS NULL;

-- Immutabilité stricte des réconciliations de caisse enregistrées
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_cash_reconciliations_immutable'
  ) THEN
    CREATE TRIGGER trg_cash_reconciliations_immutable
      BEFORE UPDATE OR DELETE ON public.cash_reconciliations
      FOR EACH ROW
      EXECUTE FUNCTION public.prevent_row_mutation();
  END IF;
END;
$$;

-- 2. Initialisation idempotente des comptes système du grand livre (sans solde fictif)
INSERT INTO public.ledger_accounts (account_code, account_type, owner_id, warehouse_id, currency)
VALUES
  ('SYS-SUB-REV', 'platform_subscription_revenue', NULL, NULL, 'XAF'),
  ('SYS-CONF-REV', 'platform_confirmation_revenue', NULL, NULL, 'XAF'),
  ('SYS-DELIV-MARGIN', 'platform_delivery_margin', NULL, NULL, 'XAF'),
  ('SYS-CASH-CLEARING', 'platform_cash_clearing', NULL, NULL, 'XAF'),
  ('SYS-WAREHOUSE-REV', 'warehouse_operating_revenue', NULL, NULL, 'XAF'),
  ('SYS-DISPUTE-SUSPENSE', 'dispute_suspense', NULL, NULL, 'XAF')
ON CONFLICT DO NOTHING;


-- 3. Publication d'une nouvelle règle comptable datée et immuable (Direction uniquement)
-- Aucune valeur par défaut ni modification rétroactive autorisée.
CREATE OR REPLACE FUNCTION public.publish_accounting_rule(
  p_rule_name text,
  p_confirmation_fee_total_xaf bigint,
  p_closer_share_xaf bigint,
  p_warehouse_share_xaf bigint,
  p_platform_confirmation_share_xaf bigint,
  p_failed_delivery_courier_pct numeric DEFAULT NULL,
  p_max_courier_cash_holding_xaf bigint DEFAULT NULL,
  p_effective_from timestamptz DEFAULT NULL,
  p_effective_until timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_effective_from timestamptz;
  v_rule_id uuid;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND
     OR v_actor.role IS DISTINCT FROM 'direction'
     OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Seule la Direction approuvée peut publier des règles comptables.';
  END IF;

  IF p_rule_name IS NULL OR char_length(trim(p_rule_name)) < 3 THEN
    RAISE EXCEPTION 'Le nom de la règle comptable doit contenir au moins 3 caractères.';
  END IF;

  IF p_confirmation_fee_total_xaf IS NULL
     OR p_closer_share_xaf IS NULL
     OR p_warehouse_share_xaf IS NULL
     OR p_platform_confirmation_share_xaf IS NULL THEN
    RAISE EXCEPTION 'Tous les montants de répartition doivent être renseignés explicitement.';
  END IF;

  IF p_confirmation_fee_total_xaf < 0
     OR p_closer_share_xaf < 0
     OR p_warehouse_share_xaf < 0
     OR p_platform_confirmation_share_xaf < 0 THEN
    RAISE EXCEPTION 'Les montants de répartition ne peuvent pas être négatifs.';
  END IF;

  IF (p_closer_share_xaf + p_warehouse_share_xaf + p_platform_confirmation_share_xaf)
     IS DISTINCT FROM p_confirmation_fee_total_xaf THEN
    RAISE EXCEPTION 'Répartition déséquilibrée : Closer (%) + Entrepôt (%) + Plateforme (%) doit égaler Total (%).',
      p_closer_share_xaf, p_warehouse_share_xaf, p_platform_confirmation_share_xaf, p_confirmation_fee_total_xaf;
  END IF;

  IF p_failed_delivery_courier_pct IS NOT NULL
     AND (p_failed_delivery_courier_pct < 0 OR p_failed_delivery_courier_pct > 100) THEN
    RAISE EXCEPTION 'Le pourcentage sur échec de livraison doit être compris entre 0 et 100.';
  END IF;

  IF p_max_courier_cash_holding_xaf IS NOT NULL AND p_max_courier_cash_holding_xaf < 0 THEN
    RAISE EXCEPTION 'Le plafond d''espèces détenues par un Livreur doit être positif ou nul.';
  END IF;

  v_effective_from := COALESCE(p_effective_from, timezone('utc', now()));

  -- Empêche toute publication rétroactive pouvant altérer des écritures passées
  IF v_effective_from < (timezone('utc', now()) - interval '2 minutes') THEN
    RAISE EXCEPTION 'La date d''effet ne peut pas être rétroactive dans le passé.';
  END IF;

  IF p_effective_until IS NOT NULL AND p_effective_until <= v_effective_from THEN
    RAISE EXCEPTION 'La date de fin d''effet doit être postérieure à la date d''effet.';
  END IF;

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
    trim(p_rule_name),
    p_confirmation_fee_total_xaf,
    p_closer_share_xaf,
    p_warehouse_share_xaf,
    p_platform_confirmation_share_xaf,
    p_failed_delivery_courier_pct,
    p_max_courier_cash_holding_xaf,
    v_effective_from,
    p_effective_until,
    v_actor_id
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
    v_actor_id,
    v_actor.role,
    'accounting_rule_published',
    'accounting_rules',
    v_rule_id::text,
    jsonb_build_object(
      'rule_name', trim(p_rule_name),
      'confirmation_fee_total_xaf', p_confirmation_fee_total_xaf,
      'closer_share_xaf', p_closer_share_xaf,
      'warehouse_share_xaf', p_warehouse_share_xaf,
      'platform_confirmation_share_xaf', p_platform_confirmation_share_xaf,
      'failed_delivery_courier_pct', p_failed_delivery_courier_pct,
      'max_courier_cash_holding_xaf', p_max_courier_cash_holding_xaf,
      'effective_from', v_effective_from,
      'effective_until', p_effective_until
    )
  );

  RETURN v_rule_id;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_accounting_rule(
  text, bigint, bigint, bigint, bigint, numeric, bigint, timestamptz, timestamptz
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.publish_accounting_rule(
  text, bigint, bigint, bigint, bigint, numeric, bigint, timestamptz, timestamptz
) TO authenticated;


-- 4. Réconciliation des espèces collectées par un Livreur (Direction ou Admin can_reconcile_cash)
-- Bloquée si aucune règle comptable active ou si max_courier_cash_holding_xaf n'est pas configuré.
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

  -- Vérification des réglages comptables Direction requis (aucun plafond inventé)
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

  -- S'assure que le compte de garde d'espèces du Livreur et le compte de compensation plateforme existent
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

  -- Verrouille une à une les livraisons espèces non encore réconciliées (sans agrégat sur FOR UPDATE)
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

  v_variance := p_received_cash_xaf - v_expected_cash_xaf;
  v_rec_status := CASE
    WHEN v_variance = 0 THEN 'matched'::public.reconciliation_status
    ELSE 'variance_open'::public.reconciliation_status
  END;
  v_clean_notes := NULLIF(trim(COALESCE(p_notes, '')), '');

  v_rec_id := gen_random_uuid();

  -- Écriture équilibrée Débit = Crédit du versement physique en caisse (créée avant l'insert immuable)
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
    'status', v_rec_status,
    'ledger_transaction_id', v_tx_id,
    'dispute_id', v_dispute_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reconcile_courier_cash(uuid, bigint, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reconcile_courier_cash(uuid, bigint, bigint, text) TO authenticated;


-- 5. Comptabilisation idempotente des frais Livreur approuvés dans le grand livre
-- Crédit de courier_fee_payable contre platform_delivery_margin (sans inventer de pourcentage d'échec).
CREATE OR REPLACE FUNCTION public.internal_accrue_courier_fees(
  p_courier_id uuid,
  p_actor_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rule public.accounting_rules%ROWTYPE;
  v_acc_courier_fee uuid;
  v_acc_delivery_margin uuid;
  v_del RECORD;
  v_amount bigint;
  v_tx_id uuid;
  v_count integer := 0;
BEGIN
  SELECT * INTO v_rule
  FROM public.accounting_rules
  WHERE effective_from <= now()
    AND (effective_until IS NULL OR effective_until > now())
  ORDER BY effective_from DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aucune règle comptable active publiée par la Direction : comptabilisation des gains impossible.';
  END IF;

  INSERT INTO public.ledger_accounts (account_code, account_type, owner_id, currency)
  VALUES ('COURIER-FEE-' || p_courier_id::text, 'courier_fee_payable', p_courier_id, 'XAF')
  ON CONFLICT (account_type, owner_id) DO NOTHING;

  SELECT id INTO v_acc_courier_fee
  FROM public.ledger_accounts
  WHERE account_type = 'courier_fee_payable' AND owner_id = p_courier_id;

  SELECT id INTO v_acc_delivery_margin
  FROM public.ledger_accounts
  WHERE account_type = 'platform_delivery_margin' AND owner_id IS NULL AND warehouse_id IS NULL;

  IF v_acc_courier_fee IS NULL OR v_acc_delivery_margin IS NULL THEN
    RAISE EXCEPTION 'Comptes du grand livre manquants pour comptabiliser les frais Livreur.';
  END IF;

  FOR v_del IN
    SELECT d.id AS delivery_id, d.order_id, d.approved_fee_xaf, o.status, o.tracking_code
    FROM public.deliveries d
    JOIN public.orders o ON o.id = d.order_id
    WHERE d.courier_id = p_courier_id
      AND d.fee_status = 'approved'
      AND d.approved_fee_xaf IS NOT NULL
      AND d.approved_fee_xaf > 0
      AND o.status IN ('delivered', 'delivery_failed', 'returned_to_warehouse')
  LOOP
    IF v_del.status = 'delivered' THEN
      v_amount := v_del.approved_fee_xaf;
      INSERT INTO public.ledger_transactions (
        idempotency_key, event_type, reference_type, reference_id,
        order_id, delivery_id, accounting_rule_id, description, created_by
      )
      VALUES (
        'delivery_fee_accrued:' || v_del.delivery_id::text,
        'delivery_fee_accrued',
        'deliveries',
        v_del.delivery_id,
        v_del.order_id,
        v_del.delivery_id,
        v_rule.id,
        'Frais de livraison approuvés sur commande ' || v_del.tracking_code,
        p_actor_id
      )
      ON CONFLICT (idempotency_key) DO NOTHING
      RETURNING id INTO v_tx_id;

      IF v_tx_id IS NOT NULL THEN
        INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
        VALUES
          (v_tx_id, v_acc_delivery_margin, v_amount, 0),
          (v_tx_id, v_acc_courier_fee, 0, v_amount);
        v_count := v_count + 1;
      END IF;
    ELSIF v_del.status IN ('delivery_failed', 'returned_to_warehouse')
          AND v_rule.failed_delivery_courier_pct IS NOT NULL
          AND v_rule.failed_delivery_courier_pct > 0 THEN
      v_amount := ROUND((v_del.approved_fee_xaf::numeric * v_rule.failed_delivery_courier_pct) / 100.0)::bigint;
      IF v_amount > 0 THEN
        INSERT INTO public.ledger_transactions (
          idempotency_key, event_type, reference_type, reference_id,
          order_id, delivery_id, accounting_rule_id, description, created_by
        )
        VALUES (
          'failed_delivery_fee:' || v_del.delivery_id::text,
          'failed_delivery_fee',
          'deliveries',
          v_del.delivery_id,
          v_del.order_id,
          v_del.delivery_id,
          v_rule.id,
          'Indemnité Livreur sur échec (' || v_rule.failed_delivery_courier_pct::text || '%) — ' || v_del.tracking_code,
          p_actor_id
        )
        ON CONFLICT (idempotency_key) DO NOTHING
        RETURNING id INTO v_tx_id;

        IF v_tx_id IS NOT NULL THEN
          INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
          VALUES
            (v_tx_id, v_acc_delivery_margin, v_amount, 0),
            (v_tx_id, v_acc_courier_fee, 0, v_amount);
          v_count := v_count + 1;
        END IF;
      END IF;
    END IF;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.internal_accrue_courier_fees(uuid, uuid) FROM PUBLIC, anon, authenticated;


CREATE OR REPLACE FUNCTION public.accrue_courier_delivery_fees(p_courier_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_courier RECORD;
  v_total integer := 0;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND
     OR v_actor.role IS DISTINCT FROM 'direction'
     OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Seule la Direction approuvée peut déclencher la comptabilisation des frais Livreur.';
  END IF;

  IF p_courier_id IS NOT NULL THEN
    RETURN public.internal_accrue_courier_fees(p_courier_id, v_actor_id);
  END IF;

  FOR v_courier IN
    SELECT DISTINCT courier_id
    FROM public.deliveries
    WHERE fee_status = 'approved'
  LOOP
    v_total := v_total + public.internal_accrue_courier_fees(v_courier.courier_id, v_actor_id);
  END LOOP;

  RETURN v_total;
END;
$$;

REVOKE ALL ON FUNCTION public.accrue_courier_delivery_fees(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accrue_courier_delivery_fees(uuid) TO authenticated;


-- 6. Demande de reversement par un Livreur approuvé (jamais marqué payé)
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
     OR v_profile.role IS DISTINCT FROM 'courier'
     OR v_profile.account_status IS DISTINCT FROM 'approved' THEN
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
    beneficiary_id,
    beneficiary_role,
    ledger_account_id,
    amount_xaf,
    payment_method,
    status
  )
  VALUES (
    v_courier_id,
    'courier',
    v_acc_id,
    p_amount_xaf,
    p_payment_method,
    'requested'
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

REVOKE ALL ON FUNCTION public.request_courier_payout(bigint, public.payment_provider) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_courier_payout(bigint, public.payment_provider) TO authenticated;


-- 7. Création d'un ordre de reversement Livreur par la Direction (sans le marquer payé)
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
  IF NOT FOUND OR v_courier.role IS DISTINCT FROM 'courier' THEN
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
    beneficiary_id,
    beneficiary_role,
    ledger_account_id,
    amount_xaf,
    payment_method,
    status,
    approved_by,
    approved_at
  )
  VALUES (
    p_courier_id,
    'courier',
    v_acc_id,
    p_amount_xaf,
    p_payment_method,
    'approved',
    v_actor_id,
    timezone('utc', now())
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

REVOKE ALL ON FUNCTION public.create_direction_courier_payout(uuid, bigint, public.payment_provider) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_direction_courier_payout(uuid, bigint, public.payment_provider) TO authenticated;


-- 8. Validation / exécution finale / rejet d'un reversement (Direction UNIQUEMENT)
CREATE OR REPLACE FUNCTION public.decide_courier_payout(
  p_payout_id uuid,
  p_decision text,
  p_external_reference text DEFAULT NULL,
  p_proof_storage_path text DEFAULT NULL,
  p_rejection_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_payout public.payouts%ROWTYPE;
  v_rule public.accounting_rules%ROWTYPE;
  v_acc_clearing uuid;
  v_tx_id uuid;
  v_clean_ref text;
  v_clean_reason text;
  v_clean_proof text;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND
     OR v_actor.role IS DISTINCT FROM 'direction'
     OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Seule la Direction approuvée peut approuver, rejeter ou confirmer le paiement d''un reversement.';
  END IF;

  IF p_decision NOT IN ('approve', 'mark_paid', 'reject') THEN
    RAISE EXCEPTION 'Décision de reversement invalide : %.', p_decision;
  END IF;

  SELECT * INTO v_payout
  FROM public.payouts
  WHERE id = p_payout_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reversement introuvable.';
  END IF;

  IF v_payout.status IN ('paid', 'rejected') THEN
    RAISE EXCEPTION 'Ce reversement est déjà clôturé (%). Utilisez une contre-écriture si une correction comptable est nécessaire.', v_payout.status;
  END IF;

  IF p_decision = 'approve' THEN
    IF v_payout.status IS DISTINCT FROM 'requested' THEN
      RAISE EXCEPTION 'Seul un reversement demandé (requested) peut être approuvé.';
    END IF;

    UPDATE public.payouts
    SET status = 'approved',
        approved_by = v_actor_id,
        approved_at = timezone('utc', now()),
        updated_at = timezone('utc', now())
    WHERE id = v_payout.id;

    INSERT INTO public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id, metadata
    )
    VALUES (
      v_actor_id, 'direction', 'courier_payout_approved', 'payouts', v_payout.id::text,
      jsonb_build_object('beneficiary_id', v_payout.beneficiary_id, 'amount_xaf', v_payout.amount_xaf)
    );

    RETURN jsonb_build_object('payout_id', v_payout.id, 'status', 'approved');

  ELSIF p_decision = 'reject' THEN
    v_clean_reason := NULLIF(trim(COALESCE(p_rejection_reason, '')), '');
    IF v_clean_reason IS NULL OR char_length(v_clean_reason) < 5 THEN
      RAISE EXCEPTION 'Un motif d''au moins 5 caractères est obligatoire pour rejeter un reversement.';
    END IF;

    UPDATE public.payouts
    SET status = 'rejected',
        rejection_reason = v_clean_reason,
        updated_at = timezone('utc', now())
    WHERE id = v_payout.id;

    INSERT INTO public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id, metadata
    )
    VALUES (
      v_actor_id, 'direction', 'courier_payout_rejected', 'payouts', v_payout.id::text,
      jsonb_build_object('beneficiary_id', v_payout.beneficiary_id, 'reason', v_clean_reason)
    );

    RETURN jsonb_build_object('payout_id', v_payout.id, 'status', 'rejected');

  ELSE
    -- p_decision = 'mark_paid' : exige une référence humaine explicite + écriture Débit = Crédit
    v_clean_ref := NULLIF(trim(COALESCE(p_external_reference, '')), '');
    IF v_clean_ref IS NULL OR char_length(v_clean_ref) < 3 THEN
      RAISE EXCEPTION 'Une référence réelle de transaction ou de reçu (3 caractères minimum) est obligatoire pour confirmer le paiement.';
    END IF;

    v_clean_proof := NULLIF(trim(COALESCE(p_proof_storage_path, '')), '');
    IF v_clean_proof IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM storage.objects
      WHERE bucket_id = 'payment-proofs' AND name = v_clean_proof
    ) THEN
      RAISE EXCEPTION 'Le reçu déposé est introuvable dans le bucket privé payment-proofs.';
    END IF;

    SELECT * INTO v_rule
    FROM public.accounting_rules
    WHERE effective_from <= now()
      AND (effective_until IS NULL OR effective_until > now())
    ORDER BY effective_from DESC
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Aucune règle comptable active publiée par la Direction.';
    END IF;

    SELECT id INTO v_acc_clearing
    FROM public.ledger_accounts
    WHERE account_type = 'platform_cash_clearing' AND owner_id IS NULL AND warehouse_id IS NULL;

    IF v_acc_clearing IS NULL THEN
      RAISE EXCEPTION 'Compte système platform_cash_clearing introuvable.';
    END IF;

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
      'payout_executed:' || v_payout.id::text,
      'payout_executed',
      'payouts',
      v_payout.id,
      v_rule.id,
      'Reversement Livreur exécuté (' || v_payout.payment_method::text || ' • réf. ' || v_clean_ref || ')',
      v_actor_id
    )
    RETURNING id INTO v_tx_id;

    INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
    VALUES
      (v_tx_id, v_payout.ledger_account_id, v_payout.amount_xaf, 0),
      (v_tx_id, v_acc_clearing, 0, v_payout.amount_xaf);

    UPDATE public.payouts
    SET status = 'paid',
        approved_by = COALESCE(approved_by, v_actor_id),
        approved_at = COALESCE(approved_at, timezone('utc', now())),
        paid_by = v_actor_id,
        paid_at = timezone('utc', now()),
        ledger_transaction_id = v_tx_id,
        external_reference = v_clean_ref,
        proof_storage_path = COALESCE(v_clean_proof, proof_storage_path),
        updated_at = timezone('utc', now())
    WHERE id = v_payout.id;

    INSERT INTO public.audit_logs (
      actor_id, actor_role, action, entity_type, entity_id, metadata
    )
    VALUES (
      v_actor_id, 'direction', 'courier_payout_paid', 'payouts', v_payout.id::text,
      jsonb_build_object(
        'beneficiary_id', v_payout.beneficiary_id,
        'amount_xaf', v_payout.amount_xaf,
        'payment_method', v_payout.payment_method,
        'external_reference', v_clean_ref,
        'ledger_transaction_id', v_tx_id
      )
    );

    RETURN jsonb_build_object(
      'payout_id', v_payout.id,
      'status', 'paid',
      'ledger_transaction_id', v_tx_id
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.decide_courier_payout(uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_courier_payout(uuid, text, text, text, text) TO authenticated;


-- 9. Résolution d'un litige d'écart de caisse (Direction UNIQUEMENT)
CREATE OR REPLACE FUNCTION public.resolve_cash_dispute(
  p_dispute_id uuid,
  p_resolution_note text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_dispute public.disputes%ROWTYPE;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  SELECT * INTO v_actor FROM public.profiles WHERE id = v_actor_id;
  IF NOT FOUND
     OR v_actor.role IS DISTINCT FROM 'direction'
     OR v_actor.account_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Seule la Direction approuvée peut clôturer un litige de caisse.';
  END IF;

  IF p_resolution_note IS NULL OR char_length(trim(p_resolution_note)) < 5 THEN
    RAISE EXCEPTION 'Une note de résolution d''au moins 5 caractères est obligatoire.';
  END IF;

  SELECT * INTO v_dispute FROM public.disputes WHERE id = p_dispute_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Litige introuvable.';
  END IF;

  IF v_dispute.status = 'resolved' THEN
    RAISE EXCEPTION 'Ce litige est déjà résolu.';
  END IF;

  UPDATE public.disputes
  SET status = 'resolved',
      resolution_note = trim(p_resolution_note),
      resolved_by = v_actor_id,
      resolved_at = timezone('utc', now())
  WHERE id = v_dispute.id;

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_actor_id, 'direction', 'cash_dispute_resolved', 'disputes', v_dispute.id::text,
    jsonb_build_object('reconciliation_id', v_dispute.reconciliation_id, 'note', trim(p_resolution_note))
  );

  RETURN v_dispute.id;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_cash_dispute(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_cash_dispute(uuid, text) TO authenticated;


-- 10. Contre-écriture traçable avec journalisation dans audit_logs (Direction UNIQUEMENT)
CREATE OR REPLACE FUNCTION public.reverse_accounting_entry(
  p_transaction_id uuid,
  p_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reversal_tx_id uuid;
BEGIN
  v_reversal_tx_id := public.reverse_ledger_transaction(p_transaction_id, p_reason);

  INSERT INTO public.audit_logs (
    actor_id, actor_role, action, entity_type, entity_id, metadata
  )
  VALUES (
    auth.uid(),
    'direction',
    'ledger_transaction_reversed',
    'ledger_transactions',
    v_reversal_tx_id::text,
    jsonb_build_object(
      'reverses_transaction_id', p_transaction_id,
      'reason', trim(p_reason)
    )
  );

  RETURN v_reversal_tx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reverse_accounting_entry(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reverse_accounting_entry(uuid, text) TO authenticated;
