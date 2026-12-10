"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Banknote,
  Bell,
  Boxes,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  Eye,
  Headphones,
  Mail,
  MapPin,
  Package,
  Phone,
  Search,
  ShieldCheck,
  Store,
  Truck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { UserRole } from "@/lib/auth/roles";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type { Database, OrderStatus } from "@/types/database.types";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type StoreRow = Database["public"]["Tables"]["stores"]["Row"];
type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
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

export type AdminKpiModalType =
  | "today_orders"
  | "delivered"
  | "revenue"
  | "active_users"
  | null;

export interface AdminPermissionsFlags {
  canKyc: boolean;
  canPayments: boolean;
  canWarehouse: boolean;
  canDispatch: boolean;
  canApproveFees: boolean;
  canViewProofs: boolean;
  canCash: boolean;
  canZones: boolean;
}

export interface AdminOperationalQueues {
  pendingKycCount: number;
  pendingPaymentsCount: number;
  warehousePrepCount: number;
  warehouseReadyCount: number;
  totalStockUnits: number;
  openWarehouseIncidents: number;
  unassignedCloserCount: number;
  unassignedCourierReadyCount: number;
  pendingFeeDecisionsCount: number;
  totalProofsCount: number;
  unreconciledCashTotal: number;
  openDisputesCount: number;
  activeZonesCount: number;
}

export interface AdminDashboardData {
  adminName: string;
  nowDateLabel: string;
  nowTimeLabel: string;
  todayIsoPrefix: string;
  orders: OrderRow[];
  deliveries: Pick<
    DeliveryRow,
    "id" | "order_id" | "delivered_at" | "created_at" | "cash_collected_xaf"
  >[];
  stores: Pick<
    StoreRow,
    "id" | "merchant_id" | "name" | "city" | "district" | "phone"
  >[];
  profiles: ProfileSummary[];
  notifications: NotificationRow[];
  permissions: AdminPermissionsFlags;
  queues: AdminOperationalQueues;
}

const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string }
> = {
  new: { label: "Reçue", badgeClass: "bg-slate-100 text-slate-700" },
  pending_confirmation: {
    label: "À confirmer",
    badgeClass: "bg-[#FFF3CC] text-[#92400E]",
  },
  confirmed: {
    label: "Confirmée",
    badgeClass: "bg-amber-100 text-amber-800",
  },
  preparing: {
    label: "Préparation",
    badgeClass: "bg-purple-100 text-purple-800",
  },
  ready_for_pickup: {
    label: "Assignée",
    badgeClass: "bg-amber-100 text-amber-800",
  },
  picked_up: {
    label: "En cours",
    badgeClass: "bg-blue-100 text-[#1D63DC]",
  },
  in_transit: {
    label: "En cours",
    badgeClass: "bg-blue-100 text-[#1D63DC]",
  },
  delivered: {
    label: "Livrée",
    badgeClass: "bg-emerald-100 text-emerald-800",
  },
  delivery_failed: {
    label: "Échec",
    badgeClass: "bg-red-100 text-red-800",
  },
  returned_to_warehouse: {
    label: "Retournée",
    badgeClass: "bg-red-100 text-red-800",
  },
  returned_to_merchant: {
    label: "Retournée",
    badgeClass: "bg-red-100 text-red-800",
  },
  canceled: { label: "Annulée", badgeClass: "bg-slate-100 text-slate-600" },
  refunded: {
    label: "Remboursée",
    badgeClass: "bg-slate-100 text-slate-600",
  },
};

const DAY_NAMES_FR = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

function toNdjamenaDayKey(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Ndjamena",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  return `${year}-${month}-${day}`;
}

function isMerchantProfileRole(role: UserRole): boolean {
  return (
    role === "merchant_standard" ||
    role === "merchant_pro" ||
    role === "merchant_pro_max"
  );
}

export function AdminDashboardView({ data }: { data: AdminDashboardData }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<OrderRow | null>(null);
  const [activeKpiModal, setActiveKpiModal] = useState<AdminKpiModalType>(null);
  const [kpiSearch, setKpiSearch] = useState("");

  const storeNamesById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of data.stores) {
      map.set(s.id, s.name);
    }
    return map;
  }, [data.stores]);

  const metrics = useMemo(() => {
    const todayOrders = data.orders.filter(
      (o) => toNdjamenaDayKey(o.created_at) === data.todayIsoPrefix
    );
    const deliveredOrders = data.orders.filter((o) => o.status === "delivered");
    const inProgressOrders = data.orders.filter((o) =>
      [
        "confirmed",
        "preparing",
        "ready_for_pickup",
        "picked_up",
        "in_transit",
      ].includes(o.status)
    );
    const revenueXaf = deliveredOrders.reduce(
      (sum, o) => sum + (o.cod_amount_xaf ?? 0),
      0
    );
    const activeProfiles = data.profiles.filter(
      (p) => p.account_status === "approved"
    );
    const pendingProfiles = data.profiles.filter(
      (p) => p.account_status === "pending_review"
    );

    const deliveryRatePct =
      data.orders.length > 0
        ? Math.round((deliveredOrders.length / data.orders.length) * 100)
        : 0;

    return {
      todayOrdersCount: todayOrders.length,
      totalOrdersCount: data.orders.length,
      deliveredCount: deliveredOrders.length,
      inProgressCount: inProgressOrders.length,
      revenueXaf,
      deliveryRatePct,
      activeUsersCount: activeProfiles.length,
      pendingUsersCount: pendingProfiles.length,
      totalUsersCount: data.profiles.length,
    };
  }, [data.orders, data.profiles, data.todayIsoPrefix]);

  // Graphique 7 derniers jours : Commandes vs Livraisons (fuseau Africa/Ndjamena)
  const weeklySeries = useMemo(() => {
    const days: { key: string; label: string; orders: number; deliveries: number }[] =
      [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86400_000);
      const key = toNdjamenaDayKey(d.toISOString());
      const weekday = new Date(
        d.toLocaleString("en-US", { timeZone: "Africa/Ndjamena" })
      ).getDay();
      days.push({
        key,
        label: DAY_NAMES_FR[weekday] ?? "",
        orders: 0,
        deliveries: 0,
      });
    }

    const byKey = new Map(days.map((day) => [day.key, day]));
    for (const o of data.orders) {
      const k = toNdjamenaDayKey(o.created_at);
      const bucket = byKey.get(k);
      if (bucket) bucket.orders += 1;
    }
    for (const del of data.deliveries) {
      const refDate = del.delivered_at ?? del.created_at;
      const k = toNdjamenaDayKey(refDate);
      const bucket = byKey.get(k);
      if (bucket && del.delivered_at) bucket.deliveries += 1;
    }

    const maxVal = Math.max(
      10,
      ...days.map((d) => Math.max(d.orders, d.deliveries))
    );
    const roundedMax = Math.ceil(maxVal / 5) * 5;
    return { days, maxVal: roundedMax };
  }, [data.orders, data.deliveries]);

  // Répartition réelle des profils
  const profileBreakdown = useMemo(() => {
    const total = data.profiles.length;
    let merchants = 0;
    let couriers = 0;
    let closers = 0;
    let admins = 0;
    let others = 0;

    for (const p of data.profiles) {
      if (isMerchantProfileRole(p.role)) merchants += 1;
      else if (p.role === "courier") couriers += 1;
      else if (p.role === "closer") closers += 1;
      else if (p.role === "admin") admins += 1;
      else others += 1;
    }

    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
    return {
      total,
      segments: [
        {
          label: "Commerçants",
          count: merchants,
          pct: pct(merchants),
          color: "#1D63DC",
        },
        {
          label: "Livreurs",
          count: couriers,
          pct: pct(couriers),
          color: "#16A34A",
        },
        {
          label: "Closers",
          count: closers,
          pct: pct(closers),
          color: "#F59E0B",
        },
        {
          label: "Administrateurs",
          count: admins,
          pct: pct(admins),
          color: "#7C3AED",
        },
        {
          label: "Autres",
          count: others,
          pct: pct(others),
          color: "#94A3B8",
        },
      ],
    };
  }, [data.profiles]);

  const filteredRecentOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = !q
      ? data.orders
      : data.orders.filter((o) => {
          const storeName = (
            storeNamesById.get(o.store_id) ?? ""
          ).toLowerCase();
          return (
            o.tracking_code.toLowerCase().includes(q) ||
            (o.customer_name ?? "").toLowerCase().includes(q) ||
            (o.customer_phone ?? "").toLowerCase().includes(q) ||
            storeName.includes(q)
          );
        });
    return list.slice(0, 8);
  }, [data.orders, searchQuery, storeNamesById]);

  const recentActivities = useMemo(() => {
    const events: Array<{
      id: string;
      kind: "delivered" | "order" | "user" | "notif";
      title: string;
      subtitle: string;
      createdAt: string;
    }> = [];

    for (const notif of data.notifications.slice(0, 4)) {
      events.push({
        id: `n-${notif.id}`,
        kind: "notif",
        title: notif.title,
        subtitle: notif.body,
        createdAt: notif.created_at,
      });
    }

    for (const o of data.orders.slice(0, 6)) {
      const custName = o.customer_name || "Client";
      if (o.status === "delivered") {
        events.push({
          id: `od-${o.id}`,
          kind: "delivered",
          title: `Livraison confirmée — ${o.tracking_code}`,
          subtitle: custName,
          createdAt: o.updated_at ?? o.created_at,
        });
      } else {
        events.push({
          id: `on-${o.id}`,
          kind: "order",
          title: `Commande ${o.tracking_code} (${ORDER_STATUS_META[o.status].label})`,
          subtitle: `${custName} • ${o.cod_amount_xaf != null ? formatFcfa(o.cod_amount_xaf) : "Montant à vérifier"}`,
          createdAt: o.created_at,
        });
      }
    }

    for (const p of data.profiles
      .filter((pr) => pr.account_status === "pending_review")
      .slice(0, 3)) {
      events.push({
        id: `p-${p.id}`,
        kind: "user",
        title: `Nouveau dossier en attente — ${p.full_name}`,
        subtitle: "Vérification KYC requise",
        createdAt: p.created_at,
      });
    }

    return events
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .slice(0, 5);
  }, [data.notifications, data.orders, data.profiles]);

  const unreadNotificationsCount = useMemo(
    () => data.notifications.filter((n) => !n.is_read).length,
    [data.notifications]
  );

  // Coordonnées SVG pour les 2 courbes (Commandes & Livraisons)
  const chartGeometry = useMemo(() => {
    const w = 520;
    const h = 165;
    const padX = 28;
    const padY = 16;
    const plotW = w - padX * 2;
    const plotH = h - padY * 2;
    const count = weeklySeries.days.length;

    const toCoords = (values: number[]) =>
      values.map((val, idx) => {
        const x =
          count > 1 ? padX + (idx / (count - 1)) * plotW : padX + plotW / 2;
        const y = padY + plotH - (val / weeklySeries.maxVal) * plotH;
        return { x, y, val };
      });

    const ordersPts = toCoords(weeklySeries.days.map((d) => d.orders));
    const deliveriesPts = toCoords(weeklySeries.days.map((d) => d.deliveries));

    const toLine = (pts: { x: number; y: number }[]) =>
      pts
        .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
        .join(" ");

    const toArea = (pts: { x: number; y: number }[]) =>
      pts.length > 0
        ? `${toLine(pts)} L ${pts[pts.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
        : "";

    return {
      w,
      h,
      padX,
      padY,
      plotH,
      ordersPts,
      deliveriesPts,
      ordersLine: toLine(ordersPts),
      ordersArea: toArea(ordersPts),
      deliveriesLine: toLine(deliveriesPts),
      deliveriesArea: toArea(deliveriesPts),
    };
  }, [weeklySeries]);

  // Donut SVG (rayon 40, circonférence ≈ 251.3)
  const donutArcs = useMemo(() => {
    const radius = 40;
    const circumference = 2 * Math.PI * radius;
    const total = profileBreakdown.total;
    if (total === 0) return [];
    let offset = 0;
    return profileBreakdown.segments
      .filter((s) => s.count > 0)
      .map((seg) => {
        const len = (seg.count / total) * circumference;
        const item = {
          ...seg,
          dashArray: `${len.toFixed(2)} ${(circumference - len).toFixed(2)}`,
          dashOffset: (-offset).toFixed(2),
        };
        offset += len;
        return item;
      });
  }, [profileBreakdown]);

  const { permissions, queues } = data;
  const hasAnyPermission =
    permissions.canKyc ||
    permissions.canPayments ||
    permissions.canWarehouse ||
    permissions.canDispatch ||
    permissions.canApproveFees ||
    permissions.canViewProofs ||
    permissions.canCash ||
    permissions.canZones;

  const ordersSeeAllHref = permissions.canDispatch
    ? "/admin/dispatch"
    : permissions.canWarehouse
      ? "/admin/commandes-a-verifier"
      : "#commandes-recentes";

  return (
    <div className="space-y-5">
      {/* Barre supérieure recherche / notifications / zone */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher une commande, un client..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#1D63DC] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-3">
          <a
            href="#activites-recentes"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#071124] transition hover:bg-slate-100"
            aria-label="Voir les notifications et activités récentes"
          >
            <Bell className="h-4 w-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                {unreadNotificationsCount}
              </span>
            )}
          </a>

          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#071124]">
            <span
              className="inline-flex h-3.5 w-5 overflow-hidden rounded-[2px] border border-slate-200"
              aria-hidden="true"
            >
              <span className="h-full w-1/3 bg-[#002664]" />
              <span className="h-full w-1/3 bg-[#FECB00]" />
              <span className="h-full w-1/3 bg-[#C60C30]" />
            </span>
            <span>N&apos;Djamena</span>
          </div>
        </div>
      </div>

      {/* Bannière Hero Administrateur */}
      <section className="relative overflow-hidden rounded-3xl bg-[#071124] px-6 py-6 text-white shadow-md sm:px-8 sm:py-7">
        <div className="pointer-events-none absolute inset-y-0 right-0 w-full opacity-45 sm:w-2/3 sm:opacity-75">
          <Image
            src="/images/hero-livret-express.jpg"
            alt="Opérations LIVRET EXPRESS au Tchad"
            fill
            sizes="(max-width: 768px) 100vw, 700px"
            className="object-cover object-right"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#071124] via-[#071124]/85 to-transparent" />
        </div>

        <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Bonjour <span className="text-[#F5B700]">Admin</span> 👋
            </h1>
            <p className="mt-1.5 text-sm text-slate-200 sm:text-base">
              Voici un aperçu de votre activité aujourd&apos;hui ({data.adminName}).
            </p>
          </div>

          <div className="shrink-0 rounded-2xl border border-white/15 bg-white/95 px-4 py-3 text-[#071124] shadow-lg backdrop-blur">
            <p className="text-xs font-bold capitalize text-[#071124]">
              {data.nowDateLabel}
            </p>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                <Clock className="h-3.5 w-3.5 text-[#1D63DC]" />
                {data.nowTimeLabel}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                En ligne
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Alerte si aucune permission n'est encore activée */}
      {!hasAnyPermission && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 shadow-sm">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">Permissions granulaires en attente</p>
              <p className="mt-0.5 text-xs text-amber-800">
                Aucune permission opérationnelle (KYC, Entrepôt, Dispatch, Caisse,
                Zones) n&apos;est encore attribuée à votre compte par la Direction.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 4 cartes KPI principales (cliquables pour inspecter les détails & coordonnées) */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setKpiSearch("");
            setActiveKpiModal("today_orders");
          }}
          className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-400 hover:shadow-md"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1D63DC] text-white shadow-sm">
              <Package className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                Commandes du jour
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-[#071124]">
                {metrics.todayOrdersCount}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#1D63DC]">
                {metrics.totalOrdersCount} au total
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-[#1D63DC]" />
        </button>

        <button
          type="button"
          onClick={() => {
            setKpiSearch("");
            setActiveKpiModal("delivered");
          }}
          className="group flex items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4 text-left shadow-sm transition hover:border-emerald-400 hover:shadow-md"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#16A34A] text-white shadow-sm">
              <Truck className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                Livraisons réussies
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-[#071124]">
                {metrics.deliveredCount}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#16A34A]">
                Taux de réussite : {metrics.deliveryRatePct}%
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-[#16A34A]" />
        </button>

        <button
          type="button"
          onClick={() => {
            setKpiSearch("");
            setActiveKpiModal("revenue");
          }}
          className="group flex items-center justify-between gap-3 rounded-2xl border border-amber-100 bg-amber-50/40 p-4 text-left shadow-sm transition hover:border-amber-400 hover:shadow-md"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F59E0B] text-white shadow-sm">
              <Coins className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                Chiffre d&apos;affaires
              </p>
              <p className="mt-0.5 truncate text-xl font-extrabold text-[#071124]">
                {formatFcfa(metrics.revenueXaf)}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-amber-700">
                {metrics.inProgressCount} commande(s) en cours
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-amber-600" />
        </button>

        <button
          type="button"
          onClick={() => {
            setKpiSearch("");
            setActiveKpiModal("active_users");
          }}
          className="group flex items-center justify-between gap-3 rounded-2xl border border-purple-100 bg-purple-50/40 p-4 text-left shadow-sm transition hover:border-purple-400 hover:shadow-md"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#7C3AED] text-white shadow-sm">
              <Users className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">
                Utilisateurs actifs
              </p>
              <p className="mt-0.5 text-2xl font-extrabold text-[#071124]">
                {metrics.activeUsersCount}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-[#7C3AED]">
                {metrics.pendingUsersCount} dossier(s) en attente
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:text-[#7C3AED]" />
        </button>
      </section>

      {/* Ligne analytique : Évolution des activités + Répartition par profil */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Courbe 7 jours */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#1D63DC]" />
              <h2 className="text-sm font-extrabold text-[#071124]">
                Évolution des activités (7 derniers jours)
              </h2>
            </div>

            <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1D63DC]" />
                Commandes
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
                Livraisons
              </span>
            </div>
          </div>

          <div className="mt-4">
            <svg
              viewBox={`0 0 ${chartGeometry.w} ${chartGeometry.h + 24}`}
              className="h-48 w-full overflow-visible"
              role="img"
              aria-label="Évolution hebdomadaire des commandes et livraisons"
            >
              <defs>
                <linearGradient id="admOrdersGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1D63DC" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#1D63DC" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="admDeliveriesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#16A34A" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#16A34A" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y =
                  chartGeometry.padY +
                  chartGeometry.plotH -
                  ratio * chartGeometry.plotH;
                const tickVal = Math.round(weeklySeries.maxVal * ratio);
                return (
                  <g key={ratio}>
                    <line
                      x1={chartGeometry.padX}
                      x2={chartGeometry.w - chartGeometry.padX}
                      y1={y}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray={ratio === 0 ? undefined : "3 3"}
                    />
                    <text
                      x={chartGeometry.padX - 6}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px]"
                    >
                      {tickVal}
                    </text>
                  </g>
                );
              })}

              {chartGeometry.ordersArea && (
                <path
                  d={chartGeometry.ordersArea}
                  fill="url(#admOrdersGrad)"
                />
              )}
              {chartGeometry.deliveriesArea && (
                <path
                  d={chartGeometry.deliveriesArea}
                  fill="url(#admDeliveriesGrad)"
                />
              )}

              <path
                d={chartGeometry.ordersLine}
                fill="none"
                stroke="#1D63DC"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={chartGeometry.deliveriesLine}
                fill="none"
                stroke="#16A34A"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {chartGeometry.ordersPts.map((pt, i) => (
                <circle
                  key={`o-${i}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="4"
                  fill="#1D63DC"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                >
                  <title>{`${weeklySeries.days[i]?.label ?? ""}: ${pt.val} commande(s)`}</title>
                </circle>
              ))}

              {chartGeometry.deliveriesPts.map((pt, i) => (
                <circle
                  key={`d-${i}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="4"
                  fill="#16A34A"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                >
                  <title>{`${weeklySeries.days[i]?.label ?? ""}: ${pt.val} livraison(s)`}</title>
                </circle>
              ))}

              {weeklySeries.days.map((day, i) => {
                const pt = chartGeometry.ordersPts[i];
                if (!pt) return null;
                return (
                  <text
                    key={day.key}
                    x={pt.x}
                    y={chartGeometry.h + 10}
                    textAnchor="middle"
                    className="fill-slate-500 text-[11px] font-medium"
                  >
                    {day.label}
                  </text>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Répartition par profil (Donut) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <h2 className="text-sm font-extrabold text-[#071124]">
            Répartition par profil
          </h2>

          <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative h-36 w-36 shrink-0">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="14"
                />
                {donutArcs.map((arc) => (
                  <circle
                    key={arc.label}
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke={arc.color}
                    strokeWidth="14"
                    strokeDasharray={arc.dashArray}
                    strokeDashoffset={arc.dashOffset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-extrabold text-[#071124]">
                  {profileBreakdown.total}
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Utilisateurs
                </span>
              </div>
            </div>

            <div className="w-full flex-1 space-y-2 text-xs">
              {profileBreakdown.segments.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    {seg.label}
                  </span>
                  <span className="font-bold text-[#071124]">
                    {seg.pct}%{" "}
                    <span className="font-normal text-slate-400">
                      ({seg.count})
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Ligne basse : Commandes récentes + Activités récentes */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Commandes récentes */}
        <div
          id="commandes-recentes"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#071124]">
              Commandes récentes
            </h2>
            {ordersSeeAllHref.startsWith("/") ? (
              <Link
                href={ordersSeeAllHref}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] hover:underline"
              >
                Voir tout
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>

          {filteredRecentOrders.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Aucune commande trouvée pour ce filtre.
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-2 pr-3 font-semibold">#</th>
                    <th className="pb-2 pr-3 font-semibold">Client</th>
                    <th className="pb-2 pr-3 font-semibold">Boutique</th>
                    <th className="pb-2 pr-3 font-semibold">Statut</th>
                    <th className="pb-2 pr-3 font-semibold">Montant</th>
                    <th className="pb-2 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecentOrders.map((order) => {
                    const meta = ORDER_STATUS_META[order.status];
                    const storeName =
                      storeNamesById.get(order.store_id) ?? "Boutique";
                    return (
                      <tr key={order.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3 font-bold text-[#071124] whitespace-nowrap">
                          {order.tracking_code}
                          {order.needs_verification && (
                            <span
                              title="Commande à vérifier"
                              className="ml-1.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                            >
                              À vérifier
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-slate-700">
                          {order.customer_name || "Client non renseigné"}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">
                          {storeName}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#071124] whitespace-nowrap">
                          {order.cod_amount_xaf != null
                            ? formatFcfa(order.cod_amount_xaf)
                            : "À vérifier"}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(order)}
                            aria-label={`Inspecter la commande ${order.tracking_code}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-[#1D63DC] transition hover:bg-blue-100"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Activités récentes */}
        <div
          id="activites-recentes"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#071124]">
              Activités récentes
            </h2>
            {permissions.canKyc && (
              <Link
                href="/admin/kyc"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] hover:underline"
              >
                Dossiers KYC
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>

          {recentActivities.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Aucune activité récente enregistrée.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {recentActivities.map((item) => {
                const iconConfig =
                  item.kind === "delivered"
                    ? {
                        bg: "bg-emerald-100 text-[#16A34A]",
                        Icon: CheckCircle2,
                      }
                    : item.kind === "user"
                      ? { bg: "bg-purple-100 text-[#7C3AED]", Icon: UserPlus }
                      : item.kind === "notif"
                        ? { bg: "bg-amber-100 text-amber-700", Icon: Bell }
                        : { bg: "bg-blue-100 text-[#1D63DC]", Icon: Truck };
                const IconComp = iconConfig.Icon;
                return (
                  <div
                    key={item.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-2.5"
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${iconConfig.bg}`}
                    >
                      <IconComp className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#071124]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {item.subtitle} • {formatNdjamenaDate(item.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Accès opérationnels selon vos permissions granulaires */}
      {hasAnyPermission && (
        <section className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">
            Modules autorisés selon vos permissions
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {permissions.canKyc && (
              <Link
                href="/admin/kyc"
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#1D63DC]"
              >
                <div className="flex items-center gap-3">
                  <ShieldCheck className="h-5 w-5 text-[#1D63DC]" />
                  <div>
                    <p className="text-sm font-bold text-[#071124]">
                      Validation KYC
                    </p>
                    <p className="text-xs text-slate-500">
                      {queues.pendingKycCount} en attente
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            )}

            {permissions.canPayments && (
              <Link
                href="/admin/paiements"
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#1D63DC]"
              >
                <div className="flex items-center gap-3">
                  <CreditCard className="h-5 w-5 text-amber-600" />
                  <div>
                    <p className="text-sm font-bold text-[#071124]">
                      Paiements locaux
                    </p>
                    <p className="text-xs text-slate-500">
                      {queues.pendingPaymentsCount} à vérifier
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            )}

            {permissions.canWarehouse && (
              <Link
                href="/admin/entrepot"
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#1D63DC]"
              >
                <div className="flex items-center gap-3">
                  <Boxes className="h-5 w-5 text-[#16A34A]" />
                  <div>
                    <p className="text-sm font-bold text-[#071124]">
                      Entrepôt & Stocks
                    </p>
                    <p className="text-xs text-slate-500">
                      {queues.warehousePrepCount} à prép. •{" "}
                      {queues.totalStockUnits} unités
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            )}

            {(permissions.canDispatch || permissions.canWarehouse) && (
              <Link
                href="/admin/commandes-a-verifier"
                className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm transition hover:border-[#1D63DC]"
              >
                <div className="flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  <div>
                    <p className="text-sm font-bold text-[#071124]">
                      Commandes à vérifier
                    </p>
                    <p className="text-xs text-slate-600">
                      {
                        data.orders.filter((o) => o.needs_verification)
                          .length
                      }{" "}
                      importée(s)
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            )}

            {permissions.canDispatch && (
              <Link
                href="/admin/dispatch"
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#1D63DC]"
              >
                <div className="flex items-center gap-3">
                  <Headphones className="h-5 w-5 text-[#1D63DC]" />
                  <div>
                    <p className="text-sm font-bold text-[#071124]">
                      Dispatch Closers
                    </p>
                    <p className="text-xs text-slate-500">
                      {queues.unassignedCloserCount} non assignée(s)
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            )}

            {(permissions.canDispatch ||
              permissions.canApproveFees ||
              permissions.canViewProofs) && (
              <Link
                href="/admin/dispatch-livreurs"
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#1D63DC]"
              >
                <div className="flex items-center gap-3">
                  {permissions.canApproveFees ? (
                    <Banknote className="h-5 w-5 text-[#16A34A]" />
                  ) : permissions.canViewProofs ? (
                    <Camera className="h-5 w-5 text-[#1D63DC]" />
                  ) : (
                    <Truck className="h-5 w-5 text-[#1D63DC]" />
                  )}
                  <div>
                    <p className="text-sm font-bold text-[#071124]">
                      Livraisons & Preuves
                    </p>
                    <p className="text-xs text-slate-500">
                      {queues.unassignedCourierReadyCount} prête(s) •{" "}
                      {queues.pendingFeeDecisionsCount} tarif(s)
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            )}

            {permissions.canCash && (
              <Link
                href="/admin/caisse"
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#1D63DC]"
              >
                <div className="flex items-center gap-3">
                  <Wallet className="h-5 w-5 text-[#16A34A]" />
                  <div>
                    <p className="text-sm font-bold text-[#071124]">
                      Caisse & Réconciliation
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatFcfa(queues.unreconciledCashTotal)} •{" "}
                      {queues.openDisputesCount} litige(s)
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            )}

            {permissions.canZones && (
              <Link
                href="/admin/zones"
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#1D63DC]"
              >
                <div className="flex items-center gap-3">
                  <MapPin className="h-5 w-5 text-[#7C3AED]" />
                  <div>
                    <p className="text-sm font-bold text-[#071124]">
                      Zones géographiques
                    </p>
                    <p className="text-xs text-slate-500">
                      {queues.activeZonesCount} zone(s) active(s)
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Link>
            )}
          </div>
        </section>
      )}

      {/* Modale d'inspection d'une commande */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-detail-title"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#1D63DC]">
                  Fiche commande
                </p>
                <h3
                  id="order-detail-title"
                  className="text-lg font-extrabold text-[#071124]"
                >
                  {selectedOrder.tracking_code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Fermer la fiche"
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3.5 text-xs">
                <div>
                  <span className="text-slate-500">Client</span>
                  <p className="font-bold text-[#071124]">
                    {selectedOrder.customer_name || "Non renseigné"}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Téléphone</span>
                  <p className="font-bold text-[#071124]">
                    {selectedOrder.customer_phone || "Non renseigné"}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Boutique</span>
                  <p className="font-bold text-[#071124]">
                    {storeNamesById.get(selectedOrder.store_id) ?? "Boutique"}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Montant COD</span>
                  <p className="font-bold text-[#071124]">
                    {selectedOrder.cod_amount_xaf != null
                      ? formatFcfa(selectedOrder.cod_amount_xaf)
                      : "À vérifier"}
                  </p>
                </div>
              </div>

              {selectedOrder.delivery_landmark && (
                <div className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-slate-500">
                    Point de repère :
                  </span>{" "}
                  <span className="text-[#071124]">
                    {selectedOrder.delivery_landmark}
                  </span>
                </div>
              )}

              {selectedOrder.needs_verification && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <p className="font-bold">Vérification requise</p>
                  <p className="mt-0.5">
                    {selectedOrder.verification_reasons.join(" • ") ||
                      "Données importées à compléter."}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Fermer
              </button>
              {selectedOrder.needs_verification &&
              (permissions.canDispatch || permissions.canWarehouse) ? (
                <Link
                  href="/admin/commandes-a-verifier"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B700] px-4 py-2 text-xs font-extrabold text-[#071124] hover:brightness-95"
                >
                  Vérifier la commande
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : permissions.canDispatch ? (
                <Link
                  href="/admin/dispatch"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D63DC] px-4 py-2 text-xs font-extrabold text-white hover:brightness-95"
                >
                  Ouvrir le dispatch
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      )}
      {/* Modal détail KPI (Coordonnées utilisateurs, commandes et livraisons) */}
      {activeKpiModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
        >
          <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 bg-[#071124] px-5 py-4 text-white">
              <div>
                <h3 className="text-base font-extrabold">
                  {activeKpiModal === "today_orders" && "Commandes récentes"}
                  {activeKpiModal === "delivered" && "Livraisons réussies"}
                  {activeKpiModal === "revenue" &&
                    "Détail du chiffre d'affaires (commandes livrées)"}
                  {activeKpiModal === "active_users" &&
                    "Partenaires & Utilisateurs (coordonnées)"}
                </h3>
                <p className="text-xs text-slate-300">
                  Consultez les coordonnées et statuts enregistrés.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveKpiModal(null)}
                aria-label="Fermer"
                className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-slate-100 bg-slate-50 px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={kpiSearch}
                  onChange={(e) => setKpiSearch(e.target.value)}
                  placeholder="Filtrer par nom, téléphone, e-mail, code..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#071124]"
                />
              </div>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
              {activeKpiModal === "active_users" ? (
                data.profiles
                  .filter((p) => {
                    const q = kpiSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      p.full_name.toLowerCase().includes(q) ||
                      p.phone.toLowerCase().includes(q) ||
                      p.email.toLowerCase().includes(q) ||
                      (p.city ?? "").toLowerCase().includes(q) ||
                      (p.district ?? "").toLowerCase().includes(q)
                    );
                  })
                  .map((p) => {
                    const merchantStores = data.stores.filter(
                      (s) => s.merchant_id === p.id
                    );
                    return (
                      <div
                        key={p.id}
                        className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-[#071124]">
                              {p.full_name}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                              {p.role}
                            </span>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              p.account_status === "approved"
                                ? "bg-emerald-100 text-emerald-800"
                                : p.account_status === "pending_review"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-red-100 text-red-800"
                            }`}
                          >
                            {p.account_status === "approved"
                              ? "Actif"
                              : p.account_status === "pending_review"
                                ? "En attente"
                                : "Suspendu / Refusé"}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                          <a
                            href={`tel:${p.phone}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#1D63DC] hover:underline"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            {p.phone}
                          </a>
                          <a
                            href={`mailto:${p.email}`}
                            className="inline-flex items-center gap-1 hover:underline"
                          >
                            <Mail className="h-3.5 w-3.5 text-slate-400" />
                            {p.email}
                          </a>
                          {(p.city || p.district) && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-slate-400" />
                              {[p.city, p.district].filter(Boolean).join(" — ")}
                            </span>
                          )}
                        </div>
                        {merchantStores.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {merchantStores.map((st) => (
                              <span
                                key={st.id}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                              >
                                <Store className="h-3 w-3 text-[#1D63DC]" />
                                {st.name} ({st.district})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })
              ) : (
                data.orders
                  .filter((o) => {
                    if (
                      activeKpiModal === "delivered" ||
                      activeKpiModal === "revenue"
                    ) {
                      if (o.status !== "delivered") return false;
                    }
                    const q = kpiSearch.trim().toLowerCase();
                    if (!q) return true;
                    const cust = (
                      o.customer_name ||
                      o.external_customer_name ||
                      ""
                    ).toLowerCase();
                    const phone = (
                      o.customer_phone ||
                      o.external_customer_phone ||
                      ""
                    ).toLowerCase();
                    return (
                      o.tracking_code.toLowerCase().includes(q) ||
                      cust.includes(q) ||
                      phone.includes(q)
                    );
                  })
                  .slice(0, 50)
                  .map((o) => (
                    <div
                      key={o.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-[#1D63DC]">
                          {o.tracking_code}
                        </span>
                        <p className="mt-1 font-bold text-slate-900">
                          {o.customer_name ||
                            o.external_customer_name ||
                            "Client à vérifier"}{" "}
                          •{" "}
                          {o.customer_phone ||
                            o.external_customer_phone ||
                            "Téléphone à vérifier"}
                        </p>
                        <p className="mt-0.5 text-slate-500">
                          {o.store_id
                            ? storeNamesById.get(o.store_id) ?? "Boutique"
                            : "Boutique externe"}{" "}
                          • {formatNdjamenaDate(o.created_at)}
                        </p>
                      </div>
                      <p className="text-sm font-extrabold text-[#071124]">
                        {o.cod_amount_xaf !== null
                          ? formatFcfa(o.cod_amount_xaf)
                          : "À vérifier"}
                      </p>
                    </div>
                  ))
              )}
            </div>

            <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setActiveKpiModal(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
