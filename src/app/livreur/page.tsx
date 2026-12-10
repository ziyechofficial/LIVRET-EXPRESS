import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import {
  CourierWorkspaceView,
  type CourierFinancialRulesSummary,
} from "@/components/courier/courier-workspace-view";
import { hasCloserCapability } from "@/lib/auth/roles";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Espace Livreur",
};

type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type WarehouseRow = Database["public"]["Tables"]["warehouses"]["Row"];
type FeeHistoryRow =
  Database["public"]["Tables"]["delivery_fee_history"]["Row"];
type ProofRow = Database["public"]["Tables"]["delivery_proofs"]["Row"];
type DeliveryEventRow = Database["public"]["Tables"]["delivery_events"]["Row"];
type CashReconciliationRow =
  Database["public"]["Tables"]["cash_reconciliations"]["Row"];
type PayoutRow = Database["public"]["Tables"]["payouts"]["Row"];

export default async function LivreurPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["courier"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Espace Livreur"
        contextText="L'espace Livreur nécessite la configuration Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const { context } = access;
  const supabase = await createSupabaseServerClient();

  const [
    { data: deliveryRows },
    { data: zoneRows },
    { data: warehouseRows },
    { data: reconciliationRows },
    { data: payoutRows },
    { data: rulesSummaryRaw },
  ] = await Promise.all([
    supabase
      .from("deliveries")
      .select("*")
      .eq("courier_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase.from("geo_zones").select("*").order("city", { ascending: true }),
    supabase
      .from("warehouses")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("cash_reconciliations")
      .select("*")
      .eq("courier_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("payouts")
      .select("*")
      .eq("beneficiary_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.rpc("get_courier_financial_rules_summary"),
  ]);

  const deliveries = (deliveryRows as DeliveryRow[] | null) ?? [];
  const deliveryIds = deliveries.map((d) => d.id);
  const orderIds = deliveries.map((d) => d.order_id);

  const [
    { data: orderRows },
    { data: itemRows },
    { data: historyRows },
    { data: proofRows },
    { data: eventRows },
  ] = await Promise.all([
    orderIds.length > 0
      ? supabase.from("orders").select("*").in("id", orderIds)
      : Promise.resolve({ data: [] as OrderRow[] }),
    orderIds.length > 0
      ? supabase.from("order_items").select("*").in("order_id", orderIds)
      : Promise.resolve({ data: [] as OrderItemRow[] }),
    deliveryIds.length > 0
      ? supabase
          .from("delivery_fee_history")
          .select("*")
          .in("delivery_id", deliveryIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as FeeHistoryRow[] }),
    deliveryIds.length > 0
      ? supabase
          .from("delivery_proofs")
          .select("*")
          .in("delivery_id", deliveryIds)
          .eq("uploaded_by", context.userId)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as ProofRow[] }),
    orderIds.length > 0
      ? supabase
          .from("delivery_events")
          .select("*")
          .in("order_id", orderIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as DeliveryEventRow[] }),
  ]);

  const financialRules: CourierFinancialRulesSummary = (rulesSummaryRaw as
    | CourierFinancialRulesSummary
    | null) ?? {
    has_accounting_rule: false,
    rule_name: null,
    max_courier_cash_holding_xaf: null,
    failed_delivery_courier_pct: null,
  };

  const nowParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Ndjamena",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = nowParts.find((p) => p.type === "year")?.value ?? "";
  const m = nowParts.find((p) => p.type === "month")?.value ?? "";
  const d = nowParts.find((p) => p.type === "day")?.value ?? "";
  const todayIsoPrefix = `${y}-${m}-${d}`;
  const monthIsoPrefix = `${y}-${m}`;

  return (
    <AppShell context={context} activePath="/livreur">
      <CourierWorkspaceView
        courierId={context.userId}
        courierName={context.profile.full_name}
        isMergedCloser={hasCloserCapability(context.profile)}
        todayIsoPrefix={todayIsoPrefix}
        monthIsoPrefix={monthIsoPrefix}
        deliveries={deliveries}
        orders={(orderRows as OrderRow[] | null) ?? []}
        orderItems={(itemRows as OrderItemRow[] | null) ?? []}
        zones={(zoneRows as GeoZoneRow[] | null) ?? []}
        warehouses={(warehouseRows as WarehouseRow[] | null) ?? []}
        feeHistory={(historyRows as FeeHistoryRow[] | null) ?? []}
        proofs={(proofRows as ProofRow[] | null) ?? []}
        events={(eventRows as DeliveryEventRow[] | null) ?? []}
        reconciliations={
          (reconciliationRows as CashReconciliationRow[] | null) ?? []
        }
        payouts={(payoutRows as PayoutRow[] | null) ?? []}
        financialRules={financialRules}
      />
    </AppShell>
  );
}
