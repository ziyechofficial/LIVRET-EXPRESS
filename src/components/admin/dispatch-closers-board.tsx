"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Headphones,
  MapPin,
  Package,
  Store,
  UserCheck,
} from "lucide-react";
import { assignOrderToCloserAction } from "@/actions/dispatch";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type { Database, OrderStatus } from "@/types/database.types";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type StoreRow = Pick<
  Database["public"]["Tables"]["stores"]["Row"],
  "id" | "name" | "city" | "district"
>;
export type ApprovedCloserOption = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "phone" | "city" | "district"
>;

interface DispatchClosersBoardProps {
  pendingOrders: OrderRow[];
  closers: ApprovedCloserOption[];
  orderItems: OrderItemRow[];
  zones: GeoZoneRow[];
  stores: StoreRow[];
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Nouvelle",
  pending_confirmation: "À confirmer",
  confirmed: "Confirmée",
  preparing: "En préparation",
  ready_for_pickup: "Prête",
  picked_up: "Récupérée",
  in_transit: "En livraison",
  delivered: "Livrée",
  delivery_failed: "Échec livraison",
  returned_to_warehouse: "Retournée entrepôt",
  returned_to_merchant: "Retournée commerçant",
  canceled: "Annulée",
  refunded: "Remboursée",
};

export function DispatchClosersBoard({
  pendingOrders,
  closers,
  orderItems,
  zones,
  stores,
}: DispatchClosersBoardProps) {
  const router = useRouter();
  const [selectedCloserByOrder, setSelectedCloserByOrder] = useState<
    Record<string, string>
  >({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const zoneMap = new Map(zones.map((z) => [z.id, z]));
  const storeMap = new Map(stores.map((s) => [s.id, s]));

  const handleAssign = async (orderId: string) => {
    const closerId = selectedCloserByOrder[orderId];
    if (!closerId) {
      setFeedback({
        type: "error",
        message: "Sélectionnez d'abord un Closer approuvé pour cette commande.",
      });
      return;
    }

    setFeedback(null);
    setBusyOrderId(orderId);
    try {
      const res = await assignOrderToCloserAction({ orderId, closerId });
      if (!res.ok) {
        setFeedback({
          type: "error",
          message:
            res.error ?? "Impossible d'attribuer cette commande au Closer.",
        });
        return;
      }

      const chosenCloser = closers.find((c) => c.id === closerId);
      setFeedback({
        type: "success",
        message: `Commande ${res.trackingCode ?? ""} attribuée au Closer ${
          chosenCloser?.full_name ?? ""
        }. Elle apparaît maintenant dans /closer/appels.`,
      });
      setSelectedCloserByOrder((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      router.refresh();
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
              Dispatch Closer • Contrôle manuel
            </p>
            <h1 className="mt-1 text-2xl font-bold">
              Attribution des commandes à confirmer
            </h1>
            <p className="mt-1.5 text-sm text-emerald-100">
              Seules les commandes en mode confirmation Closer sans Closer
              attribué sont affichées ici. Chaque attribution est enregistrée
              de façon transactionnelle et ne peut pas être réattribuée
              arbitrairement une fois assignée.
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3 text-right">
            <p className="text-xs text-emerald-100">En attente d’attribution</p>
            <p className="text-2xl font-extrabold">{pendingOrders.length}</p>
          </div>
        </div>
      </section>

      {closers.length === 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
          <div>
            <p className="font-semibold">
              Aucun Closer approuvé disponible pour le moment
            </p>
            <p className="mt-0.5 text-xs">
              Seuls les comptes ayant le rôle <code>closer</code> et un dossier
              KYC approuvé peuvent recevoir des commandes à confirmer.
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-brand-emerald-soft/40 text-brand-forest"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {pendingOrders.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <Headphones className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            Aucune commande en attente de dispatch Closer
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Toutes les commandes avec confirmation par Closer ont déjà été
            attribuées ou traitées.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {pendingOrders.map((order) => {
            const zone = order.zone_id ? zoneMap.get(order.zone_id) : null;
            const store = storeMap.get(order.store_id);
            const items = orderItems.filter((i) => i.order_id === order.id);
            const selectedCloserId = selectedCloserByOrder[order.id] ?? "";
            const isBusy = busyOrderId === order.id;

            return (
              <div
                key={order.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-brand-forest">
                        {order.tracking_code}
                      </span>
                      <span className="rounded-full bg-brand-orange-soft px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        {STATUS_LABELS[order.status]}
                      </span>
                      <span className="rounded-full bg-brand-surface px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        Confirmation Closer
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-slate-900">
                      {order.customer_name} • {order.customer_phone}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {zone
                          ? `${zone.city} — ${zone.district}`
                          : "Zone inconnue"}{" "}
                        ({order.delivery_landmark})
                      </span>
                      {store && (
                        <span className="inline-flex items-center gap-1">
                          <Store className="h-3.5 w-3.5 text-slate-400" />
                          Boutique : {store.name}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500">
                      Créée le {formatNdjamenaDate(order.created_at)}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-xs text-slate-500">Montant COD</p>
                    <p className="text-lg font-extrabold text-slate-900">
                      {order.cod_amount_xaf !== null
                        ? formatFcfa(order.cod_amount_xaf)
                        : "À vérifier"}
                    </p>
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="mt-3 rounded-2xl bg-brand-surface p-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <Package className="h-3.5 w-3.5 text-brand-forest" />
                      Articles commandés
                    </p>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {items.map((item) => (
                        <li key={item.id}>
                          • {item.product_label} × {item.quantity} (
                          {item.unit_price_xaf !== null
                            ? formatFcfa(item.unit_price_xaf)
                            : item.external_unit_price_original !== null
                              ? `${item.external_unit_price_original} ${item.external_currency ?? ""}`.trim()
                              : "Prix XAF à vérifier"}
                          )
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex-1">
                    <label
                      htmlFor={`closer-select-${order.id}`}
                      className="mb-1 block text-xs font-semibold text-slate-700"
                    >
                      Closer approuvé à attribuer
                    </label>
                    <select
                      id={`closer-select-${order.id}`}
                      value={selectedCloserId}
                      disabled={isBusy || closers.length === 0}
                      onChange={(e) =>
                        setSelectedCloserByOrder((prev) => ({
                          ...prev,
                          [order.id]: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest disabled:bg-slate-100"
                    >
                      <option value="">
                        — Choisir un Closer approuvé —
                      </option>
                      {closers.map((closer) => {
                        const location = [closer.city, closer.district]
                          .filter(Boolean)
                          .join(" / ");
                        return (
                          <option key={closer.id} value={closer.id}>
                            {closer.full_name} ({closer.phone}
                            {location ? ` • ${location}` : ""})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy || !selectedCloserId || closers.length === 0}
                    onClick={() => handleAssign(order.id)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-forest px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 sm:mt-5"
                  >
                    <UserCheck className="h-4 w-4" />
                    {isBusy ? "Attribution..." : "Attribuer au Closer"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
