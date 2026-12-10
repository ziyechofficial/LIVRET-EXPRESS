"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  MapPin,
  Package,
  Phone,
  Search,
  ShoppingCart,
} from "lucide-react";
import type { CloserWorkspacePayload } from "@/lib/closer/data";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type { OrderStatus } from "@/types/database.types";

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
  preparing: { label: "En préparation", badgeClass: "bg-purple-600 text-white" },
  ready_for_pickup: {
    label: "Prête au retrait",
    badgeClass: "bg-purple-600 text-white",
  },
  picked_up: { label: "Récupérée", badgeClass: "bg-blue-100 text-[#1D63DC]" },
  in_transit: { label: "En livraison", badgeClass: "bg-blue-100 text-[#1D63DC]" },
  delivered: { label: "Livrée", badgeClass: "bg-emerald-100 text-emerald-800" },
  delivery_failed: { label: "Échec", badgeClass: "bg-red-100 text-red-800" },
  returned_to_warehouse: {
    label: "Retournée entrepôt",
    badgeClass: "bg-red-100 text-red-800",
  },
  returned_to_merchant: {
    label: "Retournée commerçant",
    badgeClass: "bg-red-100 text-red-800",
  },
  canceled: { label: "Refus / Annulée", badgeClass: "bg-red-600 text-white" },
  refunded: { label: "Remboursée", badgeClass: "bg-slate-200 text-slate-700" },
};

export function CloserOrdersView({ data }: { data: CloserWorkspacePayload }) {
  const [filter, setFilter] = useState<
    "all" | "pending" | "confirmed" | "delivered" | "canceled"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");

  const zoneMap = useMemo(
    () => new Map(data.zones.map((z) => [z.id, z])),
    [data.zones]
  );

  const counts = useMemo(() => {
    const pending = data.orders.filter(
      (o) => o.status === "new" || o.status === "pending_confirmation"
    ).length;
    const confirmed = data.orders.filter((o) => o.status === "confirmed").length;
    const delivered = data.orders.filter((o) => o.status === "delivered").length;
    const canceled = data.orders.filter(
      (o) => o.status === "canceled" || o.status === "delivery_failed"
    ).length;
    return {
      all: data.orders.length,
      pending,
      confirmed,
      delivered,
      canceled,
    };
  }, [data.orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.orders.filter((order) => {
      if (
        filter === "pending" &&
        order.status !== "new" &&
        order.status !== "pending_confirmation"
      ) {
        return false;
      }
      if (filter === "confirmed" && order.status !== "confirmed") return false;
      if (filter === "delivered" && order.status !== "delivered") return false;
      if (
        filter === "canceled" &&
        order.status !== "canceled" &&
        order.status !== "delivery_failed"
      ) {
        return false;
      }

      if (!q) return true;
      const name = (
        order.customer_name ||
        order.external_customer_name ||
        ""
      ).toLowerCase();
      const phone = (
        order.customer_phone ||
        order.external_customer_phone ||
        ""
      ).toLowerCase();
      return (
        order.tracking_code.toLowerCase().includes(q) ||
        name.includes(q) ||
        phone.includes(q)
      );
    });
  }, [data.orders, filter, searchQuery]);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#071124] text-[#F5B700]">
              <ShoppingCart className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-extrabold text-[#071124]">
                Commandes attribuées
              </h1>
              <p className="text-xs text-slate-600">
                Suivez toutes vos commandes à confirmer, confirmées et clôturées.
              </p>
            </div>
          </div>

          <Link
            href="/closer/appels"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl bg-[#F5B700] px-4 py-2 text-xs font-extrabold text-[#071124] shadow-sm transition hover:bg-[#e0a800]"
          >
            <Phone className="h-4 w-4" />
            Traiter les appels ({counts.pending})
          </Link>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "all", label: `Toutes (${counts.all})` },
                { key: "pending", label: `À confirmer (${counts.pending})` },
                { key: "confirmed", label: `Confirmées (${counts.confirmed})` },
                { key: "delivered", label: `Livrées (${counts.delivered})` },
                { key: "canceled", label: `Refus / Échecs (${counts.canceled})` },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`rounded-full px-3.5 py-2 text-xs font-bold transition ${
                  filter === item.key
                    ? "bg-[#071124] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher par code, client ou téléphone"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-[#071124] focus:bg-white"
            />
          </div>
        </div>
      </section>

      {filteredOrders.length === 0 ? (
        <section className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
          Aucune commande trouvée pour ce filtre.
        </section>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {filteredOrders.map((order) => {
            const zone = order.zone_id ? zoneMap.get(order.zone_id) : null;
            const badge = STATUS_BADGE_META[order.status];
            const itemsCount = data.orderItems
              .filter((i) => i.order_id === order.id)
              .reduce((sum, i) => sum + i.quantity, 0);
            const isPending =
              order.status === "new" || order.status === "pending_confirmation";

            return (
              <article
                key={order.id}
                className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#1D63DC]">
                      {order.tracking_code}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.badgeClass}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <h2 className="mt-2.5 text-base font-bold text-slate-900">
                    {order.customer_name ||
                      order.external_customer_name ||
                      "Client à vérifier"}
                  </h2>

                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        {order.customer_phone ||
                          order.external_customer_phone ||
                          "Téléphone à vérifier"}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        {zone
                          ? `${zone.city} — ${zone.district}`
                          : "Zone à vérifier"}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Package className="h-3.5 w-3.5 text-slate-400" />
                      <span>{itemsCount} article(s)</span>
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div>
                    <p className="text-sm font-extrabold text-[#071124]">
                      {order.cod_amount_xaf !== null
                        ? formatFcfa(order.cod_amount_xaf)
                        : order.external_amount_original !== null
                          ? `${order.external_amount_original} ${order.external_currency || ""}`.trim()
                          : "Montant à vérifier"}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatNdjamenaDate(order.created_at)}
                    </p>
                  </div>

                  {isPending && (
                    <Link
                      href={`/closer/appels?order=${encodeURIComponent(order.id)}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#071124] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0f2246]"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#F5B700]" />
                      Appeler
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
