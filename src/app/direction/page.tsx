import type { Metadata } from "next";
import type { ApplicationWithDetails } from "@/components/admin/kyc-review-board";
import type { DirectionDetailsPayload } from "@/components/direction/direction-detail-modal";
import {
  DirectionDashboard,
  type DirectionMetrics,
} from "@/components/direction/direction-dashboard";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Espace Direction",
};

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type ApplicationRow = Database["public"]["Tables"]["partner_applications"]["Row"];
type KycDocRow = Database["public"]["Tables"]["kyc_documents"]["Row"];
type LegalAcceptanceRow = Database["public"]["Tables"]["legal_acceptances"]["Row"];
type OrderSummary = Pick<
  Database["public"]["Tables"]["orders"]["Row"],
  | "id"
  | "merchant_id"
  | "store_id"
  | "status"
  | "tracking_code"
  | "customer_name"
  | "customer_phone"
  | "external_customer_name"
  | "external_customer_phone"
  | "delivery_landmark"
  | "external_address_text"
  | "cod_amount_xaf"
  | "external_amount_original"
  | "external_currency"
  | "needs_verification"
  | "confirmation_mode"
  | "created_at"
>;
type DeliverySummary = Pick<
  Database["public"]["Tables"]["deliveries"]["Row"],
  | "id"
  | "order_id"
  | "courier_id"
  | "fee_status"
  | "proposed_fee_xaf"
  | "approved_fee_xaf"
  | "collection_method"
  | "cash_collected_xaf"
  | "reconciliation_id"
  | "delivered_at"
  | "created_at"
>;
type StoreSummary = Pick<
  Database["public"]["Tables"]["stores"]["Row"],
  "id" | "merchant_id" | "name" | "city" | "district" | "landmark" | "phone" | "is_active"
>;
type SubscriptionSummary = Pick<
  Database["public"]["Tables"]["subscriptions"]["Row"],
  "id" | "merchant_id" | "status" | "plan_code"
>;
type PaymentSummary = Pick<
  Database["public"]["Tables"]["subscription_payments"]["Row"],
  "id" | "status" | "amount_xaf"
>;
type InventorySummary = Pick<
  Database["public"]["Tables"]["inventory_items"]["Row"],
  "id" | "quantity_available"
>;
type AccountingRuleRow = Database["public"]["Tables"]["accounting_rules"]["Row"];
type LedgerBalanceRow = Database["public"]["Views"]["v_ledger_account_balances"]["Row"];
type AuditLogRow = {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
};

function isMerchantRole(role: ProfileRow["role"]): boolean {
  return (
    role === "merchant_standard" ||
    role === "merchant_pro" ||
    role === "merchant_pro_max"
  );
}

function buildOrderBuckets30Days(orders: OrderSummary[]): Array<{
  label: string;
  count: number;
}> {
  const now = new Date();
  const bucketDefs = [
    { label: "J-25", startDaysAgo: 30, endDaysAgo: 25 },
    { label: "J-20", startDaysAgo: 25, endDaysAgo: 20 },
    { label: "J-15", startDaysAgo: 20, endDaysAgo: 15 },
    { label: "J-10", startDaysAgo: 15, endDaysAgo: 10 },
    { label: "J-5", startDaysAgo: 10, endDaysAgo: 5 },
    { label: "Auj.", startDaysAgo: 5, endDaysAgo: -1 },
  ];

  const msPerDay = 86_400_000;
  return bucketDefs.map((b) => {
    const count = orders.filter((o) => {
      const diffDays = (now.getTime() - new Date(o.created_at).getTime()) / msPerDay;
      return diffDays <= b.startDaysAgo && diffDays > b.endDaysAgo;
    }).length;
    return { label: b.label, count };
  });
}

export default async function DirectionPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Espace Direction"
        contextText="L'accès à l'espace Direction nécessite la configuration Supabase."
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
  const nowIso = new Date().toISOString();

  const [
    { data: storeRows },
    { data: profileRows },
    { data: applicationRows },
    { data: orderRows },
    { data: deliveryRows },
    { data: subRows },
    { data: paymentRows },
    { count: activeWarehouseCount },
    { data: inventoryRows },
    { count: openIncidentsCount },
    { data: balanceRows },
    { data: ruleRows },
    { count: pendingPayoutCount },
    { count: openDisputeCount },
    { data: auditRows },
  ] = await Promise.all([
    supabase
      .from("stores")
      .select("id, merchant_id, name, city, district, landmark, phone, is_active")
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("*").order("created_at", { ascending: false }),
    supabase
      .from("partner_applications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("orders")
      .select(
        "id, merchant_id, store_id, status, tracking_code, customer_name, customer_phone, external_customer_name, external_customer_phone, delivery_landmark, external_address_text, cod_amount_xaf, external_amount_original, external_currency, needs_verification, confirmation_mode, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("deliveries")
      .select(
        "id, order_id, courier_id, fee_status, proposed_fee_xaf, approved_fee_xaf, collection_method, cash_collected_xaf, reconciliation_id, delivered_at, created_at"
      )
      .order("created_at", { ascending: false }),
    supabase.from("subscriptions").select("id, merchant_id, status, plan_code"),
    supabase.from("subscription_payments").select("id, status, amount_xaf"),
    supabase
      .from("warehouses")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase.from("inventory_items").select("id, quantity_available"),
    supabase
      .from("warehouse_incidents")
      .select("id", { count: "exact", head: true })
      .eq("status", "open"),
    supabase
      .from("v_ledger_account_balances")
      .select("*")
      .in("account_type", [
        "platform_subscription_revenue",
        "platform_confirmation_revenue",
        "platform_delivery_margin",
      ]),
    supabase
      .from("accounting_rules")
      .select("*")
      .lte("effective_from", nowIso)
      .order("effective_from", { ascending: false })
      .limit(5),
    supabase
      .from("payouts")
      .select("id", { count: "exact", head: true })
      .in("status", ["requested", "approved"]),
    supabase
      .from("disputes")
      .select("id", { count: "exact", head: true })
      .neq("status", "resolved"),
    supabase
      .from("audit_logs")
      .select("id, action, entity_type, entity_id, created_at")
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  const profiles = (profileRows as ProfileRow[] | null) ?? [];
  const profileMap = new Map(profiles.map((p) => [p.id, p]));

  const applications = (applicationRows as ApplicationRow[] | null) ?? [];
  const appIds = applications.map((a) => a.id);
  const appUserIds = Array.from(new Set(applications.map((a) => a.user_id)));

  const [{ data: kycDocRows }, { data: acceptanceRows }] =
    appIds.length > 0
      ? await Promise.all([
          supabase
            .from("kyc_documents")
            .select("*")
            .in("application_id", appIds),
          supabase
            .from("legal_acceptances")
            .select("*")
            .in("user_id", appUserIds),
        ])
      : [{ data: [] }, { data: [] }];

  const docsList = (kycDocRows as KycDocRow[] | null) ?? [];
  const acceptancesList = (acceptanceRows as LegalAcceptanceRow[] | null) ?? [];

  const kycItems: ApplicationWithDetails[] = applications.map((app) => ({
    application: app,
    applicant: profileMap.get(app.user_id) ?? null,
    kycDocs: docsList.filter((d) => d.application_id === app.id),
    legalAcceptances: acceptancesList.filter((a) => a.user_id === app.user_id),
  }));

  const merchantProfiles = profiles.filter((p) => isMerchantRole(p.role));
  const adminProfiles = profiles.filter((p) => p.role === "admin");
  const courierProfiles = profiles.filter(
    (p) => p.role === "courier" || p.can_deliver
  );
  const closerProfiles = profiles.filter(
    (p) => p.role === "closer" || p.can_close
  );

  const orders = (orderRows as OrderSummary[] | null) ?? [];
  const deliveredOrders = orders.filter((o) => o.status === "delivered");
  const confirmedOrders = orders.filter((o) =>
    ["confirmed", "preparing", "ready_for_pickup", "picked_up", "in_transit", "delivered"].includes(
      o.status
    )
  ).length;
  const inProgressOrders = orders.filter((o) =>
    ["new", "pending_confirmation", "confirmed", "preparing", "ready_for_pickup", "picked_up", "in_transit"].includes(
      o.status
    )
  ).length;
  const returnedOrFailedOrders = orders.filter((o) =>
    ["delivery_failed", "returned_to_warehouse", "returned_to_merchant"].includes(
      o.status
    )
  ).length;
  const needsVerificationOrders = orders.filter(
    (o) => o.needs_verification
  ).length;

  const deliveredCodTotalXaf = deliveredOrders.reduce(
    (sum, o) => sum + (o.cod_amount_xaf ?? 0),
    0
  );
  const deliveredRatePct =
    orders.length > 0 ? (deliveredOrders.length / orders.length) * 100 : 0;

  const deliveries = (deliveryRows as DeliverySummary[] | null) ?? [];
  const pendingFeeCount = deliveries.filter(
    (d) =>
      d.fee_status === "awaiting_proposal" ||
      d.fee_status === "awaiting_approval"
  ).length;
  const unreconciledCashXaf = deliveries
    .filter(
      (d) =>
        d.collection_method === "cash" &&
        d.cash_collected_xaf > 0 &&
        d.reconciliation_id === null
    )
    .reduce((sum, d) => sum + d.cash_collected_xaf, 0);

  const subscriptions = (subRows as SubscriptionSummary[] | null) ?? [];
  const activeSubs = subscriptions.filter((s) => s.status === "active");

  const payments = (paymentRows as PaymentSummary[] | null) ?? [];
  const pendingPaymentsCount = payments.filter(
    (p) => p.status === "pending_verification"
  ).length;
  const confirmedRevenueXaf = payments
    .filter((p) => p.status === "confirmed")
    .reduce((sum, p) => sum + p.amount_xaf, 0);

  const inventoryItems = (inventoryRows as InventorySummary[] | null) ?? [];
  const totalUnitsAvailable = inventoryItems.reduce(
    (sum, i) => sum + Math.max(0, i.quantity_available),
    0
  );
  const outOfStockCount = inventoryItems.filter(
    (i) => i.quantity_available <= 0
  ).length;

  const balances = (balanceRows as LedgerBalanceRow[] | null) ?? [];
  const sumBalance = (type: LedgerBalanceRow["account_type"]) =>
    balances
      .filter((b) => b.account_type === type)
      .reduce((sum, b) => sum + Number(b.net_credit_balance_xaf ?? 0), 0);

  const platformSubscriptionBalanceXaf = sumBalance("platform_subscription_revenue");
  const platformConfirmationBalanceXaf = sumBalance("platform_confirmation_revenue");
  const platformDeliveryMarginXaf = sumBalance("platform_delivery_margin");
  const ledgerPlatformTotal =
    platformSubscriptionBalanceXaf +
    platformConfirmationBalanceXaf +
    platformDeliveryMarginXaf;

  const pendingApps = applications.filter((a) => a.status === "pending_review");
  const pendingMerchantsKyc = pendingApps.filter((a) =>
    isMerchantRole(a.requested_role)
  ).length;
  const pendingCouriersKyc = pendingApps.filter(
    (a) => a.requested_role === "courier"
  ).length;
  const pendingClosersKyc = pendingApps.filter(
    (a) => a.requested_role === "closer"
  ).length;

  const rules = (ruleRows as AccountingRuleRow[] | null) ?? [];
  const activeRule =
    rules.find((r) => !r.effective_until || r.effective_until > nowIso) ?? null;
  const audits = (auditRows as AuditLogRow[] | null) ?? [];

  const metrics: DirectionMetrics = {
    merchants: {
      total: merchantProfiles.length,
      approved: merchantProfiles.filter((p) => p.account_status === "approved")
        .length,
      pending: merchantProfiles.filter(
        (p) => p.account_status === "pending_review"
      ).length,
      suspended: merchantProfiles.filter(
        (p) => p.account_status === "suspended" || p.account_status === "rejected"
      ).length,
    },
    admins: {
      total: adminProfiles.length,
      active: adminProfiles.filter((p) => p.account_status === "approved").length,
      inactive: adminProfiles.filter((p) => p.account_status !== "approved")
        .length,
    },
    couriers: {
      total: courierProfiles.length,
      active: courierProfiles.filter((p) => p.account_status === "approved")
        .length,
      pending: courierProfiles.filter(
        (p) => p.account_status === "pending_review"
      ).length,
      suspended: courierProfiles.filter(
        (p) => p.account_status === "suspended" || p.account_status === "rejected"
      ).length,
    },
    closers: {
      total: closerProfiles.length,
      active: closerProfiles.filter((p) => p.account_status === "approved").length,
      pending: closerProfiles.filter((p) => p.account_status === "pending_review")
        .length,
      inactive: closerProfiles.filter(
        (p) => p.account_status === "suspended" || p.account_status === "rejected"
      ).length,
    },
    orders: {
      total: orders.length,
      confirmed: confirmedOrders,
      inProgress: inProgressOrders,
      delivered: deliveredOrders.length,
      returnedOrFailed: returnedOrFailedOrders,
      needsVerification: needsVerificationOrders,
      deliveredRatePct,
      deliveredCodTotalXaf,
    },
    deliveries: {
      total: deliveries.length,
      pendingFeeCount,
      unreconciledCashXaf,
    },
    warehouse: {
      activeCount: activeWarehouseCount ?? 0,
      totalUnitsAvailable,
      outOfStockCount,
      openIncidentsCount: openIncidentsCount ?? 0,
    },
    subscriptions: {
      standardCount: activeSubs.filter((s) => s.plan_code === "standard").length,
      proCount: activeSubs.filter((s) => s.plan_code === "pro").length,
      proMaxCount: activeSubs.filter((s) => s.plan_code === "pro_max").length,
      activeTotal: activeSubs.length,
      pendingPaymentsCount,
      confirmedRevenueXaf,
    },
    finances: {
      platformSubscriptionBalanceXaf,
      platformConfirmationBalanceXaf,
      platformDeliveryMarginXaf,
      platformTotalRevenueXaf:
        ledgerPlatformTotal > 0 ? ledgerPlatformTotal : confirmedRevenueXaf,
      pendingPayoutsCount: pendingPayoutCount ?? 0,
      openDisputesCount: openDisputeCount ?? 0,
    },
    pendingRequests: {
      merchantsKyc: pendingMerchantsKyc,
      couriersKyc: pendingCouriersKyc,
      closersKyc: pendingClosersKyc,
      payments: pendingPaymentsCount,
      totalAlerts:
        pendingMerchantsKyc +
        pendingCouriersKyc +
        pendingClosersKyc +
        pendingPaymentsCount,
    },
    dailyOrders30d: buildOrderBuckets30Days(orders),
    recentAudits: audits.map((log) => ({
      id: log.id,
      action: log.action,
      entityType: log.entity_type,
      createdAt: log.created_at,
    })),
    activeRule,
  };

  const stores = (storeRows as StoreSummary[] | null) ?? [];
  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const storesByMerchant = new Map<string, StoreSummary[]>();
  for (const s of stores) {
    const existing = storesByMerchant.get(s.merchant_id) ?? [];
    existing.push(s);
    storesByMerchant.set(s.merchant_id, existing);
  }

  const subByMerchant = new Map<string, SubscriptionSummary>();
  for (const sub of subscriptions) {
    if (!subByMerchant.has(sub.merchant_id) || sub.status === "active") {
      subByMerchant.set(sub.merchant_id, sub);
    }
  }

  const orderById = new Map(orders.map((o) => [o.id, o]));

  const mapPerson = (p: ProfileRow) => {
    const sub = subByMerchant.get(p.id);
    return {
      id: p.id,
      full_name: p.full_name,
      phone: p.phone,
      email: p.email,
      city: p.city,
      district: p.district,
      role: p.role,
      account_status: p.account_status,
      created_at: p.created_at,
      planCode: sub?.plan_code ?? null,
      subscriptionStatus: sub?.status ?? null,
      stores: storesByMerchant.get(p.id) ?? [],
    };
  };

  const details: DirectionDetailsPayload = {
    merchants: merchantProfiles.map(mapPerson),
    couriers: courierProfiles.map(mapPerson),
    closers: closerProfiles.map(mapPerson),
    admins: adminProfiles.map(mapPerson),
    orders: orders.map((o) => {
      const store = o.store_id ? storeMap.get(o.store_id) : null;
      const merchant = profileMap.get(o.merchant_id);
      return {
        id: o.id,
        tracking_code: o.tracking_code,
        status: o.status,
        customer_name:
          o.customer_name || o.external_customer_name || "Client à vérifier",
        customer_phone:
          o.customer_phone || o.external_customer_phone || "Téléphone à vérifier",
        address_text:
          o.delivery_landmark || o.external_address_text || "Adresse à compléter",
        cod_amount_xaf: o.cod_amount_xaf,
        external_amount_original: o.external_amount_original,
        external_currency: o.external_currency,
        needs_verification: o.needs_verification,
        confirmation_mode: o.confirmation_mode,
        merchant_name: merchant?.full_name ?? "Commerçant",
        store_name: store?.name ?? "Boutique",
        created_at: o.created_at,
      };
    }),
    deliveries: deliveries.map((d) => {
      const ord = orderById.get(d.order_id);
      const courier = profileMap.get(d.courier_id);
      return {
        id: d.id,
        order_id: d.order_id,
        tracking_code: ord?.tracking_code ?? "Commande",
        order_status: ord?.status ?? null,
        customer_name:
          ord?.customer_name || ord?.external_customer_name || "Client",
        customer_phone:
          ord?.customer_phone || ord?.external_customer_phone || "—",
        courier_name: courier?.full_name ?? "Livreur",
        courier_phone: courier?.phone ?? "—",
        fee_status: d.fee_status,
        proposed_fee_xaf: d.proposed_fee_xaf,
        approved_fee_xaf: d.approved_fee_xaf,
        collection_method: d.collection_method,
        cash_collected_xaf: d.cash_collected_xaf,
        delivered_at: d.delivered_at,
        created_at: d.created_at,
      };
    }),
  };

  return (
    <AppShell context={context} activePath="/direction">
      <DirectionDashboard
        reviewer={context.profile}
        metrics={metrics}
        kycItems={kycItems}
        details={details}
      />
    </AppShell>
  );
}
