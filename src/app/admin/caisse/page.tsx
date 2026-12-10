import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import {
  CashReconciliationBoard,
  type CourierCashProfile,
} from "@/components/admin/cash-reconciliation-board";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Caisse & Réconciliation des espèces",
};

type AccountingRuleRow =
  Database["public"]["Tables"]["accounting_rules"]["Row"];
type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
type ReconciliationRow =
  Database["public"]["Tables"]["cash_reconciliations"]["Row"];
type DisputeRow = Database["public"]["Tables"]["disputes"]["Row"];
type PayoutRow = Database["public"]["Tables"]["payouts"]["Row"];
type OrderSummary = Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  "id" | "tracking_code" | "status" | "customer_name"
>;

export default async function AdminCaissePage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_reconcile_cash",
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Caisse & Réconciliation"
        contextText="La consultation et la réconciliation des espèces nécessitent la configuration Supabase."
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
    { data: courierRows },
    { data: deliveryRows },
    { data: reconciliationRows },
    { data: disputeRows },
    { data: payoutRows },
  ] = await Promise.all([
    supabase
      .from("accounting_rules")
      .select("*")
      .lte("effective_from", nowIso)
      .order("effective_from", { ascending: false })
      .limit(10),
    supabase
      .from("profiles")
      .select("id, full_name, phone, city, district")
      .or("role.eq.courier,can_deliver.eq.true")
      .eq("account_status", "approved")
      .order("full_name", { ascending: true }),
    supabase
      .from("deliveries")
      .select("*")
      .eq("collection_method", "cash")
      .gt("cash_collected_xaf", 0)
      .is("reconciliation_id", null)
      .order("delivered_at", { ascending: true }),
    supabase
      .from("cash_reconciliations")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("disputes")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("payouts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  const rules = (ruleRows as AccountingRuleRow[] | null) ?? [];
  const activeRule =
    rules.find(
      (r) => !r.effective_until || r.effective_until > nowIso
    ) ?? null;

  const candidateDeliveries = (deliveryRows as DeliveryRow[] | null) ?? [];
  const orderIds = Array.from(
    new Set(candidateDeliveries.map((d) => d.order_id))
  );

  const { data: orderRows } =
    orderIds.length > 0
      ? await supabase
          .from("orders")
          .select("id, tracking_code, status, customer_name")
          .in("id", orderIds)
      : { data: [] as OrderSummary[] };

  const orders = (orderRows as OrderSummary[] | null) ?? [];
  const deliveredOrderIds = new Set(
    orders.filter((o) => o.status === "delivered").map((o) => o.id)
  );
  const unreconciledCashDeliveries = candidateDeliveries.filter((d) =>
    deliveredOrderIds.has(d.order_id)
  );

  return (
    <AppShell context={access.context} activePath="/admin/caisse">
      <CashReconciliationBoard
        isDirection={access.context.profile.role === "direction"}
        activeRule={activeRule}
        couriers={(courierRows as CourierCashProfile[] | null) ?? []}
        unreconciledCashDeliveries={unreconciledCashDeliveries}
        orders={orders}
        reconciliations={(reconciliationRows as ReconciliationRow[] | null) ?? []}
        disputes={(disputeRows as DisputeRow[] | null) ?? []}
        payouts={(payoutRows as PayoutRow[] | null) ?? []}
      />
    </AppShell>
  );
}
