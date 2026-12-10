-- ============================================================================
-- Migration 0007 : Comptabilité en partie double (grand livre immuable),
-- règles configurables par la Direction, réconciliation, litiges et reversements
-- ============================================================================

CREATE TYPE public.ledger_account_type AS ENUM (
  'platform_subscription_revenue',
  'platform_confirmation_revenue',
  'platform_delivery_margin',
  'platform_cash_clearing',
  'warehouse_operating_revenue',
  'closer_payable',
  'courier_fee_payable',
  'courier_cash_custody',
  'merchant_payable',
  'dispute_suspense'
);

CREATE TYPE public.ledger_event_type AS ENUM (
  'subscription_confirmed',
  'order_confirmed_closer',
  'order_confirmed_merchant',
  'packaging_charged',
  'cod_collected',
  'delivery_fee_accrued',
  'failed_delivery_fee',
  'courier_cash_deposited',
  'payout_executed',
  'refund_adjustment',
  'dispute_transfer',
  'reversal'
);

CREATE TYPE public.reconciliation_status AS ENUM (
  'matched',
  'variance_open',
  'resolved'
);

CREATE TYPE public.dispute_type AS ENUM (
  'cash_shortage',
  'cash_surplus',
  'damaged_goods',
  'customer_refund',
  'fee_dispute'
);

CREATE TYPE public.dispute_status AS ENUM (
  'open',
  'under_review',
  'resolved'
);

CREATE TYPE public.payout_status AS ENUM (
  'requested',
  'approved',
  'paid',
  'rejected'
);

-- Règles tarifaires et comptables configurées exclusivement par la Direction
-- Aucune constante tarifaire arbitraire imposée : chaque champ est paramétrable avec date d'effet.
CREATE TABLE public.accounting_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_name text NOT NULL,
  confirmation_fee_total_xaf bigint NOT NULL CHECK (confirmation_fee_total_xaf >= 0),
  closer_share_xaf bigint NOT NULL CHECK (closer_share_xaf >= 0),
  warehouse_share_xaf bigint NOT NULL CHECK (warehouse_share_xaf >= 0),
  platform_confirmation_share_xaf bigint NOT NULL CHECK (platform_confirmation_share_xaf >= 0),
  failed_delivery_courier_pct numeric(5, 2) CHECK (
    failed_delivery_courier_pct IS NULL
    OR (failed_delivery_courier_pct >= 0 AND failed_delivery_courier_pct <= 100)
  ),
  max_courier_cash_holding_xaf bigint CHECK (
    max_courier_cash_holding_xaf IS NULL OR max_courier_cash_holding_xaf >= 0
  ),
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_until timestamptz,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT accounting_rules_split_check CHECK (
    closer_share_xaf + warehouse_share_xaf + platform_confirmation_share_xaf = confirmation_fee_total_xaf
  ),
  CONSTRAINT accounting_rules_dates_check CHECK (
    effective_until IS NULL OR effective_until > effective_from
  )
);

CREATE INDEX idx_accounting_rules_effective ON public.accounting_rules(effective_from DESC, effective_until);

CREATE OR REPLACE FUNCTION public.validate_accounting_rule_creator()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
BEGIN
  SELECT role INTO v_role FROM public.profiles WHERE id = NEW.created_by;
  IF v_role IS DISTINCT FROM 'direction' THEN
    RAISE EXCEPTION 'Seule la Direction peut créer ou publier des règles comptables.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_accounting_rules_creator
  BEFORE INSERT ON public.accounting_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_accounting_rule_creator();

-- Règles comptables une fois publiées sont immuables (on ajoute une nouvelle règle datée pour modifier)
CREATE TRIGGER trg_accounting_rules_immutable
  BEFORE UPDATE OR DELETE ON public.accounting_rules
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_row_mutation();

ALTER TABLE public.orders
  ADD CONSTRAINT fk_orders_accounting_rule
  FOREIGN KEY (accounting_rule_id) REFERENCES public.accounting_rules(id) ON DELETE RESTRICT;

-- Comptes du grand livre (comptes plateforme/entrepôt et sous-comptes nominatifs)
CREATE TABLE public.ledger_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code text NOT NULL UNIQUE,
  account_type public.ledger_account_type NOT NULL,
  owner_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  warehouse_id uuid REFERENCES public.warehouses(id) ON DELETE RESTRICT,
  currency char(3) NOT NULL DEFAULT 'XAF' CHECK (currency = 'XAF'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ledger_accounts_type_owner UNIQUE (account_type, owner_id)
);

CREATE INDEX idx_ledger_accounts_owner ON public.ledger_accounts(owner_id) WHERE owner_id IS NOT NULL;
CREATE UNIQUE INDEX uq_ledger_accounts_system_type
  ON public.ledger_accounts(account_type)
  WHERE owner_id IS NULL AND warehouse_id IS NULL;

-- En-têtes des transactions comptables (strictement immuables)
CREATE TABLE public.ledger_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  event_type public.ledger_event_type NOT NULL,
  reference_type text NOT NULL,
  reference_id uuid NOT NULL,
  order_id uuid REFERENCES public.orders(id) ON DELETE RESTRICT,
  delivery_id uuid REFERENCES public.deliveries(id) ON DELETE RESTRICT,
  accounting_rule_id uuid REFERENCES public.accounting_rules(id) ON DELETE RESTRICT,
  reverses_transaction_id uuid REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  description text NOT NULL CHECK (char_length(trim(description)) >= 3),
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Une transaction ne peut faire l'objet d'une contre-écriture d'annulation qu'une seule fois
CREATE UNIQUE INDEX uq_ledger_transactions_single_reversal
  ON public.ledger_transactions(reverses_transaction_id)
  WHERE reverses_transaction_id IS NOT NULL;

CREATE INDEX idx_ledger_transactions_ref ON public.ledger_transactions(reference_type, reference_id);
CREATE INDEX idx_ledger_transactions_order ON public.ledger_transactions(order_id) WHERE order_id IS NOT NULL;

CREATE TRIGGER trg_ledger_transactions_immutable
  BEFORE UPDATE OR DELETE ON public.ledger_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_row_mutation();

-- Lignes débit / crédit des transactions comptables (strictement immuables)
CREATE TABLE public.ledger_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  account_id uuid NOT NULL REFERENCES public.ledger_accounts(id) ON DELETE RESTRICT,
  debit_xaf bigint NOT NULL DEFAULT 0 CHECK (debit_xaf >= 0),
  credit_xaf bigint NOT NULL DEFAULT 0 CHECK (credit_xaf >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ledger_lines_single_side_check CHECK (
    (debit_xaf > 0 AND credit_xaf = 0)
    OR (credit_xaf > 0 AND debit_xaf = 0)
  )
);

CREATE INDEX idx_ledger_lines_tx ON public.ledger_lines(transaction_id);
CREATE INDEX idx_ledger_lines_account ON public.ledger_lines(account_id, created_at DESC);

CREATE TRIGGER trg_ledger_lines_immutable
  BEFORE UPDATE OR DELETE ON public.ledger_lines
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_row_mutation();

-- Vérification différée en fin de transaction SQL : équilibre strict Débit = Crédit
CREATE OR REPLACE FUNCTION public.verify_ledger_transaction_balanced()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_tx_id uuid;
  v_line_count integer;
  v_total_debit bigint;
  v_total_credit bigint;
BEGIN
  v_tx_id := CASE
    WHEN TG_TABLE_NAME = 'ledger_transactions' THEN NEW.id
    ELSE NEW.transaction_id
  END;

  SELECT COUNT(*), COALESCE(SUM(debit_xaf), 0), COALESCE(SUM(credit_xaf), 0)
  INTO v_line_count, v_total_debit, v_total_credit
  FROM public.ledger_lines
  WHERE transaction_id = v_tx_id;

  IF v_line_count < 2 THEN
    RAISE EXCEPTION 'Transaction comptable % invalide : au moins 2 lignes sont requises.', v_tx_id;
  END IF;

  IF v_total_debit <= 0 OR v_total_debit <> v_total_credit THEN
    RAISE EXCEPTION 'Transaction comptable % déséquilibrée : Débit (%) <> Crédit (%).',
      v_tx_id, v_total_debit, v_total_credit;
  END IF;

  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER trg_ledger_transactions_require_balanced_lines
  AFTER INSERT ON public.ledger_transactions
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.verify_ledger_transaction_balanced();

CREATE CONSTRAINT TRIGGER trg_ledger_lines_require_balanced_tx
  AFTER INSERT ON public.ledger_lines
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.verify_ledger_transaction_balanced();

-- Vue de consultation des soldes par compte (total débits, total crédits, solde net)
CREATE OR REPLACE VIEW public.v_ledger_account_balances AS
SELECT
  la.id AS account_id,
  la.account_code,
  la.account_type,
  la.owner_id,
  la.warehouse_id,
  la.currency,
  COALESCE(SUM(ll.debit_xaf), 0)::bigint AS total_debits_xaf,
  COALESCE(SUM(ll.credit_xaf), 0)::bigint AS total_credits_xaf,
  (COALESCE(SUM(ll.credit_xaf), 0) - COALESCE(SUM(ll.debit_xaf), 0))::bigint AS net_credit_balance_xaf
FROM public.ledger_accounts la
LEFT JOIN public.ledger_lines ll ON ll.account_id = la.id
GROUP BY la.id, la.account_code, la.account_type, la.owner_id, la.warehouse_id, la.currency;

-- Fonction atomique de contre-écriture (extourne) réservée strictement à la Direction authentifiée
CREATE OR REPLACE FUNCTION public.reverse_ledger_transaction(
  p_transaction_id uuid,
  p_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
  v_actor_role public.user_role;
  v_actor_status public.account_status;
  v_orig public.ledger_transactions%ROWTYPE;
  v_new_tx_id uuid;
BEGIN
  v_actor_id := auth.uid();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour exécuter une contre-écriture comptable.';
  END IF;

  SELECT role, account_status
  INTO v_actor_role, v_actor_status
  FROM public.profiles
  WHERE id = v_actor_id;

  IF v_actor_role IS DISTINCT FROM 'direction' OR v_actor_status IS DISTINCT FROM 'approved' THEN
    RAISE EXCEPTION 'Seule la Direction approuvée peut exécuter une contre-écriture comptable.';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) < 5 THEN
    RAISE EXCEPTION 'Un motif détaillé est obligatoire pour toute contre-écriture.';
  END IF;

  SELECT * INTO v_orig FROM public.ledger_transactions WHERE id = p_transaction_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction comptable introuvable.';
  END IF;

  INSERT INTO public.ledger_transactions (
    idempotency_key,
    event_type,
    reference_type,
    reference_id,
    order_id,
    delivery_id,
    accounting_rule_id,
    reverses_transaction_id,
    description,
    created_by
  )
  VALUES (
    'reversal:' || p_transaction_id::text,
    'reversal',
    v_orig.reference_type,
    v_orig.reference_id,
    v_orig.order_id,
    v_orig.delivery_id,
    v_orig.accounting_rule_id,
    p_transaction_id,
    'Contre-écriture : ' || trim(p_reason),
    v_actor_id
  )
  RETURNING id INTO v_new_tx_id;

  -- Inversion exacte des débits et crédits de chaque ligne d'origine
  INSERT INTO public.ledger_lines (transaction_id, account_id, debit_xaf, credit_xaf)
  SELECT v_new_tx_id, account_id, credit_xaf, debit_xaf
  FROM public.ledger_lines
  WHERE transaction_id = p_transaction_id;

  RETURN v_new_tx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.reverse_ledger_transaction(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reverse_ledger_transaction(uuid, text) TO authenticated;

-- Réconciliations des espèces collectées par les livreurs
CREATE TABLE public.cash_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  courier_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  expected_cash_xaf bigint NOT NULL CHECK (expected_cash_xaf >= 0),
  declared_cash_xaf bigint NOT NULL CHECK (declared_cash_xaf >= 0),
  received_cash_xaf bigint NOT NULL CHECK (received_cash_xaf >= 0),
  variance_xaf bigint GENERATED ALWAYS AS (received_cash_xaf - expected_cash_xaf) STORED,
  status public.reconciliation_status NOT NULL,
  ledger_transaction_id uuid REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  verified_by uuid NOT NULL REFERENCES public.profiles(id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_cash_reconciliations_courier ON public.cash_reconciliations(courier_id, created_at DESC);

-- Litiges financiers ou d'écarts de caisse (résolus par la Direction)
CREATE TABLE public.disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reconciliation_id uuid REFERENCES public.cash_reconciliations(id) ON DELETE SET NULL,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  delivery_id uuid REFERENCES public.deliveries(id) ON DELETE SET NULL,
  dispute_type public.dispute_type NOT NULL,
  disputed_amount_xaf bigint NOT NULL CHECK (disputed_amount_xaf >= 0),
  status public.dispute_status NOT NULL DEFAULT 'open',
  opened_by uuid NOT NULL REFERENCES public.profiles(id),
  resolution_note text,
  resolution_transaction_id uuid REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  resolved_by uuid REFERENCES public.profiles(id),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT disputes_resolution_trace_check CHECK (
    status <> 'resolved'
    OR (resolved_by IS NOT NULL AND resolved_at IS NOT NULL AND resolution_note IS NOT NULL)
  )
);

CREATE INDEX idx_disputes_status ON public.disputes(status, created_at DESC);

-- Reversements vers Commerçants, Closers et Livreurs
CREATE TABLE public.payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  beneficiary_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  beneficiary_role public.user_role NOT NULL CHECK (
    beneficiary_role IN ('merchant_standard', 'merchant_pro', 'merchant_pro_max', 'closer', 'courier')
  ),
  ledger_account_id uuid NOT NULL REFERENCES public.ledger_accounts(id) ON DELETE RESTRICT,
  ledger_transaction_id uuid REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  amount_xaf bigint NOT NULL CHECK (amount_xaf > 0),
  payment_method public.payment_provider NOT NULL,
  external_reference text,
  proof_storage_path text,
  status public.payout_status NOT NULL DEFAULT 'requested',
  approved_by uuid REFERENCES public.profiles(id),
  approved_at timestamptz,
  paid_by uuid REFERENCES public.profiles(id),
  paid_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payouts_paid_trace_check CHECK (
    status <> 'paid'
    OR (paid_by IS NOT NULL AND paid_at IS NOT NULL AND ledger_transaction_id IS NOT NULL)
  )
);

CREATE INDEX idx_payouts_beneficiary ON public.payouts(beneficiary_id, status, created_at DESC);

CREATE TRIGGER trg_payouts_updated_at
  BEFORE UPDATE ON public.payouts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();
