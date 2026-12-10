import { hasCourierCapability, isMergedCourierCloser } from "@/lib/auth/roles";
import type { UserRole } from "@/lib/auth/roles";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type DeliveryEventRow = Database["public"]["Tables"]["delivery_events"]["Row"];
type AccountingRuleRow = Database["public"]["Tables"]["accounting_rules"]["Row"];
type PayoutRow = Database["public"]["Tables"]["payouts"]["Row"];
type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
type LedgerBalanceRow =
  Database["public"]["Views"]["v_ledger_account_balances"]["Row"];

export interface CloserWorkspacePayload {
  closerName: string;
  todayIsoPrefix: string;
  isMergedCourierCloser: boolean;
  orders: OrderRow[];
  orderItems: OrderItemRow[];
  zones: GeoZoneRow[];
  followupEvents: DeliveryEventRow[];
  closerBalanceXaf: number;
  activeAccountingRule: AccountingRuleRow | null;
  payouts: PayoutRow[];
  courierSummary: {
    activeDeliveriesCount: number;
    deliveredCount: number;
    pendingFeeCount: number;
    courierFeeBalanceXaf: number;
    courierCashCustodyXaf: number;
  };
}

export function getNdjamenaTodayPrefix(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Ndjamena",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "";
  const m = parts.find((p) => p.type === "month")?.value ?? "";
  const d = parts.find((p) => p.type === "day")?.value ?? "";
  return `${y}-${m}-${d}`;
}

export async function loadCloserWorkspaceData(params: {
  userId: string;
  fullName: string;
  role?: UserRole;
  canDeliver?: boolean;
  canClose?: boolean;
}): Promise<CloserWorkspacePayload> {
  const supabase = await createSupabaseServerClient();

  const merged =
    params.role !== undefined
      ? isMergedCourierCloser({
          role: params.role,
          can_deliver: params.canDeliver ?? false,
          can_close: params.canClose ?? true,
        })
      : Boolean(params.canDeliver);

  const canCourier =
    params.role !== undefined
      ? hasCourierCapability({
          role: params.role,
          can_deliver: params.canDeliver ?? false,
        })
      : Boolean(params.canDeliver);

  const [
    { data: orderRows },
    { data: zoneRows },
    { data: balanceRows },
    { data: ruleRows },
    { data: payoutRows },
    courierDeliveriesRes,
  ] = await Promise.all([
    supabase
      .from("orders")
      .select("*")
      .eq("confirmation_mode", "closer")
      .eq("closer_id", params.userId)
      .order("updated_at", { ascending: false })
      .limit(150),
    supabase.from("geo_zones").select("*"),
    supabase
      .from("v_ledger_account_balances")
      .select("*")
      .eq("owner_id", params.userId)
      .in("account_type", [
        "closer_payable",
        "courier_fee_payable",
        "courier_cash_custody",
      ]),
    supabase
      .from("accounting_rules")
      .select("*")
      .lte("effective_from", new Date().toISOString())
      .order("effective_from", { ascending: false })
      .limit(5),
    supabase
      .from("payouts")
      .select("*")
      .eq("beneficiary_id", params.userId)
      .order("created_at", { ascending: false })
      .limit(20),
    canCourier
      ? supabase
          .from("deliveries")
          .select("id, fee_status, delivered_at")
          .eq("courier_id", params.userId)
          .limit(100)
      : Promise.resolve({
          data: [] as Pick<DeliveryRow, "id" | "fee_status" | "delivered_at">[],
        }),
  ]);

  const orders = (orderRows as OrderRow[] | null) ?? [];
  const orderIds = orders.map((o) => o.id);

  const [{ data: closerEventRows }, { data: itemRows }] =
    orderIds.length > 0
      ? await Promise.all([
          supabase
            .from("delivery_events")
            .select("*")
            .in("order_id", orderIds)
            .eq("actor_id", params.userId)
            .eq("status", "pending_confirmation"),
          supabase.from("order_items").select("*").in("order_id", orderIds),
        ])
      : [{ data: [] as DeliveryEventRow[] }, { data: [] as OrderItemRow[] }];

  const nowMs = Date.now();
  const activeAccountingRule =
    ((ruleRows as AccountingRuleRow[] | null) ?? []).find(
      (r) =>
        new Date(r.effective_from).getTime() <= nowMs &&
        (!r.effective_until || new Date(r.effective_until).getTime() > nowMs)
    ) ?? null;

  const balances = (balanceRows as LedgerBalanceRow[] | null) ?? [];
  const closerBalanceXaf =
    balances.find((b) => b.account_type === "closer_payable")
      ?.net_credit_balance_xaf ?? 0;
  const courierFeeBalanceXaf =
    balances.find((b) => b.account_type === "courier_fee_payable")
      ?.net_credit_balance_xaf ?? 0;
  const courierCashRow = balances.find(
    (b) => b.account_type === "courier_cash_custody"
  );
  const courierCashCustodyXaf = courierCashRow
    ? Math.max(
        0,
        (courierCashRow.total_debits_xaf ?? 0) -
          (courierCashRow.total_credits_xaf ?? 0)
      )
    : 0;

  const courierDeliveries =
    (courierDeliveriesRes.data as
      | Pick<DeliveryRow, "id" | "fee_status" | "delivered_at">[]
      | null) ?? [];

  return {
    closerName: params.fullName,
    todayIsoPrefix: getNdjamenaTodayPrefix(),
    isMergedCourierCloser: merged,
    orders,
    orderItems: (itemRows as OrderItemRow[] | null) ?? [],
    zones: (zoneRows as GeoZoneRow[] | null) ?? [],
    followupEvents: (closerEventRows as DeliveryEventRow[] | null) ?? [],
    closerBalanceXaf,
    activeAccountingRule,
    payouts: (payoutRows as PayoutRow[] | null) ?? [],
    courierSummary: {
      activeDeliveriesCount: courierDeliveries.filter(
        (d) => d.delivered_at === null
      ).length,
      deliveredCount: courierDeliveries.filter((d) => d.delivered_at !== null)
        .length,
      pendingFeeCount: courierDeliveries.filter(
        (d) =>
          d.fee_status === "awaiting_proposal" ||
          d.fee_status === "awaiting_approval"
      ).length,
      courierFeeBalanceXaf,
      courierCashCustodyXaf,
    },
  };
}
