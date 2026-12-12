"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  Headphones,
  Hourglass,
  MapPin,
  Phone,
  ShoppingCart,
  Truck,
  XCircle,
} from "lucide-react";
import type { CloserWorkspacePayload } from "@/lib/closer/data";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import { WORKSPACE_COMMON_TRANSLATIONS } from "@/lib/i18n/app-translations";
import { useAppLanguage } from "@/lib/i18n/translations";
import type { OrderStatus } from "@/types/database.types";

export type CloserDashboardData = CloserWorkspacePayload;

const STATUS_BADGE_META: Record<
  OrderStatus,
  { label: string; badgeClass: string }
> = {
  new: { label: "À confirmer", badgeClass: "bg-[#1D63DC] text-white" },
  pending_confirmation: {
    label: "À confirmer",
    badgeClass: "bg-[#1D63DC] text-white",
  },
  confirmed: { label: "Confirmée", badgeClass: "bg-[#16A34A] text-white" },
  preparing: { label: "Préparée", badgeClass: "bg-purple-600 text-white" },
  ready_for_pickup: { label: "Prête", badgeClass: "bg-purple-600 text-white" },
  picked_up: { label: "En livraison", badgeClass: "bg-blue-100 text-[#1D63DC]" },
  in_transit: { label: "En livraison", badgeClass: "bg-blue-100 text-[#1D63DC]" },
  delivered: { label: "Livrée", badgeClass: "bg-emerald-100 text-emerald-800" },
  delivery_failed: { label: "Échec", badgeClass: "bg-red-100 text-red-800" },
  returned_to_warehouse: {
    label: "Retournée",
    badgeClass: "bg-red-100 text-red-800",
  },
  returned_to_merchant: {
    label: "Retournée",
    badgeClass: "bg-red-100 text-red-800",
  },
  canceled: { label: "Refus / Annulée", badgeClass: "bg-red-600 text-white" },
  refunded: { label: "Remboursée", badgeClass: "bg-slate-200 text-slate-700" },
};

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

export function CloserDashboardView({
  data,
}: {
  data: CloserWorkspacePayload;
}) {
  const lang = useAppLanguage();
  const dashT = WORKSPACE_COMMON_TRANSLATIONS[lang].dashboards;
  const isRtl = lang === "ar";
  const [isOnline, setIsOnline] = useState(true);
  const [hideEarnings, setHideEarnings] = useState(false);

  const zoneMap = useMemo(
    () => new Map(data.zones.map((z) => [z.id, z])),
    [data.zones]
  );

  const followupOrderIds = useMemo(
    () => new Set(data.followupEvents.map((ev) => ev.order_id)),
    [data.followupEvents]
  );

  const toTreatOrders = useMemo(
    () =>
      data.orders.filter(
        (o) => o.status === "new" || o.status === "pending_confirmation"
      ),
    [data.orders]
  );

  const waitingOrders = useMemo(
    () =>
      toTreatOrders.filter(
        (o) =>
          o.status === "pending_confirmation" && followupOrderIds.has(o.id)
      ),
    [toTreatOrders, followupOrderIds]
  );

  const confirmedOrders = useMemo(
    () => data.orders.filter((o) => o.status === "confirmed"),
    [data.orders]
  );

  const refusedOrders = useMemo(
    () =>
      data.orders.filter(
        (o) => o.status === "canceled" || o.status === "delivery_failed"
      ),
    [data.orders]
  );

  const confirmedTodayCount = useMemo(
    () =>
      data.orders.filter(
        (o) =>
          (o.status === "confirmed" ||
            o.status === "preparing" ||
            o.status === "ready_for_pickup" ||
            o.status === "picked_up" ||
            o.status === "in_transit" ||
            o.status === "delivered") &&
          toNdjamenaDayKey(o.updated_at) === data.todayIsoPrefix
      ).length,
    [data.orders, data.todayIsoPrefix]
  );

  const todayEarningsEstimate = useMemo(() => {
    if (
      !data.activeAccountingRule ||
      data.activeAccountingRule.closer_share_xaf <= 0
    ) {
      return null;
    }
    return confirmedTodayCount * data.activeAccountingRule.closer_share_xaf;
  }, [data.activeAccountingRule, confirmedTodayCount]);

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="space-y-6">
      {/* Bannière d'accueil Closer claire et aérée */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="grid items-center gap-6 bg-gradient-to-r from-[#071124] via-[#0B1B36] to-[#112B54] p-6 text-white lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5B700] text-[#071124]">
                <Headphones className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-xl font-extrabold sm:text-2xl">
                  {dashT.closerTitle}
                </h1>
                <p className="text-xs text-slate-300">
                  {data.closerName}
                </p>
              </div>
            </div>

            <p className="max-w-xl text-sm text-slate-200">
              {data.isMergedCourierCloser
                ? "Gérez vos appels de confirmation Closer et vos tournées de livraison depuis un seul espace unifié."
                : "Appelez les clients, validez leur disponibilité et suivez vos confirmations en toute clarté sur téléphone et ordinateur."}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/closer/appels"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#F5B700] px-4 py-2 text-xs font-extrabold text-[#071124] shadow-sm transition hover:bg-[#e0a800]"
              >
                <Phone className="h-4 w-4" />
                {dashT.closerCallsTab} ({toTreatOrders.length})
              </Link>

              {data.isMergedCourierCloser && (
                <Link
                  href="/livreur"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-[#071124] shadow-sm transition hover:bg-slate-100"
                >
                  <Truck className="h-4 w-4 text-[#16A34A]" />
                  Mes livraisons ({data.courierSummary.activeDeliveriesCount})
                </Link>
              )}

              <button
                type="button"
                onClick={() => setIsOnline((v) => !v)}
                aria-pressed={isOnline}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  isOnline
                    ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-100"
                    : "border-slate-500 bg-white/10 text-slate-300"
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isOnline ? "bg-emerald-400" : "bg-slate-400"
                  }`}
                />
                {isOnline ? "En ligne" : "Hors ligne"}
              </button>
            </div>
          </div>

          <div className="relative hidden h-44 overflow-hidden rounded-2xl border border-white/10 lg:col-span-5 lg:block">
            <Image
              src="/images/hero-closer.png"
              alt="Équipe LIVRET EXPRESS"
              fill
              className="object-cover"
            />
          </div>
        </div>
      </section>

      {/* 4 indicateurs principaux lisibles sans troncature */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Link
          href="/closer/appels"
          className="rounded-3xl border border-blue-200 bg-white p-5 shadow-sm transition hover:border-blue-300"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-[#1D63DC]">
              <ShoppingCart className="h-5 w-5" />
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-4 text-2xl font-extrabold text-[#071124]">
            {toTreatOrders.length}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-slate-600">
            {dashT.closerCallsTab}
          </p>
        </Link>

        <Link
          href="/closer/commandes"
          className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm transition hover:border-emerald-300"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <ArrowRight className={`h-4 w-4 text-slate-400 ${isRtl ? "rotate-180" : ""}`} />
          </div>
          <p className="mt-4 text-2xl font-extrabold text-[#071124]">
            {confirmedOrders.length}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-slate-600">
            {dashT.closerConfirmed}
          </p>
        </Link>

        <Link
          href="/closer/appels"
          className="rounded-3xl border border-amber-200 bg-white p-5 shadow-sm transition hover:border-amber-300"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Hourglass className="h-5 w-5" />
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-4 text-2xl font-extrabold text-[#071124]">
            {waitingOrders.length}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-slate-600">
            En attente / Relances
          </p>
        </Link>

        <Link
          href="/closer/commandes"
          className="rounded-3xl border border-red-200 bg-white p-5 shadow-sm transition hover:border-red-300"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-700">
              <XCircle className="h-5 w-5" />
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-4 text-2xl font-extrabold text-[#071124]">
            {refusedOrders.length}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-slate-600">
            Refusées / Annulées
          </p>
        </Link>
      </section>

      {/* Deux colonnes équilibrées : Commandes récentes + Résumé Gains */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#071124]">
              Dernières commandes attribuées
            </h2>
            <Link
              href="/closer/commandes"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] hover:underline"
            >
              Tout voir
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {data.orders.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 p-6 text-center text-sm text-slate-500">
              Aucune commande attribuée pour le moment.
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.orders.slice(0, 6).map((order) => {
                const badge = STATUS_BADGE_META[order.status];
                const zone = order.zone_id ? zoneMap.get(order.zone_id) : null;
                return (
                  <li
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#1D63DC]">
                          {order.tracking_code}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.badgeClass}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold text-slate-900">
                        {order.customer_name ||
                          order.external_customer_name ||
                          "Client à vérifier"}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span>
                          {zone
                            ? `${zone.city} — ${zone.district}`
                            : "Zone à vérifier"}
                        </span>
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-extrabold text-[#071124]">
                        {order.cod_amount_xaf !== null
                          ? formatFcfa(order.cod_amount_xaf)
                          : order.external_amount_original !== null
                            ? `${order.external_amount_original} ${order.external_currency || ""}`.trim()
                            : "À vérifier"}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatNdjamenaDate(order.updated_at)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-[#F5B700]" />
              <h2 className="text-base font-bold text-[#071124]">
                Aperçu de mes gains
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setHideEarnings((v) => !v)}
              aria-label={
                hideEarnings ? "Afficher les gains" : "Masquer les gains"
              }
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              {hideEarnings ? (
                <Eye className="h-4 w-4" />
              ) : (
                <EyeOff className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="mt-4 rounded-2xl bg-[#071124] p-5 text-white">
            <p className="text-xs text-slate-300">
              {data.isMergedCourierCloser
                ? "Solde total cumulé (Closer + Livreur)"
                : "Solde cumulé disponible"}
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-[#F5B700]">
              {hideEarnings
                ? "••••••"
                : formatFcfa(
                    data.closerBalanceXaf +
                      (data.isMergedCourierCloser
                        ? data.courierSummary.courierFeeBalanceXaf
                        : 0)
                  )}
            </p>
            <p className="mt-2 text-xs text-slate-300">
              Confirmations aujourd&apos;hui :{" "}
              <strong className="text-white">{confirmedTodayCount}</strong>
              {todayEarningsEstimate !== null && !hideEarnings
                ? ` (${formatFcfa(todayEarningsEstimate)})`
                : ""}
            </p>
            {data.isMergedCourierCloser && (
              <p className="mt-1 text-xs text-slate-300">
                Livraisons effectuées :{" "}
                <strong className="text-white">
                  {data.courierSummary.deliveredCount}
                </strong>{" "}
                • En cours :{" "}
                <strong className="text-white">
                  {data.courierSummary.activeDeliveriesCount}
                </strong>
              </p>
            )}
          </div>

          {!data.activeAccountingRule && (
            <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              Le barème de commission automatique est en attente
              d&apos;activation par la Direction. Vos confirmations restent
              enregistrées.
            </p>
          )}

          <div className="mt-4 space-y-2">
            <Link
              href="/closer/gains"
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-[#071124] transition hover:bg-slate-100"
            >
              Voir le détail de mes gains
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {!data.isMergedCourierCloser && (
              <Link
                href="/inscription?mode=cumul"
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-4 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-[#071124] hover:text-[#071124]"
              >
                <Truck className="h-3.5 w-3.5" />
                Devenir aussi Livreur (avec le même e-mail)
              </Link>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
