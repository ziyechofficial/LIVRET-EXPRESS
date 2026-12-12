"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  ChevronRight,
  Coins,
  CreditCard,
  Crown,
  Headphones,
  KeyRound,
  Layers,
  LayoutGrid,
  Lock,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react";
import {
  KycReviewBoard,
  type ApplicationWithDetails,
} from "@/components/admin/kyc-review-board";
import {
  DirectionDetailModal,
  type DirectionDetailCategory,
  type DirectionDetailsPayload,
} from "@/components/direction/direction-detail-modal";
import type { Database } from "@/types/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type AccountingRuleRow = Database["public"]["Tables"]["accounting_rules"]["Row"];

export type DirectionTab =
  | "accueil"
  | "activite"
  | "services"
  | "finances"
  | "acces";

export interface DirectionMetrics {
  merchants: {
    total: number;
    approved: number;
    pending: number;
    suspended: number;
  };
  admins: {
    total: number;
    active: number;
    inactive: number;
  };
  couriers: {
    total: number;
    active: number;
    pending: number;
    suspended: number;
  };
  closers: {
    total: number;
    active: number;
    pending: number;
    inactive: number;
  };
  orders: {
    total: number;
    confirmed: number;
    inProgress: number;
    delivered: number;
    returnedOrFailed: number;
    needsVerification: number;
    deliveredRatePct: number;
    deliveredCodTotalXaf: number;
  };
  deliveries: {
    total: number;
    pendingFeeCount: number;
    unreconciledCashXaf: number;
  };
  warehouse: {
    activeCount: number;
    totalUnitsAvailable: number;
    outOfStockCount: number;
    openIncidentsCount: number;
  };
  subscriptions: {
    standardCount: number;
    proCount: number;
    proMaxCount: number;
    activeTotal: number;
    pendingPaymentsCount: number;
    confirmedRevenueXaf: number;
  };
  finances: {
    platformSubscriptionBalanceXaf: number;
    platformConfirmationBalanceXaf: number;
    platformDeliveryMarginXaf: number;
    platformTotalRevenueXaf: number;
    pendingPayoutsCount: number;
    openDisputesCount: number;
  };
  pendingRequests: {
    merchantsKyc: number;
    couriersKyc: number;
    closersKyc: number;
    payments: number;
    totalAlerts: number;
  };
  dailyOrders30d: Array<{
    label: string;
    count: number;
  }>;
  recentAudits: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
  }>;
  activeRule: AccountingRuleRow | null;
}

import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import { WORKSPACE_COMMON_TRANSLATIONS } from "@/lib/i18n/app-translations";
import { useAppLanguage } from "@/lib/i18n/translations";

interface DirectionDashboardProps {
  reviewer: ProfileRow;
  metrics: DirectionMetrics;
  kycItems: ApplicationWithDetails[];
  details: DirectionDetailsPayload;
}

function buildChartPoints(series: Array<{ label: string; count: number }>): {
  polyline: string;
  areaPath: string;
  dots: Array<{ x: number; y: number; label: string; count: number }>;
  maxVal: number;
} {
  const width = 320;
  const height = 96;
  const padX = 10;
  const padY = 12;
  const maxVal = Math.max(1, ...series.map((s) => s.count));
  const stepX =
    series.length > 1 ? (width - padX * 2) / (series.length - 1) : 0;

  const dots = series.map((pt, idx) => {
    const x = Math.round(padX + idx * stepX);
    const ratio = pt.count / maxVal;
    const y = Math.round(height - padY - ratio * (height - padY * 2));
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

export function DirectionDashboard({
  reviewer,
  metrics,
  kycItems,
  details,
}: DirectionDashboardProps) {
  const lang = useAppLanguage();
  const dashT = WORKSPACE_COMMON_TRANSLATIONS[lang].dashboards;
  const isRtl = lang === "ar";
  const [activeTab, setActiveTab] = useState<DirectionTab>("accueil");
  const [selectedDetail, setSelectedDetail] =
    useState<DirectionDetailCategory | null>(null);

  const chart = useMemo(
    () => buildChartPoints(metrics.dailyOrders30d),
    [metrics.dailyOrders30d]
  );

  const ringRadius = 36;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedPct = Math.max(0, Math.min(100, metrics.orders.deliveredRatePct));
  const ringDashOffset =
    ringCircumference - (clampedPct / 100) * ringCircumference;

  const totalAlertsBadge =
    metrics.pendingRequests.totalAlerts +
    metrics.warehouse.outOfStockCount +
    metrics.warehouse.openIncidentsCount +
    metrics.finances.openDisputesCount;

  const tabLabels = {
    fr: {
      accueil: "Accueil",
      activite: "Activité",
      services: "Services",
      finances: "Finances",
      acces: "Accès",
    },
    en: {
      accueil: "Home",
      activite: "Activity",
      services: "Services",
      finances: "Finances",
      acces: "Access",
    },
    ar: {
      accueil: "الرئيسية",
      activite: "النشاط",
      services: "الخدمات",
      finances: "المالية",
      acces: "الصلاحيات",
    },
  }[lang];

  const TAB_ITEMS: Array<{
    id: DirectionTab;
    label: string;
    icon: typeof LayoutGrid;
    badge?: number;
  }> = [
    { id: "accueil", label: tabLabels.accueil, icon: LayoutGrid },
    {
      id: "activite",
      label: tabLabels.activite,
      icon: Activity,
      badge:
        metrics.pendingRequests.merchantsKyc +
        metrics.pendingRequests.couriersKyc +
        metrics.pendingRequests.closersKyc,
    },
    { id: "services", label: tabLabels.services, icon: Layers },
    { id: "finances", label: tabLabels.finances, icon: Coins },
    {
      id: "acces",
      label: tabLabels.acces,
      icon: KeyRound,
      badge: metrics.pendingRequests.totalAlerts,
    },
  ];

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="space-y-5 pb-20 lg:pb-6">
      {/* En-tête bleu nuit fidèle à la maquette Direction */}
      <div className="overflow-hidden rounded-3xl border border-[#071124]/15 bg-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#071124] px-5 py-3.5 text-white sm:px-6">
          <div className="flex items-center gap-3">
            <Image
              src="/images/logo-livret-express.png"
              alt="LIVRET EXPRESS"
              width={148}
              height={46}
              priority
              className="h-8 w-auto object-contain sm:h-9"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveTab("activite")}
              title="Voir les demandes et alertes"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            >
              <Bell className="h-5 w-5" />
              {totalAlertsBadge > 0 && (
                <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {totalAlertsBadge}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1 pl-1.5 pr-3">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F5B700] text-xs font-black text-[#071124]">
                DG
              </span>
              <span className="hidden text-xs font-semibold sm:inline">
                {reviewer.full_name}
              </span>
            </div>
          </div>
        </div>

        {/* Bandeau Espace Direction + Badge Super Administrateur */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#F8FAFC] px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF3CC] text-[#071124]">
              <Crown className="h-6 w-6 text-[#d49c00]" />
            </span>
            <div>
              <h1 className="text-base font-extrabold text-[#0B1B36] sm:text-xl">
                {dashT.directionTitle}
              </h1>
              <p className="text-xs text-slate-600">
                Propriétaire de la plateforme LIVRET EXPRESS ({reviewer.email})
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5B700] px-3.5 py-2 text-xs font-extrabold text-[#071124] shadow-sm">
            <ShieldCheck className="h-4 w-4" />
            Super Administrateur
          </span>
        </div>

        {/* Barre de navigation interne des 5 vues de la maquette */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white px-4 py-2.5 sm:px-6">
          {TAB_ITEMS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
                  active
                    ? "bg-[#F5B700] text-[#071124] shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#0B1B36]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {typeof tab.badge === "number" && tab.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      active
                        ? "bg-[#071124] text-[#F5B700]"
                        : "bg-red-600 text-white"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* ONGLET 1 : ACCUEIL (PILOTAGE GLOBAL)                              */}
      {/* ================================================================= */}
      {activeTab === "accueil" && (
        <div className="space-y-5">
          {/* Bannière Hero bleu nuit avec drapeau du Tchad et camion LIVRET EXPRESS */}
          <section className="relative overflow-hidden rounded-3xl bg-[#061328] p-6 text-white shadow-md">
            <div className="pointer-events-none absolute inset-0">
              <Image
                src="/images/hero-livret-express.jpg"
                alt="Flotte LIVRET EXPRESS"
                fill
                sizes="(max-width: 1024px) 100vw, 1100px"
                className="object-cover object-right opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#061328] via-[#061328]/90 to-[#061328]/35" />
            </div>

            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="max-w-lg space-y-2">
                <p className="text-lg font-black italic tracking-tight sm:text-xl">
                  <span className="text-white">LIVRET </span>
                  <span className="text-[#F5B700]">EXPRESS</span>
                </p>
                <p className="text-sm font-medium leading-relaxed text-slate-100">
                  Pilotage global, contrôle total et supervision de tous les
                  services.
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("activite")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B700] px-4 py-2 text-xs font-extrabold text-[#071124] shadow-sm transition hover:bg-[#ffca28]"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Confirmer les demandes ({metrics.pendingRequests.merchantsKyc + metrics.pendingRequests.couriersKyc + metrics.pendingRequests.closersKyc})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("acces")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Mode Directeur
                  </button>
                </div>
              </div>

              {/* Drapeau Tchad */}
              <div
                aria-label="Tchad"
                className="inline-flex h-6 w-9 shrink-0 overflow-hidden rounded border border-white/30 shadow-sm"
              >
                <span className="h-full w-1/3 bg-[#002664]" />
                <span className="h-full w-1/3 bg-[#FECB00]" />
                <span className="h-full w-1/3 bg-[#C60C30]" />
              </div>
            </div>
          </section>

          {/* Grille 6 KPI Partenaires & Opérations (cliquables pour voir les coordonnées et détails) */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <button
              type="button"
              onClick={() => setSelectedDetail("merchants")}
              className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-purple-400 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-white">
                    <Store className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xl font-black text-[#0B1B36]">
                      {metrics.merchants.total}
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      Commerçants
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:text-purple-600" />
              </div>
              <p className="mt-2 text-[11px] font-bold text-[#16A34A]">
                Actifs : {metrics.merchants.approved}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedDetail("orders")}
              className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-400 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#16A34A] text-white">
                    <ShoppingCart className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xl font-black text-[#0B1B36]">
                      {metrics.orders.total}
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      Commandes
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:text-[#16A34A]" />
              </div>
              <p className="mt-2 text-[11px] font-bold text-[#16A34A]">
                Confirmées : {metrics.orders.confirmed}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedDetail("deliveries")}
              className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-400 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D63DC] text-white">
                    <Truck className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xl font-black text-[#0B1B36]">
                      {metrics.deliveries.total}
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      Livraisons
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:text-[#1D63DC]" />
              </div>
              <p className="mt-2 text-[11px] font-bold text-[#16A34A]">
                Livrées : {metrics.orders.delivered}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedDetail("couriers")}
              className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-amber-400 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5B700] text-[#071124]">
                    <Truck className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xl font-black text-[#0B1B36]">
                      {metrics.couriers.total}
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      Livreurs
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:text-amber-600" />
              </div>
              <p className="mt-2 text-[11px] font-bold text-[#16A34A]">
                Actifs : {metrics.couriers.active}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedDetail("closers")}
              className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-500 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B4EA2] text-white">
                    <Headphones className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xl font-black text-[#0B1B36]">
                      {metrics.closers.total}
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      Closers
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:text-[#0B4EA2]" />
              </div>
              <p className="mt-2 text-[11px] font-bold text-[#16A34A]">
                Actifs : {metrics.closers.active}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSelectedDetail("admins")}
              className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-red-400 hover:shadow-md"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
                    <Users className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xl font-black text-[#0B1B36]">
                      {metrics.admins.total}
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      Admins
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:text-red-600" />
              </div>
              <p className="mt-2 text-[11px] font-bold text-[#16A34A]">
                Actifs : {metrics.admins.active}
              </p>
            </button>
          </section>

          {/* 2 Cartes Financières */}
          <section className="grid gap-4 md:grid-cols-2">
            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFF3CC] text-[#d49c00]">
                <Coins className="h-6 w-6" />
              </span>
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  Chiffre d&apos;affaires global (commandes livrées)
                </p>
                <p className="mt-0.5 text-2xl font-black text-[#0B1B36]">
                  {formatFcfa(metrics.orders.deliveredCodTotalXaf)}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[#16A34A]">
                  Espèces non réconciliées :{" "}
                  {formatFcfa(metrics.deliveries.unreconciledCashXaf)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-[#0B1B36]">
                <TrendingUp className="h-6 w-6" />
              </span>
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  Revenus plateforme (Commissions + Abonnements)
                </p>
                <p className="mt-0.5 text-2xl font-black text-[#0B1B36]">
                  {formatFcfa(metrics.finances.platformTotalRevenueXaf)}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Abonnements confirmés :{" "}
                  <strong>{formatFcfa(metrics.subscriptions.confirmedRevenueXaf)}</strong>
                </p>
              </div>
            </div>
          </section>

          {/* Graphique Évolution des commandes + Jauge Taux de livraison */}
          <section className="grid gap-4 md:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:col-span-7">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#0B1B36]">
                    Évolution des commandes
                  </h2>
                  <p className="text-xs text-slate-500">
                    30 derniers jours (données en direct)
                  </p>
                </div>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#1D63DC]">
                  Max : {chart.maxVal}
                </span>
              </div>

              <div className="mt-3">
                <svg
                  viewBox="0 0 320 96"
                  className="h-28 w-full overflow-visible"
                  role="img"
                  aria-label="Courbe d'évolution des commandes"
                >
                  <defs>
                    <linearGradient
                      id="dirOrdersGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#1D63DC" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#1D63DC" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {chart.areaPath && (
                    <path d={chart.areaPath} fill="url(#dirOrdersGrad)" />
                  )}
                  {chart.polyline && (
                    <polyline
                      fill="none"
                      stroke="#1D63DC"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={chart.polyline}
                    />
                  )}
                  {chart.dots.map((dot) => (
                    <circle
                      key={dot.label}
                      cx={dot.x}
                      cy={dot.y}
                      r="3.5"
                      fill="#ffffff"
                      stroke="#1D63DC"
                      strokeWidth="2"
                    />
                  ))}
                </svg>
                <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-500">
                  {metrics.dailyOrders30d.map((item) => (
                    <span key={item.label}>{item.label}</span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:col-span-5">
              <h2 className="text-sm font-extrabold text-[#0B1B36]">
                Taux de livraison
              </h2>
              <div className="relative mt-3 flex h-28 w-28 items-center justify-center">
                <svg className="h-28 w-28 -rotate-90" viewBox="0 0 96 96">
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="9"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke="#16A34A"
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                  />
                </svg>
                <span className="absolute text-xl font-black text-[#0B1B36]">
                  {metrics.orders.deliveredRatePct.toFixed(1).replace(".", ",")} %
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {metrics.orders.delivered} livrée(s) sur {metrics.orders.total}
              </p>
            </div>
          </section>

          {/* Activités récentes */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1B36]">
                <Activity className="h-4 w-4 text-[#1D63DC]" />
                Activités récentes
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab("activite")}
                className="text-xs font-bold text-[#1D63DC] hover:underline"
              >
                Voir tout →
              </button>
            </div>

            {metrics.recentAudits.length === 0 ? (
              <p className="mt-3 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-600">
                Aucune activité journalisée pour le moment.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 text-xs">
                {metrics.recentAudits.slice(0, 5).map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-[#16A34A]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </span>
                      <span className="font-semibold text-[#0B1B36]">
                        {item.action}
                      </span>
                      <span className="text-slate-500">({item.entityType})</span>
                    </div>
                    <span className="text-slate-500">
                      {formatNdjamenaDate(item.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* État de la plateforme */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-xs font-bold text-[#064E2B]">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
              État de la plateforme : Opérationnelle
            </span>
            <span className="rounded-full bg-[#16A34A] px-3 py-1 text-[11px] font-bold text-white">
              Tous les services en ligne
            </span>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ONGLET 2 : ACTIVITÉ — VALIDATION DEMANDES CLIENTS + JOURNAL       */}
      {/* ================================================================= */}
      {activeTab === "activite" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#0B1B36]">
                  Validation des demandes clients (KYC)
                </h2>
                <p className="text-xs text-slate-600 sm:text-sm">
                  Examinez les pièces d&apos;identité et selfies capturés en
                  direct, puis confirmez ou refusez l&apos;accès des
                  commerçants, livreurs et closers.
                </p>
              </div>
              <Link
                href="/admin/kyc"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-[#0B1B36] hover:bg-slate-50"
              >
                Vue plein écran KYC
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <KycReviewBoard reviewer={reviewer} items={kycItems} />

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-[#0B1B36]">
              <Activity className="h-4 w-4 text-[#1D63DC]" />
              Journal complet des actions récentes
            </h3>
            {metrics.recentAudits.length === 0 ? (
              <p className="mt-3 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-600">
                Aucune action journalisée pour le moment.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 text-xs">
                {metrics.recentAudits.map((log) => (
                  <li
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <span>
                      <strong className="text-[#0B1B36]">{log.action}</strong>{" "}
                      <span className="text-slate-500">({log.entityType})</span>
                    </span>
                    <span className="text-slate-500">
                      {formatNdjamenaDate(log.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* ONGLET 3 : SUPERVISION DES SERVICES (Écran 2 de la maquette)      */}
      {/* ================================================================= */}
      {activeTab === "services" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B1B36]">
              <Layers className="h-5 w-5 text-[#F5B700]" />
              Supervision des services
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              Vue d&apos;ensemble et contrôle de toutes les opérations de la
              plateforme.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Commerçants */}
            <button
              type="button"
              onClick={() => setSelectedDetail("merchants")}
              className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-purple-400"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600 text-white">
                    <Store className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-600">
                      Commerçants
                    </p>
                    <p className="text-2xl font-black text-[#0B1B36]">
                      {metrics.merchants.total}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
              <dl className="mt-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                    Actifs
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.merchants.approved}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#F5B700]" />
                    En attente
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.merchants.pending}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-red-600" />
                    Suspendus / Refusés
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.merchants.suspended}
                  </dd>
                </div>
              </dl>
            </button>

            {/* Administrateurs */}
            <Link
              href="/direction/equipe"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-400"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#1D63DC] text-white">
                    <Users className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-600">
                      Administrateurs
                    </p>
                    <p className="text-2xl font-black text-[#0B1B36]">
                      {metrics.admins.total}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
              <dl className="mt-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                    Actifs
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.admins.active}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-slate-400" />
                    Inactifs
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.admins.inactive}
                  </dd>
                </div>
              </dl>
            </Link>

            {/* Livreurs */}
            <Link
              href="/admin/dispatch-livreurs"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-amber-400"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5B700] text-[#071124]">
                    <Truck className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-600">Livreurs</p>
                    <p className="text-2xl font-black text-[#0B1B36]">
                      {metrics.couriers.total}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
              <dl className="mt-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                    Actifs
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.couriers.active}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#F5B700]" />
                    En attente KYC
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.couriers.pending}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-red-600" />
                    Suspendus
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.couriers.suspended}
                  </dd>
                </div>
              </dl>
            </Link>

            {/* Closers */}
            <Link
              href="/admin/dispatch"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-400"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B4EA2] text-white">
                    <Headphones className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-600">Closers</p>
                    <p className="text-2xl font-black text-[#0B1B36]">
                      {metrics.closers.total}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
              <dl className="mt-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                    Actifs
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.closers.active}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#F5B700]" />
                    En attente KYC
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.closers.pending}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-slate-400" />
                    Inactifs
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.closers.inactive}
                  </dd>
                </div>
              </dl>
            </Link>

            {/* Commandes */}
            <Link
              href="/admin/commandes-a-verifier"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-400"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A34A] text-white">
                    <ShoppingCart className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-600">Commandes</p>
                    <p className="text-2xl font-black text-[#0B1B36]">
                      {metrics.orders.total}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
              <dl className="mt-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                    Confirmées / Livrées
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.orders.confirmed}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#F5B700]" />
                    En cours
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.orders.inProgress}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-red-600" />
                    Retours / Échecs
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.orders.returnedOrFailed}
                  </dd>
                </div>
              </dl>
            </Link>

            {/* Entrepôt & Stocks */}
            <Link
              href="/admin/entrepot"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-400"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#071124] text-white">
                    <Warehouse className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-600">
                      Entrepôt &amp; Stocks
                    </p>
                    <p className="text-2xl font-black text-[#0B1B36]">
                      {metrics.warehouse.activeCount}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
              <dl className="mt-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                    Unités en stock
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.warehouse.totalUnitsAvailable}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-red-600" />
                    Ruptures
                  </dt>
                  <dd className="font-bold text-red-600">
                    {metrics.warehouse.outOfStockCount}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#F5B700]" />
                    Alertes / Incidents
                  </dt>
                  <dd className="font-bold text-red-600">
                    {metrics.warehouse.openIncidentsCount}
                  </dd>
                </div>
              </dl>
            </Link>

            {/* Finances */}
            <button
              type="button"
              onClick={() => setActiveTab("finances")}
              className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-amber-400"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF3CC] text-[#d49c00]">
                    <Coins className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-600">Finances</p>
                    <p className="text-base font-black text-[#0B1B36]">
                      {formatFcfa(metrics.orders.deliveredCodTotalXaf)}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
              <dl className="mt-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Revenus plateforme</dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {formatFcfa(metrics.finances.platformTotalRevenueXaf)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Confirmations &amp; Liv.</dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {formatFcfa(
                      metrics.finances.platformConfirmationBalanceXaf +
                        metrics.finances.platformDeliveryMarginXaf
                    )}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Abonnements</dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {formatFcfa(metrics.finances.platformSubscriptionBalanceXaf)}
                  </dd>
                </div>
              </dl>
            </button>

            {/* Abonnements */}
            <Link
              href="/admin/paiements"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-amber-400"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF3CC] text-[#d49c00]">
                    <Crown className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-slate-600">
                      Abonnements
                    </p>
                    <p className="text-2xl font-black text-[#0B1B36]">
                      {metrics.subscriptions.activeTotal}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
              <dl className="mt-4 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-slate-500" />
                    Standard
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.subscriptions.standardCount}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-[#1D63DC]" />
                    PRO
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.subscriptions.proCount}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="flex items-center gap-1.5 text-slate-600">
                    <span className="h-2 w-2 rounded-full bg-purple-600" />
                    PRO MAX
                  </dt>
                  <dd className="font-bold text-[#0B1B36]">
                    {metrics.subscriptions.proMaxCount}
                  </dd>
                </div>
              </dl>
            </Link>
          </div>

          {/* 3 Boutons bas de l'écran Supervision des services */}
          <div className="grid gap-3 sm:grid-cols-3">
            <Link
              href="/direction/comptabilite"
              className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-4 text-xs font-bold text-[#0B1B36] shadow-sm transition hover:border-[#071124]"
            >
              <TrendingUp className="h-5 w-5 text-[#1D63DC]" />
              <span>Voir les rapports</span>
            </Link>

            <Link
              href="/direction/equipe"
              className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-4 text-xs font-bold text-[#0B1B36] shadow-sm transition hover:border-[#071124]"
            >
              <Users className="h-5 w-5 text-purple-600" />
              <span>Gérer les utilisateurs</span>
            </Link>

            <Link
              href="/direction/legal"
              className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-4 text-xs font-bold text-[#0B1B36] shadow-sm transition hover:border-[#071124]"
            >
              <Settings className="h-5 w-5 text-[#0B4EA2]" />
              <span>Paramètres légaux</span>
            </Link>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ONGLET 4 : FINANCES & COMPTABILITÉ                                */}
      {/* ================================================================= */}
      {activeTab === "finances" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">
                Revenus abonnements
              </p>
              <p className="mt-1.5 text-xl font-black text-[#0B1B36]">
                {formatFcfa(metrics.finances.platformSubscriptionBalanceXaf)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">
                Revenus confirmations
              </p>
              <p className="mt-1.5 text-xl font-black text-[#0B1B36]">
                {formatFcfa(metrics.finances.platformConfirmationBalanceXaf)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">
                Marge livraisons plateforme
              </p>
              <p className="mt-1.5 text-xl font-black text-[#0B1B36]">
                {formatFcfa(metrics.finances.platformDeliveryMarginXaf)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold text-slate-500">
                Espèces non réconciliées
              </p>
              <p className="mt-1.5 text-xl font-black text-amber-700">
                {formatFcfa(metrics.deliveries.unreconciledCashXaf)}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1B36]">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                Règle comptable en vigueur
              </h2>
              {metrics.activeRule ? (
                <div className="space-y-1.5 rounded-xl bg-slate-50 p-4 text-xs text-slate-700">
                  <p className="font-bold text-[#0B1B36]">
                    {metrics.activeRule.rule_name}
                  </p>
                  <p>
                    Confirmation Closer :{" "}
                    {formatFcfa(metrics.activeRule.confirmation_fee_total_xaf)}
                  </p>
                  <p>
                    Plafond espèces livreur :{" "}
                    {metrics.activeRule.max_courier_cash_holding_xaf !== null
                      ? formatFcfa(metrics.activeRule.max_courier_cash_holding_xaf)
                      : "Non configuré"}
                  </p>
                </div>
              ) : (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
                  Aucune règle comptable publiée pour le moment.
                </p>
              )}
              <Link
                href="/direction/comptabilite"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D63DC] hover:underline"
              >
                Ouvrir Comptabilité &amp; Règles
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1B36]">
                <Wallet className="h-4 w-4 text-[#F5B700]" />
                Actions financières rapides
              </h2>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Link
                  href="/admin/paiements"
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-bold text-[#0B1B36] hover:bg-slate-50"
                >
                  <span>
                    Paiements ({metrics.pendingRequests.payments})
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </Link>
                <Link
                  href="/admin/caisse"
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-bold text-[#0B1B36] hover:bg-slate-50"
                >
                  <span>
                    Caisse &amp; litiges ({metrics.finances.openDisputesCount})
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </Link>
                <Link
                  href="/direction/comptabilite"
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-bold text-[#0B1B36] hover:bg-slate-50"
                >
                  <span>
                    Reversements ({metrics.finances.pendingPayoutsCount})
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </Link>
                <Link
                  href="/admin/dispatch-livreurs"
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs font-bold text-[#0B1B36] hover:bg-slate-50"
                >
                  <span>
                    Tarifs ({metrics.deliveries.pendingFeeCount})
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ONGLET 5 : ACCÈS AUX ESPACES (MODE DIRECTEUR) — Écran 3 maquette  */}
      {/* ================================================================= */}
      {activeTab === "acces" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B1B36]">
              <KeyRound className="h-5 w-5 text-[#0B1B36]" />
              Accès aux espaces (Mode Directeur)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              Accédez à n&apos;importe quel espace opérationnel pour supervision
              ou intervention directe.
            </p>

            {/* Alerte jaune Mode de supervision */}
            <div className="mt-4 flex items-start gap-3 rounded-2xl border border-[#F5B700] bg-[#FFF8DC] p-3.5 text-xs text-[#0B1B36]">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F5B700] text-[#071124]">
                <Lock className="h-4 w-4" />
              </span>
              <div>
                <p className="font-extrabold">
                  Mode de supervision — actions journalisées
                </p>
                <p className="mt-0.5 text-slate-700">
                  Toutes vos actions sont enregistrées pour la sécurité et la
                  traçabilité.
                </p>
              </div>
            </div>

            {/* 4 Espaces colorés fidèles à l'image */}
            <div className="mt-4 space-y-2.5">
              <Link
                href="/admin"
                className="flex items-center justify-between rounded-2xl border border-blue-200 bg-[#EEF4FF] p-3.5 transition hover:border-blue-400"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#1D63DC] text-white">
                    <Users className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#0B1B36]">
                      Superviser comme Administrateur
                    </p>
                    <p className="text-xs text-slate-600">
                      Gérer les opérations et la configuration
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-500" />
              </Link>

              <Link
                href="/admin/commandes-a-verifier"
                className="flex items-center justify-between rounded-2xl border border-purple-200 bg-[#F5EEFF] p-3.5 transition hover:border-purple-400"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600 text-white">
                    <Store className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#0B1B36]">
                      Superviser les Commerçants &amp; Commandes
                    </p>
                    <p className="text-xs text-slate-600">
                      Vérifier les boutiques, produits et commandes importées
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-500" />
              </Link>

              <Link
                href="/admin/dispatch-livreurs"
                className="flex items-center justify-between rounded-2xl border border-amber-200 bg-[#FFF8E6] p-3.5 transition hover:border-amber-400"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5B700] text-[#071124]">
                    <Truck className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#0B1B36]">
                      Superviser les Livreurs
                    </p>
                    <p className="text-xs text-slate-600">
                      Consulter et gérer les livraisons, tarifs et preuves
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-500" />
              </Link>

              <Link
                href="/admin/dispatch"
                className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-[#EAF8EE] p-3.5 transition hover:border-emerald-400"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#16A34A] text-white">
                    <Headphones className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-[#0B1B36]">
                      Superviser les Closers
                    </p>
                    <p className="text-xs text-slate-600">
                      Assigner et contrôler la confirmation des commandes
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-slate-500" />
              </Link>
            </div>
          </div>

          {/* Demandes et validations */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0B1B36]">
                <Store className="h-4 w-4 text-[#0B1B36]" />
                Demandes et validations
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab("activite")}
                className="text-xs font-bold text-[#1D63DC] hover:underline"
              >
                Voir tout →
              </button>
            </div>

            <div className="mt-3 divide-y divide-slate-100">
              <button
                type="button"
                onClick={() => setActiveTab("activite")}
                className="flex w-full items-center justify-between py-3 text-left transition hover:bg-slate-50"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold text-[#0B1B36] sm:text-sm">
                  <UserCheck className="h-4 w-4 text-slate-500" />
                  Nouveau commerçant à valider
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                    {metrics.pendingRequests.merchantsKyc}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <Link
                href="/admin/paiements"
                className="flex items-center justify-between py-3 transition hover:bg-slate-50"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold text-[#0B1B36] sm:text-sm">
                  <Crown className="h-4 w-4 text-[#d49c00]" />
                  Paiements / renouvellements d&apos;abonnement
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                    {metrics.pendingRequests.payments}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </Link>

              <button
                type="button"
                onClick={() => setActiveTab("activite")}
                className="flex w-full items-center justify-between py-3 text-left transition hover:bg-slate-50"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold text-[#0B1B36] sm:text-sm">
                  <CreditCard className="h-4 w-4 text-slate-500" />
                  Validation des livreurs
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                    {metrics.pendingRequests.couriersKyc}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("activite")}
                className="flex w-full items-center justify-between py-3 text-left transition hover:bg-slate-50"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold text-[#0B1B36] sm:text-sm">
                  <Headphones className="h-4 w-4 text-slate-500" />
                  Validation des closers
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                    {metrics.pendingRequests.closersKyc}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          </div>

          {/* Alertes critiques */}
          <div className="rounded-2xl border border-red-200 bg-red-50/60 p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-red-900">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                Alertes critiques
              </h3>
              <Link
                href="/admin/entrepot"
                className="text-xs font-bold text-[#1D63DC] hover:underline"
              >
                Voir tout →
              </Link>
            </div>

            <div className="mt-3 space-y-2 text-xs text-slate-800">
              <div className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2.5">
                <span className="flex items-center gap-2 font-semibold">
                  <span className="h-2 w-2 rounded-full bg-red-600" />
                  {metrics.warehouse.outOfStockCount} produit(s) en rupture de stock
                </span>
                <Link
                  href="/admin/entrepot"
                  className="font-bold text-[#1D63DC] hover:underline"
                >
                  Entrepôt
                </Link>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2.5">
                <span className="flex items-center gap-2 font-semibold">
                  <span className="h-2 w-2 rounded-full bg-red-600" />
                  {metrics.orders.needsVerification} commande(s) à vérifier •{" "}
                  {metrics.warehouse.openIncidentsCount} incident(s) entrepôt
                </span>
                <Link
                  href="/admin/commandes-a-verifier"
                  className="font-bold text-[#1D63DC] hover:underline"
                >
                  Vérifier
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <DirectionDetailModal
        key={selectedDetail ?? "closed"}
        category={selectedDetail}
        details={details}
        onClose={() => setSelectedDetail(null)}
      />

      {/* Barre de navigation mobile basse fidèle à la maquette */}
      <nav
        aria-label="Navigation mobile Espace Direction"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white py-1.5 shadow-lg lg:hidden"
      >
        {TAB_ITEMS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-bold ${
                active
                  ? "text-[#071124]"
                  : "text-slate-500 hover:text-[#0B1B36]"
              }`}
            >
              <span
                className={`inline-flex rounded-xl px-2.5 py-1 ${
                  active ? "bg-[#F5B700] text-[#071124]" : ""
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span>{tab.label}</span>
              {typeof tab.badge === "number" && tab.badge > 0 && (
                <span className="absolute right-2 top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold text-white">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
