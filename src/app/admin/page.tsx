import type { Metadata } from "next";
import {
  AdminDashboardView,
  type AdminDashboardData,
} from "@/components/admin/admin-dashboard-view";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { hasAdminPermission, requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Espace Administrateur",
};

type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type InventoryItemRow = Database["public"]["Tables"]["inventory_items"]["Row"];
type StoreRow = Database["public"]["Tables"]["stores"]["Row"];
type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];
type ProfileSummary = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  | "id"
  | "full_name"
  | "phone"
  | "email"
  | "city"
  | "district"
  | "role"
  | "account_status"
  | "created_at"
>;

function getNdjamenaTodayInfo() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Ndjamena",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";

  const nowDateLabel = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Ndjamena",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);

  const nowTimeLabel = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Ndjamena",
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);

  return {
    todayIsoPrefix: `${year}-${month}-${day}`,
    nowDateLabel,
    nowTimeLabel,
  };
}

export default async function AdminPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Espace Administrateur"
        contextText="L'espace Administrateur (incluant les opérations d'entrepôt selon vos permissions) nécessite la configuration Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const { context } = access;
  const canKyc = hasAdminPermission(context, "can_review_kyc");
  const canPayments = hasAdminPermission(context, "can_verify_local_payments");
  const canWarehouse = hasAdminPermission(context, "can_manage_warehouse");
  const canDispatch = hasAdminPermission(context, "can_dispatch");
  const canApproveFees = hasAdminPermission(
    context,
    "can_approve_courier_fees"
  );
  const canViewProofs = hasAdminPermission(context, "can_view_delivery_proofs");
  const canCash = hasAdminPermission(context, "can_reconcile_cash");
  const canZones = hasAdminPermission(context, "can_manage_zones");

  const supabase = await createSupabaseServerClient();

  const [
    recentOrdersRes,
    recentDeliveriesRes,
    storesRes,
    profilesRes,
    notificationsRes,
    kycRes,
    paymentRes,
    warehouseOrdersRes,
    warehouseInvRes,
    warehouseIncidentsRes,
    dispatchCloserRes,
    dispatchReadyOrdersRes,
    dispatchDeliveriesRes,
    feeDeliveriesRes,
    proofsRes,
    cashDeliveriesRes,
    cashDisputesRes,
    zonesRes,
  ] = await Promise.all([
    supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(150),
    supabase
      .from("deliveries")
      .select("id, order_id, delivered_at, created_at, cash_collected_xaf")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("stores").select("id, merchant_id, name, city, district, phone"),
    supabase
      .from("profiles")
      .select(
        "id, full_name, phone, email, city, district, role, account_status, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(20),
    canKyc
      ? supabase
          .from("partner_applications")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending_review")
      : Promise.resolve({ count: null }),
    canPayments
      ? supabase
          .from("subscription_payments")
          .select("id", { count: "exact", head: true })
          .eq("status", "pending_verification")
      : Promise.resolve({ count: null }),
    canWarehouse
      ? supabase
          .from("orders")
          .select("id, status")
          .in("status", ["confirmed", "preparing", "ready_for_pickup"])
      : Promise.resolve({ data: [] as Pick<OrderRow, "id" | "status">[] }),
    canWarehouse
      ? supabase.from("inventory_items").select("quantity_available")
      : Promise.resolve({
          data: [] as Pick<InventoryItemRow, "quantity_available">[],
        }),
    canWarehouse
      ? supabase
          .from("warehouse_incidents")
          .select("id", { count: "exact", head: true })
          .eq("status", "open")
      : Promise.resolve({ count: null }),
    canDispatch
      ? supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("confirmation_mode", "closer")
          .is("closer_id", null)
          .in("status", ["new", "pending_confirmation"])
      : Promise.resolve({ count: null }),
    canDispatch
      ? supabase
          .from("orders")
          .select("id")
          .eq("status", "ready_for_pickup")
      : Promise.resolve({ data: [] as Pick<OrderRow, "id">[] }),
    canDispatch
      ? supabase.from("deliveries").select("order_id")
      : Promise.resolve({ data: [] as Pick<DeliveryRow, "order_id">[] }),
    canApproveFees
      ? supabase
          .from("deliveries")
          .select("id", { count: "exact", head: true })
          .in("fee_status", ["awaiting_proposal", "awaiting_approval"])
      : Promise.resolve({ count: null }),
    canViewProofs
      ? supabase
          .from("delivery_proofs")
          .select("id", { count: "exact", head: true })
      : Promise.resolve({ count: null }),
    canCash
      ? supabase
          .from("deliveries")
          .select("cash_collected_xaf, order_id")
          .eq("collection_method", "cash")
          .gt("cash_collected_xaf", 0)
          .is("reconciliation_id", null)
      : Promise.resolve({
          data: [] as Pick<DeliveryRow, "cash_collected_xaf" | "order_id">[],
        }),
    canCash
      ? supabase
          .from("disputes")
          .select("id", { count: "exact", head: true })
          .neq("status", "resolved")
      : Promise.resolve({ count: null }),
    canZones
      ? supabase
          .from("geo_zones")
          .select("id", { count: "exact", head: true })
          .eq("is_active", true)
      : Promise.resolve({ count: null }),
  ]);

  const warehouseOrders =
    (warehouseOrdersRes.data as Pick<OrderRow, "id" | "status">[] | null) ?? [];
  const warehousePrepCount = warehouseOrders.filter(
    (o) => o.status === "confirmed" || o.status === "preparing"
  ).length;
  const warehouseReadyCount = warehouseOrders.filter(
    (o) => o.status === "ready_for_pickup"
  ).length;
  const totalStockUnits = (
    (warehouseInvRes.data as
      | Pick<InventoryItemRow, "quantity_available">[]
      | null) ?? []
  ).reduce((s, r) => s + r.quantity_available, 0);

  const assignedDeliveryOrderIds = new Set(
    (
      (dispatchDeliveriesRes.data as Pick<DeliveryRow, "order_id">[] | null) ??
      []
    ).map((d) => d.order_id)
  );
  const unassignedCourierReadyCount = (
    (dispatchReadyOrdersRes.data as Pick<OrderRow, "id">[] | null) ?? []
  ).filter((o) => !assignedDeliveryOrderIds.has(o.id)).length;

  const unreconciledCashTotal = (
    (cashDeliveriesRes.data as
      | Pick<DeliveryRow, "cash_collected_xaf" | "order_id">[]
      | null) ?? []
  ).reduce((s, d) => s + d.cash_collected_xaf, 0);

  const timeInfo = getNdjamenaTodayInfo();

  const dashboardData: AdminDashboardData = {
    adminName: context.profile.full_name,
    nowDateLabel: timeInfo.nowDateLabel,
    nowTimeLabel: timeInfo.nowTimeLabel,
    todayIsoPrefix: timeInfo.todayIsoPrefix,
    orders: (recentOrdersRes.data as OrderRow[] | null) ?? [],
    deliveries:
      (recentDeliveriesRes.data as AdminDashboardData["deliveries"] | null) ??
      [],
    stores:
      (storesRes.data as Pick<
        StoreRow,
        "id" | "merchant_id" | "name" | "city" | "district" | "phone"
      >[] | null) ?? [],
    profiles: (profilesRes.data as ProfileSummary[] | null) ?? [],
    notifications: (notificationsRes.data as NotificationRow[] | null) ?? [],
    permissions: {
      canKyc,
      canPayments,
      canWarehouse,
      canDispatch,
      canApproveFees,
      canViewProofs,
      canCash,
      canZones,
    },
    queues: {
      pendingKycCount: kycRes.count ?? 0,
      pendingPaymentsCount: paymentRes.count ?? 0,
      warehousePrepCount,
      warehouseReadyCount,
      totalStockUnits,
      openWarehouseIncidents: warehouseIncidentsRes.count ?? 0,
      unassignedCloserCount: dispatchCloserRes.count ?? 0,
      unassignedCourierReadyCount,
      pendingFeeDecisionsCount: feeDeliveriesRes.count ?? 0,
      totalProofsCount: proofsRes.count ?? 0,
      unreconciledCashTotal,
      openDisputesCount: cashDisputesRes.count ?? 0,
      activeZonesCount: zonesRes.count ?? 0,
    },
  };

  return (
    <AppShell context={context} activePath="/admin">
      <AdminDashboardView data={dashboardData} />
    </AppShell>
  );
}
