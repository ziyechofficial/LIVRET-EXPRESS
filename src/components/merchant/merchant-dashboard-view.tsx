"use client";

import { useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  BarChart3,
  Bell,
  Boxes,
  Check,
  CheckCircle2,
  Coins,
  Crown,
  Layers,
  Lock,
  Package,
  Plug,
  Plus,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Store,
  TrendingUp,
  Truck,
  Warehouse,
  Zap,
} from "lucide-react";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type { Database, OrderStatus } from "@/types/database.types";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type StoreRow = Database["public"]["Tables"]["stores"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];
type StoreIntegrationRow =
  Database["public"]["Tables"]["store_integrations"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];
type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];

export interface MerchantDashboardData {
  merchantName: string;
  subscription: SubscriptionRow;
  plan: PlanRow | null;
  orders: OrderRow[];
  stores: StoreRow[];
  zones: GeoZoneRow[];
  notifications: NotificationRow[];
  integrations: StoreIntegrationRow[];
  productStockRows: Array<{
    product: ProductRow;
    storeQty: number;
    warehouseAvailable: number;
  }>;
  stockSummary?: {
    totalUnits: number;
    outOfStockCount: number;
    lowStockAlertCount: number;
    activeWarehousesCount: number;
  };
  allowsInventory: boolean;
  allowsIntegrations: boolean;
  allowsMultiWarehouse: boolean;
}

const STATUS_BADGE: Record<OrderStatus, { label: string; classes: string }> = {
  new: { label: "Reçue", classes: "bg-slate-100 text-slate-700" },
  pending_confirmation: {
    label: "À confirmer",
    classes: "bg-[#FFF3CC] text-[#071124]",
  },
  confirmed: { label: "Confirmée", classes: "bg-[#FFF3CC] text-[#071124]" },
  preparing: {
    label: "Préparée",
    classes: "bg-purple-100 text-purple-800",
  },
  ready_for_pickup: {
    label: "Prête",
    classes: "bg-purple-100 text-purple-800",
  },
  picked_up: { label: "Récupérée", classes: "bg-blue-100 text-[#1D63DC]" },
  in_transit: { label: "En livraison", classes: "bg-blue-100 text-[#1D63DC]" },
  delivered: { label: "Livrée", classes: "bg-emerald-100 text-emerald-800" },
  delivery_failed: {
    label: "Échec livraison",
    classes: "bg-red-100 text-red-800",
  },
  returned_to_warehouse: {
    label: "Retournée entrepôt",
    classes: "bg-red-100 text-red-800",
  },
  returned_to_merchant: {
    label: "Retournée boutique",
    classes: "bg-red-100 text-red-800",
  },
  canceled: { label: "Annulée", classes: "bg-slate-100 text-slate-600" },
  refunded: { label: "Remboursée", classes: "bg-slate-100 text-slate-600" },
};

const DAY_NAMES_FR = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

function getOrderStepLevel(status: OrderStatus): {
  completedSteps: number;
  isError: boolean;
} {
  switch (status) {
    case "new":
    case "pending_confirmation":
      return { completedSteps: 1, isError: false };
    case "confirmed":
      return { completedSteps: 2, isError: false };
    case "preparing":
    case "ready_for_pickup":
      return { completedSteps: 3, isError: false };
    case "picked_up":
    case "in_transit":
      return { completedSteps: 4, isError: false };
    case "delivered":
      return { completedSteps: 5, isError: false };
    case "delivery_failed":
    case "returned_to_warehouse":
    case "returned_to_merchant":
    case "canceled":
    case "refunded":
      return { completedSteps: 2, isError: true };
  }
}

function OrderMilestoneBar({ status }: { status: OrderStatus }) {
  const { completedSteps, isError } = getOrderStepLevel(status);
  const nodes = [1, 2, 3, 4, 5];

  return (
    <div
      className="flex min-w-[118px] items-center"
      title={`Progression : ${STATUS_BADGE[status].label}`}
    >
      {nodes.map((node, idx) => {
        const done = node <= completedSteps;
        const isCurrent = node === completedSteps;
        const dotColor = isError && isCurrent
          ? "bg-red-600 text-white"
          : done
            ? node === 5
              ? "bg-[#16A34A] text-white"
              : isCurrent && node === 4
                ? "bg-[#1D63DC] text-white"
                : isCurrent && node === 3
                  ? "bg-purple-600 text-white"
                  : "bg-[#16A34A] text-white"
            : "bg-slate-200 text-slate-400";

        return (
          <div key={node} className="flex flex-1 items-center last:flex-none">
            <span
              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${dotColor}`}
            >
              {done && !isError ? "✓" : isError && isCurrent ? "!" : ""}
            </span>
            {idx < 4 && (
              <span
                className={`h-[2px] flex-1 ${
                  node < completedSteps ? "bg-[#16A34A]" : "bg-slate-200"
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function buildLast7DaysSeries(orders: OrderRow[]): {
  points: Array<{ label: string; count: number }>;
  total7d: number;
} {
  const now = new Date();
  const days: Array<{ key: string; label: string; count: number }> = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - offset);
    const key = d.toISOString().slice(0, 10);
    days.push({
      key,
      label: DAY_NAMES_FR[d.getDay()],
      count: 0,
    });
  }

  const byDate = new Map(days.map((d) => [d.key, d]));
  let total7d = 0;

  for (const order of orders) {
    const dayKey = new Date(order.created_at).toISOString().slice(0, 10);
    const bucket = byDate.get(dayKey);
    if (bucket) {
      bucket.count += 1;
      total7d += 1;
    }
  }

  return {
    points: days.map(({ label, count }) => ({ label, count })),
    total7d,
  };
}

const MONTH_SHORT_FR = [
  "Jan",
  "Fév",
  "Mar",
  "Avr",
  "Mai",
  "Juin",
  "Juil",
  "Aoû",
  "Sep",
  "Oct",
  "Nov",
  "Déc",
];

function buildLast30DaysSeries(orders: OrderRow[]): {
  points: Array<{ label: string; count: number }>;
  total30d: number;
} {
  const now = new Date();
  const buckets: Array<{ startKey: string; endKey: string; label: string; count: number }> =
    [];

  // 6 tranches de 5 jours couvrant les 30 derniers jours
  for (let i = 5; i >= 0; i -= 1) {
    const endDate = new Date(now);
    endDate.setDate(now.getDate() - i * 5);
    const startDate = new Date(endDate);
    startDate.setDate(endDate.getDate() - 4);
    const startKey = startDate.toISOString().slice(0, 10);
    const endKey = endDate.toISOString().slice(0, 10);
    const label = `${endDate.getDate()} ${MONTH_SHORT_FR[endDate.getMonth()] ?? ""}`;
    buckets.push({ startKey, endKey, label, count: 0 });
  }

  let total30d = 0;
  for (const order of orders) {
    const dayKey = new Date(order.created_at).toISOString().slice(0, 10);
    const bucket = buckets.find(
      (b) => dayKey >= b.startKey && dayKey <= b.endKey
    );
    if (bucket) {
      bucket.count += 1;
      total30d += 1;
    }
  }

  return {
    points: buckets.map(({ label, count }) => ({ label, count })),
    total30d,
  };
}

function buildLineChartGeometry(series: Array<{ label: string; count: number }>) {
  const width = 360;
  const height = 112;
  const padX = 14;
  const padY = 14;
  const maxVal = Math.max(1, ...series.map((s) => s.count));
  const stepX =
    series.length > 1 ? (width - padX * 2) / (series.length - 1) : 0;

  const dots = series.map((pt, idx) => {
    const x = Math.round(padX + idx * stepX);
    const y = Math.round(
      height - padY - (pt.count / maxVal) * (height - padY * 2)
    );
    return { x, y, label: pt.label, count: pt.count };
  });

  const polyline = dots.map((d) => `${d.x},${d.y}`).join(" ");
  const areaPath =
    dots.length > 0
      ? `M ${dots[0].x},${height - padY} ` +
        dots.map((d) => `L ${d.x},${d.y}`).join(" ") +
        ` L ${dots[dots.length - 1].x},${height - padY} Z`
      : "";

  return { polyline, areaPath, dots, maxVal };
}

export function MerchantDashboardView({
  merchantName,
  subscription,
  plan,
  orders,
  stores,
  zones,
  notifications,
  integrations,
  productStockRows,
  stockSummary,
  allowsInventory,
  allowsIntegrations,
  allowsMultiWarehouse,
}: MerchantDashboardData) {
  const zoneMap = useMemo(() => new Map(zones.map((z) => [z.id, z])), [zones]);

  const isProTier =
    plan?.code === "pro" ||
    plan?.code === "pro_max" ||
    allowsIntegrations ||
    allowsInventory;
  const isProMaxTier = plan?.code === "pro_max" || allowsMultiWarehouse;

  const isGrace = subscription.status === "grace_period";
  const isLockedOrCanceled =
    subscription.status === "past_due_locked" ||
    subscription.status === "canceled";
  const daysRemaining =
    subscription.status === "active" && subscription.current_period_end
      ? Math.ceil(
          (new Date(subscription.current_period_end).getTime() - Date.now()) /
            86400_000
        )
      : null;
  const showRenewalReminder = daysRemaining !== null && daysRemaining <= 7;

  const totalCount = orders.length;
  const confirmedCount = orders.filter((o) =>
    [
      "confirmed",
      "preparing",
      "ready_for_pickup",
      "picked_up",
      "in_transit",
      "delivered",
    ].includes(o.status)
  ).length;
  const inPreparationCount = orders.filter((o) =>
    [
      "new",
      "pending_confirmation",
      "confirmed",
      "preparing",
      "ready_for_pickup",
    ].includes(o.status)
  ).length;
  const preparingStageCount = orders.filter((o) =>
    ["preparing", "ready_for_pickup"].includes(o.status)
  ).length;
  const confirmedOnlyStageCount = orders.filter(
    (o) => o.status === "confirmed"
  ).length;
  const inDeliveryCount = orders.filter((o) =>
    ["picked_up", "in_transit"].includes(o.status)
  ).length;
  const deliveredCount = orders.filter((o) => o.status === "delivered").length;
  const returnsCount = orders.filter((o) =>
    [
      "delivery_failed",
      "returned_to_warehouse",
      "returned_to_merchant",
    ].includes(o.status)
  ).length;
  const confirmedOnlyOrPrepCount = Math.max(
    0,
    confirmedCount - deliveredCount - inDeliveryCount
  );

  const deliveredRevenueXaf = orders
    .filter((o) => o.status === "delivered")
    .reduce((sum, o) => sum + (o.cod_amount_xaf ?? 0), 0);
  const averageOrderValueXaf =
    deliveredCount > 0 ? Math.round(deliveredRevenueXaf / deliveredCount) : 0;
  const deliveryRatePct =
    totalCount > 0 ? ((deliveredCount / totalCount) * 100).toFixed(1) : "0.0";
  const returnRatePct =
    totalCount > 0 ? ((returnsCount / totalCount) * 100).toFixed(1) : "0.0";

  const orderCountByStore = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of orders) {
      map.set(o.store_id, (map.get(o.store_id) ?? 0) + 1);
    }
    return map;
  }, [orders]);

  const pctOfTotal = (val: number) =>
    totalCount > 0 ? Math.round((val / totalCount) * 100) : 0;

  const { points: series7d, total7d } = useMemo(
    () => buildLast7DaysSeries(orders),
    [orders]
  );
  const { points: series30d, total30d } = useMemo(
    () => buildLast30DaysSeries(orders),
    [orders]
  );
  const activeSeries = isProMaxTier ? series30d : series7d;
  const activeSeriesTotal = isProMaxTier ? total30d : total7d;
  const lineChart = useMemo(
    () => buildLineChartGeometry(activeSeries),
    [activeSeries]
  );

  // Donut SVG proportions
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const segDelivered =
    totalCount > 0 ? (deliveredCount / totalCount) * circumference : 0;
  const segInDelivery =
    totalCount > 0 ? (inDeliveryCount / totalCount) * circumference : 0;
  const segPreparing =
    totalCount > 0 ? (preparingStageCount / totalCount) * circumference : 0;
  const segConfirmedOnly =
    totalCount > 0
      ? ((isProMaxTier ? confirmedOnlyStageCount : confirmedOnlyOrPrepCount) /
          totalCount) *
        circumference
      : 0;
  const segReturns =
    totalCount > 0 ? (returnsCount / totalCount) * circumference : 0;

  const unreadNotifications = notifications.filter((n) => !n.is_read).length;
  const recentOrders = orders.slice(0, 6);
  const primaryStore = stores[0] ?? null;

  const shopifyConnected = integrations.some(
    (i) => i.provider === "shopify" && i.status === "connected"
  );
  const youcanConnected = integrations.some(
    (i) => i.provider === "youcan" && i.status === "connected"
  );

  const heroSubtitle = isProMaxTier
    ? "Gérez vos boutiques illimitées, vos entrepôts, vos emballages et vos intégrations en temps réel."
    : isProTier
      ? "Gérez jusqu'à 3 boutiques, importez vos commandes et suivez vos livraisons en temps réel."
      : "Gérez vos commandes et développez vos ventes en toute simplicité.";

  return (
    <div className="space-y-6">
      {/* Alertes d'abonnement (grâce / verrouillage lecture seule) */}
      {isGrace && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Abonnement en délai de grâce — Nouvelles commandes et imports
              suspendus
            </p>
            <p className="mt-0.5 text-xs">
              Vos données historiques restent accessibles et les commandes déjà en
              cours continuent d’être traitées.{" "}
              <Link href="/abonnement/paiement" className="font-bold underline">
                Régulariser mon paiement
              </Link>
            </p>
          </div>
        </div>
      )}

      {isLockedOrCanceled && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="font-semibold">
              Accès en lecture seule sur votre historique
            </p>
            <p className="mt-0.5 text-xs">
              Votre abonnement n’est plus actif ({subscription.status}). Vous
              conservez l’accès en lecture seule à vos anciennes commandes et
              relevés.{" "}
              <Link href="/abonnement/paiement" className="font-bold underline">
                Renouveler mon abonnement
              </Link>
            </p>
          </div>
        </div>
      )}

      {showRenewalReminder && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">
                Rappel d&apos;échéance d&apos;abonnement (
                {Math.max(0, daysRemaining ?? 0)} jour(s) restant(s))
              </p>
              <p className="mt-0.5">
                Pensez à renouveler votre formule ({plan?.name ?? "Standard"})
                avant la fin de période pour éviter le passage en délai de
                grâce.
              </p>
            </div>
          </div>
          <Link
            href="/abonnement/paiement"
            className="rounded-xl bg-[#F5B700] px-3.5 py-2 text-xs font-extrabold text-[#071124]"
          >
            Renouveler maintenant
          </Link>
        </div>
      )}

      {/* Barre supérieure du tableau de bord */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-extrabold text-[#0B1B36] sm:text-xl">
            {isProMaxTier && (
              <Crown className="h-5 w-5 shrink-0 text-[#F5B700]" />
            )}
            <span>
              Tableau de bord – Commerçant ({plan?.name ?? "Standard"})
            </span>
          </h1>
          <p className="text-xs text-slate-600">
            Bienvenue sur votre espace LIVRET EXPRESS, {merchantName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="#notifications"
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#0B1B36] transition hover:bg-slate-100"
            title="Notifications récentes"
          >
            <Bell className="h-4 w-4" />
            {unreadNotifications > 0 && (
              <span className="absolute -right-1 -top-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white">
                {unreadNotifications}
              </span>
            )}
          </Link>

          <Link
            href="/commercant/boutiques"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-[#0B1B36] transition hover:bg-slate-100"
          >
            <Store className="h-4 w-4 text-[#1D63DC]" />
            <span>
              {primaryStore ? primaryStore.name : "Configurer ma boutique"}
            </span>
          </Link>
        </div>
      </div>

      {/* Bannière Hero bleu nuit + camion LIVRET EXPRESS + drapeau du Tchad */}
      <section className="relative overflow-hidden rounded-3xl bg-[#061328] p-6 text-white shadow-md sm:p-7">
        <div className="pointer-events-none absolute inset-0">
          <Image
            src="/images/hero-livret-express.jpg"
            alt="Flotte LIVRET EXPRESS"
            fill
            sizes="(max-width: 1024px) 100vw, 1100px"
            className="object-cover object-right opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#061328] via-[#061328]/90 to-[#061328]/30" />
        </div>

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl space-y-2.5">
            <p className="text-xl font-black italic tracking-tight sm:text-2xl">
              <span className="text-white">LIVRET </span>
              <span className="text-[#F5B700]">EXPRESS</span>
            </p>
            <p className="text-sm font-medium leading-relaxed text-slate-100">
              {heroSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href="/commercant/commandes"
                className="inline-flex items-center gap-2 rounded-full bg-[#F5B700] px-5 py-2.5 text-xs font-extrabold text-[#071124] shadow-sm transition hover:bg-[#ffca28]"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                Créer une commande
              </Link>
              {allowsIntegrations && (
                <Link
                  href="/commercant/integrations"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20"
                >
                  <Plug className="h-3.5 w-3.5 text-[#F5B700]" />
                  Shopify &amp; YouCan
                </Link>
              )}
              {subscription.current_period_end && (
                <span className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-medium text-slate-200">
                  Échéance :{" "}
                  {formatNdjamenaDate(subscription.current_period_end)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              aria-label="Tchad"
              className="inline-flex h-6 w-9 shrink-0 overflow-hidden rounded border border-white/30 shadow-sm"
            >
              <span className="h-full w-1/3 bg-[#002664]" />
              <span className="h-full w-1/3 bg-[#FECB00]" />
              <span className="h-full w-1/3 bg-[#C60C30]" />
            </div>
            {isProMaxTier && (
              <div className="flex flex-col items-center rounded-2xl border border-[#F5B700]/60 bg-[#071124]/90 px-3.5 py-2 text-center shadow-lg">
                <Crown className="h-4 w-4 text-[#F5B700]" />
                <span className="mt-0.5 text-xs font-black text-[#F5B700]">
                  PRO MAX
                </span>
                <span className="text-[10px] font-semibold text-slate-200">
                  Boutiques illimitées
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Cartes KPI : 6 cartes sur PRO MAX, 5 cartes sur PRO, 3 cartes sur Standard */}
      {isProMaxTier ? (
        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-white">
                <ShoppingCart className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-[#0B1B36]">
                  {totalCount}
                </p>
                <p className="truncate text-[11px] font-semibold text-slate-600">
                  Commandes reçues
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#16A34A] text-white">
                <Check className="h-5 w-5 stroke-[3]" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-[#0B1B36]">
                  {confirmedCount}
                </p>
                <p className="truncate text-[11px] font-semibold text-slate-600">
                  Confirmées
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5B700] text-[#071124]">
                <Package className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-[#0B1B36]">
                  {preparingStageCount}
                </p>
                <p className="truncate text-[11px] font-semibold text-slate-600">
                  En préparation
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D63DC] text-white">
                <Truck className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-[#0B1B36]">
                  {inDeliveryCount}
                </p>
                <p className="truncate text-[11px] font-semibold text-slate-600">
                  En livraison
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-[#0B1B36]">
                  {deliveredCount}
                </p>
                <p className="truncate text-[11px] font-semibold text-slate-600">
                  Livrées
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
                <RotateCcw className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-[#0B1B36]">
                  {returnsCount}
                </p>
                <p className="truncate text-[11px] font-semibold text-slate-600">
                  Retours / Échecs
                </p>
              </div>
            </div>
          </div>
        </section>
      ) : isProTier ? (
        <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-white">
                <ShoppingCart className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-black text-[#0B1B36]">
                  {totalCount}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  Commandes reçues
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#16A34A] text-white">
                <Check className="h-5 w-5 stroke-[3]" />
              </span>
              <div>
                <p className="text-2xl font-black text-[#0B1B36]">
                  {confirmedCount}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  Confirmées
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5B700] text-[#071124]">
                <Package className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-black text-[#0B1B36]">
                  {inDeliveryCount}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  En livraison
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1D63DC] text-white">
                <Truck className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-black text-[#0B1B36]">
                  {deliveredCount}
                </p>
                <p className="text-xs font-semibold text-slate-600">Livrées</p>
              </div>
            </div>
          </div>

          <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:col-span-1">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
                <RotateCcw className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-black text-[#0B1B36]">
                  {returnsCount}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  Retours / Échecs
                </p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-3">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3.5">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-purple-600 text-white shadow-sm">
                <ShoppingCart className="h-6 w-6" />
              </span>
              <div>
                <p className="text-3xl font-black text-[#0B1B36]">
                  {totalCount}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  Commandes reçues
                </p>
              </div>
            </div>
            <span className="rounded-full bg-purple-50 px-2.5 py-1 text-[11px] font-bold text-purple-700">
              {inPreparationCount} en attente / prép.
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3.5">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#16A34A] text-white shadow-sm">
                <Check className="h-6 w-6 stroke-[3]" />
              </span>
              <div>
                <p className="text-3xl font-black text-[#0B1B36]">
                  {confirmedCount}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  Commandes confirmées
                </p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              {inDeliveryCount} en livraison
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3.5">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1D63DC] text-white shadow-sm">
                <Package className="h-6 w-6" />
              </span>
              <div>
                <p className="text-3xl font-black text-[#0B1B36]">
                  {deliveredCount}
                </p>
                <p className="text-xs font-semibold text-slate-600">
                  Commandes livrées
                </p>
              </div>
            </div>
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#1D63DC]">
              {returnsCount} retour(s) / échec(s)
            </span>
          </div>
        </section>
      )}

      {/* Ligne Graphiques : 3 colonnes sur PRO (avec Mes boutiques (X/3)) ou 2 colonnes sur Standard */}
      <section id="rapports" className="grid gap-5 lg:grid-cols-12">
        <div
          className={`rounded-3xl border border-slate-200 bg-white p-5 shadow-sm ${
            isProTier ? "lg:col-span-5" : "lg:col-span-7"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#071124]" />
              <h2 className="text-sm font-extrabold text-[#0B1B36]">
                Évolution des commandes{" "}
                <span className="font-normal text-slate-500">
                  ({isProMaxTier ? "30 derniers jours" : "7 derniers jours"})
                </span>
              </h2>
            </div>

            <span className="rounded-xl bg-[#071124] px-3 py-1 text-xs font-extrabold text-white">
              {activeSeriesTotal} commande{activeSeriesTotal > 1 ? "s" : ""}
            </span>
          </div>

          <div className="mt-4">
            <svg
              viewBox="0 0 360 112"
              className="h-32 w-full overflow-visible"
              role="img"
              aria-label="Évolution des commandes"
            >
              <defs>
                <linearGradient
                  id="merchantOrdersArea"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor="#1D63DC" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#1D63DC" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {lineChart.areaPath && (
                <path d={lineChart.areaPath} fill="url(#merchantOrdersArea)" />
              )}
              {lineChart.polyline && (
                <polyline
                  fill="none"
                  stroke="#1D63DC"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={lineChart.polyline}
                />
              )}
              {lineChart.dots.map((dot) => (
                <circle
                  key={dot.label}
                  cx={dot.x}
                  cy={dot.y}
                  r="4"
                  fill="#ffffff"
                  stroke="#1D63DC"
                  strokeWidth="2.5"
                />
              ))}
            </svg>
            <div className="mt-1.5 flex justify-between px-1 text-[11px] font-medium text-slate-500">
              {activeSeries.map((item) => (
                <span key={item.label}>
                  {item.label} ({item.count})
                </span>
              ))}
            </div>
          </div>
        </div>

        <div
          className={`rounded-3xl border border-slate-200 bg-white p-5 shadow-sm ${
            isProTier ? "lg:col-span-4" : "lg:col-span-5"
          }`}
        >
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1B36]">
            <Layers className="h-4 w-4 text-[#071124]" />
            Répartition des commandes
          </h2>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-4 sm:justify-start">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 104 104">
                <circle
                  cx="52"
                  cy="52"
                  r={radius}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="12"
                />
                {segDelivered > 0 && (
                  <circle
                    cx="52"
                    cy="52"
                    r={radius}
                    fill="none"
                    stroke="#16A34A"
                    strokeWidth="12"
                    strokeDasharray={`${segDelivered} ${circumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {segInDelivery > 0 && (
                  <circle
                    cx="52"
                    cy="52"
                    r={radius}
                    fill="none"
                    stroke="#1D63DC"
                    strokeWidth="12"
                    strokeDasharray={`${segInDelivery} ${circumference}`}
                    strokeDashoffset={-segDelivered}
                  />
                )}
                {isProMaxTier && segPreparing > 0 && (
                  <circle
                    cx="52"
                    cy="52"
                    r={radius}
                    fill="none"
                    stroke="#7C3AED"
                    strokeWidth="12"
                    strokeDasharray={`${segPreparing} ${circumference}`}
                    strokeDashoffset={-(segDelivered + segInDelivery)}
                  />
                )}
                {segConfirmedOnly > 0 && (
                  <circle
                    cx="52"
                    cy="52"
                    r={radius}
                    fill="none"
                    stroke="#F5B700"
                    strokeWidth="12"
                    strokeDasharray={`${segConfirmedOnly} ${circumference}`}
                    strokeDashoffset={
                      -(
                        segDelivered +
                        segInDelivery +
                        (isProMaxTier ? segPreparing : 0)
                      )
                    }
                  />
                )}
                {segReturns > 0 && (
                  <circle
                    cx="52"
                    cy="52"
                    r={radius}
                    fill="none"
                    stroke="#DC2626"
                    strokeWidth="12"
                    strokeDasharray={`${segReturns} ${circumference}`}
                    strokeDashoffset={
                      -(
                        segDelivered +
                        segInDelivery +
                        (isProMaxTier ? segPreparing : 0) +
                        segConfirmedOnly
                      )
                    }
                  />
                )}
              </svg>
              <div className="absolute text-center">
                <p className="text-lg font-black text-[#0B1B36]">{totalCount}</p>
                <p className="text-[10px] font-medium text-slate-500">
                  commandes
                </p>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
                <span className="text-slate-600">Livrées</span>
                <span className="font-extrabold text-[#0B1B36]">
                  {deliveredCount} ({pctOfTotal(deliveredCount)}%)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1D63DC]" />
                <span className="text-slate-600">En livraison</span>
                <span className="font-extrabold text-[#0B1B36]">
                  {inDeliveryCount} ({pctOfTotal(inDeliveryCount)}%)
                </span>
              </div>
              {isProMaxTier && (
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-purple-600" />
                  <span className="text-slate-600">En préparation</span>
                  <span className="font-extrabold text-[#0B1B36]">
                    {preparingStageCount} ({pctOfTotal(preparingStageCount)}%)
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#F5B700]" />
                <span className="text-slate-600">
                  {isProMaxTier ? "Confirmées" : "Confirmées / Prép."}
                </span>
                <span className="font-extrabold text-[#0B1B36]">
                  {isProMaxTier
                    ? `${confirmedOnlyStageCount} (${pctOfTotal(confirmedOnlyStageCount)}%)`
                    : `${confirmedOnlyOrPrepCount} (${pctOfTotal(confirmedOnlyOrPrepCount)}%)`}
                </span>
              </div>
              {isProTier && (
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
                  <span className="text-slate-600">Retours / Échecs</span>
                  <span className="font-extrabold text-[#0B1B36]">
                    {returnsCount} ({pctOfTotal(returnsCount)}%)
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mes boutiques (∞ sur PRO MAX, X/3 sur PRO) */}
        {isProTier && (
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#0B1B36]">
                <Store className="h-4 w-4 text-[#071124]" />
                {isProMaxTier
                  ? "Mes boutiques (∞)"
                  : `Mes boutiques (${stores.length}${plan?.max_stores ? `/${plan.max_stores}` : ""})`}
              </h2>
              <Link
                href="/commercant/boutiques"
                className="text-xs font-bold text-[#1D63DC] hover:underline"
              >
                {isProMaxTier ? "Voir tout →" : "Gérer"}
              </Link>
            </div>

            {stores.length === 0 ? (
              <div className="mt-3 rounded-2xl bg-[#F3F5F8] p-4 text-center text-xs text-slate-600">
                <p>Aucune boutique active.</p>
                <Link
                  href="/commercant/boutiques"
                  className="mt-2 inline-block font-bold text-[#1D63DC] hover:underline"
                >
                  + Ajouter une boutique
                </Link>
              </div>
            ) : (
              <>
                <ul className="mt-3 space-y-2 text-xs">
                  {stores.slice(0, 3).map((store) => {
                    const storeCmdCount = orderCountByStore.get(store.id) ?? 0;
                    return (
                      <li
                        key={store.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#F3F5F8] px-3 py-2.5"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600">
                            <Store className="h-3.5 w-3.5" />
                          </span>
                          <span className="truncate font-bold text-[#0B1B36]">
                            {store.name}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            Active
                          </span>
                          {isProMaxTier && (
                            <span className="font-bold text-slate-600">
                              {storeCmdCount} cmd
                            </span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {isProMaxTier && (
                  <Link
                    href="/commercant/boutiques"
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1B36] transition hover:border-[#1D63DC] hover:bg-blue-50/40"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#1D63DC]" />
                    Ajouter une boutique
                  </Link>
                )}
              </>
            )}
          </div>
        )}
      </section>

      {/* Dernières commandes (+ Stocks & Entrepôts + Performance globale sur PRO MAX, sinon Notifications récentes) */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div
          className={`space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm ${
            isProMaxTier ? "lg:col-span-6" : "lg:col-span-8"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#0B1B36]">
              Dernières commandes
            </h2>
            <Link
              href="/commercant/commandes"
              className="text-xs font-bold text-[#1D63DC] hover:underline"
            >
              Voir tout →
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F3F5F8] p-6 text-center">
              <p className="text-sm font-bold text-[#0B1B36]">
                Aucune commande enregistrée pour le moment
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {allowsIntegrations
                  ? "Créez une commande manuelle ou connectez Shopify / YouCan pour importer vos commandes."
                  : "Configurez votre boutique puis créez votre première commande."}
              </p>
              <Link
                href="/commercant/commandes"
                className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#F5B700] px-5 py-2 text-xs font-extrabold text-[#071124]"
              >
                <Plus className="h-3.5 w-3.5" />
                Créer une commande
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-2 pr-3">N° Commande</th>
                    <th className="py-2 pr-3">Client</th>
                    <th className="py-2 pr-3">Montant</th>
                    <th className="py-2 pr-3">Quartier</th>
                    {isProTier && <th className="py-2 pr-3">Statut &amp; Suivi</th>}
                    <th className="py-2 pr-3">Statut</th>
                    {!isProTier && <th className="py-2 text-right">Date</th>}
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((order) => {
                    const zone = order.zone_id
                      ? zoneMap.get(order.zone_id)
                      : null;
                    const badge = STATUS_BADGE[order.status];
                    return (
                      <tr
                        key={order.id}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <td className="py-2.5 pr-3">
                          <span className="inline-block rounded-lg bg-blue-50 px-2 py-1 font-mono font-bold text-[#1D63DC]">
                            {order.tracking_code}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-[#0B1B36]">
                          {order.customer_name ||
                            order.external_customer_name ||
                            "Client externe"}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#0B1B36]">
                          {order.cod_amount_xaf !== null
                            ? formatFcfa(order.cod_amount_xaf)
                            : order.external_amount_original !== null
                              ? `${order.external_amount_original} ${order.external_currency || ""}`.trim()
                              : "À vérifier"}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">
                          {order.needs_verification || !zone ? (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                              {zone ? "À vérifier" : "Zone à vérifier"}
                            </span>
                          ) : (
                            zone.district
                          )}
                        </td>
                        {isProTier && (
                          <td className="py-2.5 pr-3">
                            <OrderMilestoneBar status={order.status} />
                          </td>
                        )}
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        {!isProTier && (
                          <td className="py-2.5 text-right text-slate-500">
                            {formatNdjamenaDate(order.created_at)}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {isProMaxTier ? (
          <>
            {/* Stocks & Entrepôts (PRO MAX) */}
            <div
              id="entrepots"
              className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#0B1B36]">
                  <Warehouse className="h-4 w-4 text-[#071124]" />
                  Stocks &amp; Entrepôts
                </h2>
                <Link
                  href="/commercant/produits"
                  className="text-xs font-bold text-[#1D63DC] hover:underline"
                >
                  Voir tout →
                </Link>
              </div>

              <ul className="space-y-2.5 text-xs">
                <li className="flex items-center justify-between rounded-xl bg-[#F3F5F8] px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <Boxes className="h-4 w-4 text-[#1D63DC]" />
                    Stock total
                  </span>
                  <span className="font-extrabold text-[#0B1B36]">
                    {stockSummary?.totalUnits ?? 0} unités
                  </span>
                </li>
                <li className="flex items-center justify-between rounded-xl bg-[#F3F5F8] px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <AlertTriangle className="h-4 w-4 text-red-600" />
                    Produits en rupture
                  </span>
                  <span className="font-extrabold text-red-600">
                    {stockSummary?.outOfStockCount ?? 0}
                  </span>
                </li>
                <li className="flex items-center justify-between rounded-xl bg-[#F3F5F8] px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <Warehouse className="h-4 w-4 text-[#071124]" />
                    Entrepôts actifs
                  </span>
                  <span className="font-extrabold text-[#0B1B36]">
                    {stockSummary?.activeWarehousesCount ?? 0}
                  </span>
                </li>
                <li className="flex items-center justify-between rounded-xl bg-[#F3F5F8] px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    Produits en alerte
                  </span>
                  <span className="font-extrabold text-amber-600">
                    {stockSummary?.lowStockAlertCount ?? 0}
                  </span>
                </li>
              </ul>
            </div>

            {/* Performance globale (PRO MAX) */}
            <div
              id="performance"
              className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-3"
            >
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[#0B1B36]">
                <BarChart3 className="h-4 w-4 text-[#071124]" />
                Performance globale
              </h2>

              <ul className="space-y-2.5 text-xs">
                <li className="flex items-center justify-between rounded-xl bg-emerald-50/70 px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <Coins className="h-4 w-4 text-[#16A34A]" />
                    Chiffre d&apos;affaires
                  </span>
                  <span className="font-extrabold text-[#0B1B36]">
                    {formatFcfa(deliveredRevenueXaf)}
                  </span>
                </li>
                <li className="flex items-center justify-between rounded-xl bg-[#F3F5F8] px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <TrendingUp className="h-4 w-4 text-[#16A34A]" />
                    Panier moyen livré
                  </span>
                  <span className="font-extrabold text-[#0B1B36]">
                    {formatFcfa(averageOrderValueXaf)}
                  </span>
                </li>
                <li className="flex items-center justify-between rounded-xl bg-blue-50/70 px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <CheckCircle2 className="h-4 w-4 text-[#1D63DC]" />
                    Taux de livraison
                  </span>
                  <span className="font-extrabold text-[#1D63DC]">
                    {deliveryRatePct} %
                  </span>
                </li>
                <li className="flex items-center justify-between rounded-xl bg-red-50/60 px-3 py-2">
                  <span className="flex items-center gap-2 font-medium text-slate-600">
                    <RotateCcw className="h-4 w-4 text-red-600" />
                    Taux de retour
                  </span>
                  <span className="font-extrabold text-red-600">
                    {returnRatePct} %
                  </span>
                </li>
              </ul>
            </div>
          </>
        ) : (
          /* Notifications récentes (Standard / PRO) */
          <div
            id="notifications"
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0B1B36]">
                <Bell className="h-4 w-4 text-[#F5B700]" />
                Notifications récentes
              </h2>
              <Link
                href="/commercant/commandes"
                className="text-xs font-bold text-[#1D63DC] hover:underline"
              >
                Voir tout →
              </Link>
            </div>

            {notifications.length > 0 ? (
              <ul className="space-y-3 text-xs">
                {notifications.slice(0, 5).map((notif) => (
                  <li
                    key={notif.id}
                    className="flex items-start gap-2.5 rounded-2xl bg-[#F3F5F8] p-3"
                  >
                    <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[#16A34A]">
                      <CheckCircle2 className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-[#0B1B36]">{notif.title}</p>
                      <p className="mt-0.5 text-slate-600">{notif.body}</p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {formatNdjamenaDate(notif.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : recentOrders.length > 0 ? (
              <ul className="space-y-3 text-xs">
                {recentOrders.slice(0, 4).map((o) => (
                  <li
                    key={o.id}
                    className="flex items-start gap-2.5 rounded-2xl bg-[#F3F5F8] p-3"
                  >
                    <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[#1D63DC]">
                      <Package className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-[#0B1B36]">
                        {STATUS_BADGE[o.status].label}
                      </p>
                      <p className="mt-0.5 font-mono text-slate-600">
                        {o.tracking_code}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-slate-500">
                      {formatNdjamenaDate(o.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl bg-[#F3F5F8] p-4 text-center text-xs text-slate-600">
                Aucune notification reçue pour le moment.
                {plan?.notifications_level === "all_movements"
                  ? " Formule PRO : alertes à chaque étape de vos commandes."
                  : " Formule Standard : notifications sur commandes confirmées et livrées."}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Section dédiée PRO / PRO MAX : Intégrations e-commerce & Actions rapides */}
      {isProTier && (
        <section className="grid gap-5 lg:grid-cols-12">
          <div
            className={`rounded-3xl border border-slate-200 bg-white p-5 shadow-sm ${
              isProMaxTier ? "lg:col-span-5" : "lg:col-span-7"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0B1B36]">
                <Plug className="h-4 w-4 text-[#071124]" />
                Intégrations e-commerce
              </h2>
              <Link
                href="/commercant/integrations"
                className="text-xs font-bold text-[#1D63DC] hover:underline"
              >
                Configurer →
              </Link>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Link
                href="/commercant/integrations"
                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 transition hover:border-[#16A34A]"
              >
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#95BF47] text-white">
                  <ShoppingBag className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#0B1B36]">
                      Shopify
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        shopifyConnected
                          ? "bg-[#16A34A] text-white"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {shopifyConnected ? "Connecté" : "À connecter"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Importation automatique des commandes
                  </p>
                </div>
              </Link>

              <Link
                href="/commercant/integrations"
                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 transition hover:border-pink-400"
              >
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-pink-600 text-xs font-black text-white">
                  YC
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#0B1B36]">
                      YouCan
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        youcanConnected
                          ? "bg-[#16A34A] text-white"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {youcanConnected ? "Connecté" : "À connecter"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Synchronisation des commandes
                  </p>
                </div>
              </Link>
            </div>
          </div>

          <div
            className={`rounded-3xl border border-slate-200 bg-white p-5 shadow-sm ${
              isProMaxTier ? "lg:col-span-7" : "lg:col-span-5"
            }`}
          >
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0B1B36]">
              <Zap className="h-4 w-4 text-[#F5B700]" />
              Actions rapides
            </h2>

            {isProMaxTier ? (
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                <Link
                  href="/commercant/commandes?nouvelle=1"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1D63DC] px-2.5 py-2 text-center text-[11px] font-bold text-white shadow-sm transition hover:bg-[#1751b8]"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>Créer une commande</span>
                </Link>

                <Link
                  href="/commercant/produits"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-2.5 py-2 text-center text-[11px] font-bold text-white shadow-sm transition hover:bg-purple-700"
                >
                  <Boxes className="h-3.5 w-3.5 shrink-0" />
                  <span>Gérer les stocks</span>
                </Link>

                <Link
                  href="/commercant/produits"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#F5B700] px-2.5 py-2 text-center text-[11px] font-extrabold text-[#071124] shadow-sm transition hover:brightness-95"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5 shrink-0" />
                  <span>Entrée en stock</span>
                </Link>

                <Link
                  href="/commercant/produits"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-center text-[11px] font-bold text-[#0B1B36] transition hover:bg-slate-100"
                >
                  <ArrowUpFromLine className="h-3.5 w-3.5 shrink-0" />
                  <span>Sortie de stock</span>
                </Link>

                <Link
                  href="#rapports"
                  className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#071124] px-2.5 py-2 text-center text-[11px] font-bold text-white shadow-sm transition hover:bg-[#0d1f3f] sm:col-span-1"
                >
                  <BarChart3 className="h-3.5 w-3.5 shrink-0 text-[#F5B700]" />
                  <span>Rapport détaillé</span>
                </Link>
              </div>
            ) : (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                <Link
                  href="/commercant/commandes"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1D63DC] px-3 py-2 text-center text-xs font-bold text-white shadow-sm transition hover:bg-[#1751b8]"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span>Créer une commande</span>
                </Link>

                <Link
                  href="/commercant/produits"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3 py-2 text-center text-xs font-bold text-white shadow-sm transition hover:bg-purple-700"
                >
                  <Boxes className="h-4 w-4 shrink-0" />
                  <span>Gérer le stock</span>
                </Link>

                <Link
                  href="#rapports"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-center text-xs font-bold text-[#0B1B36] transition hover:bg-slate-200"
                >
                  <BarChart3 className="h-4 w-4 shrink-0" />
                  <span>Voir les rapports</span>
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Notifications récentes sur PRO MAX (liée au badge cloche #notifications) */}
      {isProMaxTier && (
        <section
          id="notifications"
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0B1B36]">
              <Bell className="h-4 w-4 text-[#F5B700]" />
              Notifications récentes (Suivi temps réel PRO MAX)
            </h2>
            <Link
              href="/commercant/commandes"
              className="text-xs font-bold text-[#1D63DC] hover:underline"
            >
              Voir tout →
            </Link>
          </div>
          {notifications.length > 0 ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {notifications.slice(0, 4).map((notif) => (
                <div
                  key={notif.id}
                  className="flex items-start gap-2.5 rounded-2xl bg-[#F3F5F8] p-3 text-xs"
                >
                  <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[#16A34A]">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-[#0B1B36]">
                      {notif.title}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-slate-600">
                      {notif.body}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {formatNdjamenaDate(notif.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-2xl bg-[#F3F5F8] p-4 text-center text-xs text-slate-600">
              Aucune notification reçue pour le moment. Formule PRO MAX :
              alertes en temps réel à chaque étape de vos commandes et stocks.
            </p>
          )}
        </section>
      )}

      {/* Boutiques (Standard), Stock & Détails de la formule */}
      <section className="grid gap-5 md:grid-cols-3">
        {!isProTier && (
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
                <Store className="h-4 w-4 text-[#1D63DC]" />
                Mes boutiques ({stores.length}
                {plan?.max_stores ? ` / ${plan.max_stores}` : ""})
              </h2>
              <Link
                href="/commercant/boutiques"
                className="text-xs font-bold text-[#1D63DC] hover:underline"
              >
                Gérer
              </Link>
            </div>
            {stores.length === 0 ? (
              <p className="mt-3 text-xs text-slate-600">
                Aucune boutique active pour le moment.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {stores.slice(0, 3).map((store) => (
                  <li
                    key={store.id}
                    className="rounded-2xl bg-[#F3F5F8] px-3 py-2"
                  >
                    <p className="font-semibold text-[#0B1B36]">{store.name}</p>
                    <p className="text-slate-600">
                      {store.city} — {store.district}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div
          className={`rounded-3xl border border-slate-200 bg-white p-5 shadow-sm ${
            isProTier ? "md:col-span-2" : ""
          }`}
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#0B1B36]">
              <Boxes className="h-4 w-4 text-[#1D63DC]" />
              État de mon stock
            </h2>
            {allowsInventory && (
              <Link
                href="/commercant/produits"
                className="text-xs font-bold text-[#1D63DC] hover:underline"
              >
                Catalogue
              </Link>
            )}
          </div>
          {!allowsInventory ? (
            <p className="mt-3 text-xs text-slate-600">
              La gestion de stock et catalogue produits est réservée aux forfaits{" "}
              <strong>PRO</strong> et <strong>PRO MAX</strong>.
            </p>
          ) : productStockRows.length === 0 ? (
            <p className="mt-3 text-xs text-slate-600">
              Aucun produit actif enregistré en stock pour le moment.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {productStockRows.map(
                ({ product, storeQty, warehouseAvailable }) => (
                  <li
                    key={product.id}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-[#F3F5F8] px-3 py-2"
                  >
                    <span className="font-medium text-slate-800">
                      {product.name}
                    </span>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#1D63DC]">
                      Boutique : {storeQty} • Entrepôt : {warehouseAvailable}
                    </span>
                  </li>
                )
              )}
            </ul>
          )}
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 text-xs text-slate-600 shadow-sm">
          <p className="font-bold text-[#0B1B36]">
            Capacités de votre formule ({plan?.name ?? "Standard"})
          </p>
          <ul className="mt-2.5 space-y-2">
            <li className="flex items-center gap-2">
              <Plug className="h-3.5 w-3.5 text-[#1D63DC]" />
              Shopify / YouCan :{" "}
              {allowsIntegrations ? (
                <Link
                  href="/commercant/integrations"
                  className="font-bold text-[#1D63DC] hover:underline"
                >
                  Gérer
                </Link>
              ) : (
                <strong>Forfait PRO requis</strong>
              )}
            </li>
            <li className="flex items-center gap-2">
              <Warehouse className="h-3.5 w-3.5 text-[#1D63DC]" />
              Multi-entrepôts &amp; emballages :{" "}
              <strong>
                {allowsMultiWarehouse ? "Inclus" : "Forfait PRO MAX"}
              </strong>
            </li>
            <li className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              Photos de preuve Livreurs : strictement privées.
            </li>
          </ul>
          <Link
            href="/abonnement/paiement"
            className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] hover:underline"
          >
            Voir mon abonnement
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
