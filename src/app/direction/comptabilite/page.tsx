import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import {
  DirectionAccountingBoard,
  type CourierSummary,
} from "@/components/direction/direction-accounting-board";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Comptabilité, Règles & Reversements",
};

type AccountingRuleRow =
  Database["public"]["Tables"]["accounting_rules"]["Row"];
type LedgerBalanceRow =
  Database["public"]["Views"]["v_ledger_account_balances"]["Row"];
type LedgerTransactionRow =
  Database["public"]["Tables"]["ledger_transactions"]["Row"];
type LedgerLineRow = Database["public"]["Tables"]["ledger_lines"]["Row"];
type PayoutRow = Database["public"]["Tables"]["payouts"]["Row"];
type DisputeRow = Database["public"]["Tables"]["disputes"]["Row"];
type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
type OrderSummary = Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  "id" | "status" | "tracking_code"
>;

export default async function DirectionComptabilitePage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Comptabilité & Règles (Direction)"
        contextText="La configuration des règles comptables, le grand livre et la confirmation des reversements nécessitent Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const supabase = await createSupabaseServerClient();
  const nowIso = new Date().toISOString();

  const [
    { data: ruleRows },
    { data: balanceRows },
    { data: txRows },
    { data: payoutRows },
    { data: disputeRows },
    { data: courierRows },
    { data: deliveryRows },
  ] = await Promise.all([
    supabase
      .from("accounting_rules")
      .select("*")
      .order("effective_from", { ascending: false })
      .limit(40),
    supabase
      .from("v_ledger_account_balances")
      .select("*")
      .order("account_code", { ascending: true }),
    supabase
      .from("ledger_transactions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("payouts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("disputes")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("profiles")
      .select("id, full_name, phone")
      .or("role.eq.courier,can_deliver.eq.true")
      .eq("account_status", "approved")
      .order("full_name", { ascending: true }),
    supabase
      .from("deliveries")
      .select("*")
      .eq("fee_status", "approved")
      .order("created_at", { ascending: false })
      .limit(120),
  ]);

  const rules = (ruleRows as AccountingRuleRow[] | null) ?? [];
  const activeRule =
    rules.find(
      (r) =>
        r.effective_from <= nowIso &&
        (!r.effective_until || r.effective_until > nowIso)
    ) ?? null;

  const transactions = (txRows as LedgerTransactionRow[] | null) ?? [];
  const txIds = transactions.map((t) => t.id);
  const deliveries = (deliveryRows as DeliveryRow[] | null) ?? [];
  const orderIds = Array.from(new Set(deliveries.map((d) => d.order_id)));

  const [{ data: lineRows }, { data: orderRows }] = await Promise.all([
    txIds.length > 0
      ? supabase
          .from("ledger_lines")
          .select("*")
          .in("transaction_id", txIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as LedgerLineRow[] }),
    orderIds.length > 0
      ? supabase
          .from("orders")
          .select("id, status, tracking_code")
          .in("id", orderIds)
      : Promise.resolve({ data: [] as OrderSummary[] }),
  ]);

  return (
    <AppShell context={access.context} activePath="/direction/comptabilite">
      <DirectionAccountingBoard
        rules={rules}
        activeRule={activeRule}
        balances={(balanceRows as LedgerBalanceRow[] | null) ?? []}
        transactions={transactions}
        lines={(lineRows as LedgerLineRow[] | null) ?? []}
        payouts={(payoutRows as PayoutRow[] | null) ?? []}
        disputes={(disputeRows as DisputeRow[] | null) ?? []}
        couriers={(courierRows as CourierSummary[] | null) ?? []}
        deliveries={deliveries}
        orders={(orderRows as OrderSummary[] | null) ?? []}
      />
    </AppShell>
  );
}
