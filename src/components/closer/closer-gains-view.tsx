"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  Phone,
  Truck,
  Wallet,
} from "lucide-react";
import type { CloserWorkspacePayload } from "@/lib/closer/data";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type { PayoutStatus } from "@/types/database.types";

const PAYOUT_LABELS: Record<PayoutStatus, { label: string; className: string }> = {
  requested: { label: "Demandé", className: "bg-amber-100 text-amber-800" },
  approved: { label: "Approuvé", className: "bg-blue-100 text-blue-800" },
  paid: { label: "Versé", className: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Refusé", className: "bg-red-100 text-red-800" },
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

export function CloserGainsView({ data }: { data: CloserWorkspacePayload }) {
  const [hideAmounts, setHideAmounts] = useState(false);

  const confirmedOrders = useMemo(
    () =>
      data.orders.filter(
        (o) =>
          o.status === "confirmed" ||
          o.status === "preparing" ||
          o.status === "ready_for_pickup" ||
          o.status === "picked_up" ||
          o.status === "in_transit" ||
          o.status === "delivered"
      ),
    [data.orders]
  );

  const confirmedTodayCount = useMemo(
    () =>
      confirmedOrders.filter(
        (o) => toNdjamenaDayKey(o.updated_at) === data.todayIsoPrefix
      ).length,
    [confirmedOrders, data.todayIsoPrefix]
  );

  const ratePerConfirmation =
    data.activeAccountingRule && data.activeAccountingRule.closer_share_xaf > 0
      ? data.activeAccountingRule.closer_share_xaf
      : null;

  const todayEarningsEstimate =
    ratePerConfirmation !== null
      ? confirmedTodayCount * ratePerConfirmation
      : null;

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#071124] text-[#F5B700]">
              <Wallet className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-[#071124]">
                {data.isMergedCourierCloser
                  ? "Mes gains fusionnés (Closer & Livreur)"
                  : "Mes gains Closer"}
              </h1>
              <p className="text-xs text-slate-600">
                {data.isMergedCourierCloser
                  ? "Consultez vos revenus de confirmations Closer et vos frais de courses Livreur sur le même portefeuille."
                  : "Suivez votre solde, vos confirmations validées et vos versements."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setHideAmounts((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            {hideAmounts ? (
              <>
                <Eye className="h-4 w-4" />
                Afficher les montants
              </>
            ) : (
              <>
                <EyeOff className="h-4 w-4" />
                Masquer les montants
              </>
            )}
          </button>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-[#071124] p-5 text-white">
            <p className="text-xs font-semibold text-slate-300">
              {data.isMergedCourierCloser
                ? "Solde total disponible (Closer + Livreur)"
                : "Solde cumulé disponible"}
            </p>
            <p className="mt-2 text-2xl font-extrabold text-[#F5B700]">
              {hideAmounts
                ? "••••••"
                : formatFcfa(
                    data.closerBalanceXaf +
                      (data.isMergedCourierCloser
                        ? data.courierSummary.courierFeeBalanceXaf
                        : 0)
                  )}
            </p>
            <p className="mt-1 text-[11px] text-slate-300">
              {data.isMergedCourierCloser
                ? `Closer : ${hideAmounts ? "••••" : formatFcfa(data.closerBalanceXaf)} • Livreur : ${hideAmounts ? "••••" : formatFcfa(data.courierSummary.courierFeeBalanceXaf)}`
                : "Basé sur le registre officiel des confirmations"}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
            <p className="text-xs font-semibold text-emerald-900">
              Confirmations du jour
            </p>
            <p className="mt-2 text-2xl font-extrabold text-emerald-700">
              {confirmedTodayCount}
            </p>
            <p className="mt-1 text-[11px] text-emerald-800">
              {todayEarningsEstimate !== null
                ? hideAmounts
                  ? "••••••"
                  : `Soit ${formatFcfa(todayEarningsEstimate)} aujourd'hui`
                : "En attente du barème actif Direction"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-xs font-semibold text-slate-600">
              Total commandes confirmées
            </p>
            <p className="mt-2 text-2xl font-extrabold text-[#071124]">
              {confirmedOrders.length}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {ratePerConfirmation !== null
                ? `Barème actif : ${formatFcfa(ratePerConfirmation)} / confirmation`
                : "Barème de confirmation à activer par la Direction"}
            </p>
          </div>
        </div>

        {data.isMergedCourierCloser && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs">
            <div className="flex items-center gap-2.5 text-[#071124]">
              <Truck className="h-5 w-5 text-[#1D63DC]" />
              <div>
                <p className="font-bold">
                  Activité Livreur : {data.courierSummary.deliveredCount}{" "}
                  livraison(s) terminée(s) •{" "}
                  {data.courierSummary.activeDeliveriesCount} en cours
                </p>
                <p className="text-slate-600">
                  Espèces en caisse à reverser :{" "}
                  <strong>
                    {hideAmounts
                      ? "••••••"
                      : formatFcfa(data.courierSummary.courierCashCustodyXaf)}
                  </strong>
                </p>
              </div>
            </div>
            <Link
              href="/livreur"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#071124] px-3.5 py-2 font-bold text-[#F5B700] hover:bg-[#0f2246]"
            >
              Gérer mes courses &amp; caisse
            </Link>
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#071124]">
              Confirmations comptabilisées ({confirmedOrders.length})
            </h2>
            <Link
              href="/closer/appels"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1D63DC] hover:underline"
            >
              <Phone className="h-3.5 w-3.5" />
              Ouvrir les appels
            </Link>
          </div>

          {confirmedOrders.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 p-6 text-center text-sm text-slate-500">
              Aucune confirmation enregistrée pour le moment.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {confirmedOrders.slice(0, 25).map((order) => (
                <li
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="font-semibold text-slate-900">
                        {order.customer_name ||
                          order.external_customer_name ||
                          order.tracking_code}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {order.tracking_code} •{" "}
                        {formatNdjamenaDate(order.updated_at)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-emerald-700">
                      {ratePerConfirmation !== null
                        ? hideAmounts
                          ? "••••"
                          : `+ ${formatFcfa(ratePerConfirmation)}`
                        : "Confirmée"}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-[#F5B700]" />
            <h2 className="text-base font-bold text-[#071124]">
              Historique des versements ({data.payouts.length})
            </h2>
          </div>

          {data.payouts.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-slate-100 bg-slate-50 p-6 text-center text-sm text-slate-500">
              Aucun versement enregistré pour le moment.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.payouts.map((payout) => {
                const statusMeta = PAYOUT_LABELS[payout.status];
                return (
                  <li
                    key={payout.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {hideAmounts ? "••••••" : formatFcfa(payout.amount_xaf)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatNdjamenaDate(payout.created_at)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusMeta.className}`}
                    >
                      {statusMeta.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
