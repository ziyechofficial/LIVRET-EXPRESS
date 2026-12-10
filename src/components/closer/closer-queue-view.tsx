"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  PhoneOff,
  Search,
  XCircle,
} from "lucide-react";
import { closerProcessOrderAction } from "@/actions/closer";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type { Database, OrderStatus } from "@/types/database.types";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type AccountingRuleRow = Database["public"]["Tables"]["accounting_rules"]["Row"];

interface CloserQueueViewProps {
  orders: OrderRow[];
  orderItems: OrderItemRow[];
  zones: GeoZoneRow[];
  activeAccountingRule: AccountingRuleRow | null;
  initialOrderId?: string;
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

export function CloserQueueView({
  orders,
  orderItems,
  zones,
  activeAccountingRule,
  initialOrderId,
}: CloserQueueViewProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"pending" | "processed">("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string>(
    initialOrderId ?? ""
  );
  const [notesByOrder, setNotesByOrder] = useState<Record<string, string>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "warning" | "error";
    message: string;
  } | null>(null);

  const zoneMap = useMemo(
    () => new Map(zones.map((z) => [z.id, z])),
    [zones]
  );

  const pendingOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status === "new" || o.status === "pending_confirmation"
      ),
    [orders]
  );

  const processedOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status !== "new" && o.status !== "pending_confirmation"
      ),
    [orders]
  );

  const baseList = tab === "pending" ? pendingOrders : processedOrders;

  const displayedOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseList;
    return baseList.filter((o) => {
      const name = (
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
        name.includes(q) ||
        phone.includes(q)
      );
    });
  }, [baseList, searchQuery]);

  const selectedOrder =
    displayedOrders.find((o) => o.id === selectedOrderId) ??
    displayedOrders[0] ??
    null;

  const handleAction = async (
    orderId: string,
    action: "confirm" | "postpone" | "unreachable" | "cancel"
  ) => {
    setFeedback(null);
    setBusyOrderId(orderId);
    try {
      const res = await closerProcessOrderAction({
        orderId,
        action,
        note: notesByOrder[orderId],
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de traiter cette commande.",
        });
        return;
      }

      if (action === "confirm" && !res.commissionCredited) {
        setFeedback({
          type: "warning",
          message:
            "Commande confirmée. Le barème de commission automatique n'est pas encore activé par la Direction.",
        });
      } else {
        setFeedback({
          type: "success",
          message:
            action === "confirm"
              ? "Commande confirmée avec succès."
              : action === "postpone"
                ? "Appel reporté enregistré."
                : action === "unreachable"
                  ? "Client signalé injoignable."
                  : "Commande refusée / annulée.",
        });
      }

      router.refresh();
    } finally {
      setBusyOrderId(null);
    }
  };

  const selectedZone = selectedOrder?.zone_id
    ? zoneMap.get(selectedOrder.zone_id)
    : null;
  const selectedItems = selectedOrder
    ? orderItems.filter((i) => i.order_id === selectedOrder.id)
    : [];
  const selectedPhone =
    selectedOrder?.customer_phone ||
    selectedOrder?.external_customer_phone ||
    "";
  const selectedWaDigits = selectedPhone.replace(/\D/g, "");
  const canActSelected =
    selectedOrder !== null &&
    (selectedOrder.status === "new" ||
      selectedOrder.status === "pending_confirmation");
  const canConfirmSelected =
    canActSelected && !selectedOrder?.needs_verification;

  return (
    <div className="space-y-5">
      {!activeAccountingRule && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            Vous pouvez appeler les clients et confirmer vos commandes. Le
            crédit automatique des commissions sera actif dès validation du
            barème par la Direction.
          </p>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border p-4 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : feedback.type === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Colonne gauche : file d'appels */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-lg font-extrabold text-[#071124]">
              Appels à traiter
            </h1>
            <span className="rounded-full bg-[#071124] px-2.5 py-1 text-xs font-bold text-[#F5B700]">
              {pendingOrders.length} en attente
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab("pending")}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                tab === "pending"
                  ? "bg-[#F5B700] text-[#071124]"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              À appeler ({pendingOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("processed")}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                tab === "processed"
                  ? "bg-[#F5B700] text-[#071124]"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              Déjà traitées ({processedOrders.length})
            </button>
          </div>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Code commande, nom client ou téléphone"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-[#071124] focus:bg-white"
            />
          </div>

          <div className="mt-4 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
            {displayedOrders.length === 0 ? (
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-6 text-center text-sm text-slate-500">
                Aucune commande dans cette file pour le moment.
              </div>
            ) : (
              displayedOrders.map((order) => {
                const isSelected = selectedOrder?.id === order.id;
                const zone = order.zone_id ? zoneMap.get(order.zone_id) : null;
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => setSelectedOrderId(order.id)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      isSelected
                        ? "border-[#071124] bg-[#071124]/5 ring-1 ring-[#071124]"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#1D63DC]">
                        {order.tracking_code}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {STATUS_LABELS[order.status]}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-slate-900">
                      {order.customer_name ||
                        order.external_customer_name ||
                        "Client à vérifier"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {order.customer_phone ||
                        order.external_customer_phone ||
                        "Téléphone à vérifier"}{" "}
                      •{" "}
                      {zone ? `${zone.city} (${zone.district})` : "Zone à vérifier"}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Colonne droite : fiche client & résultat d'appel */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-7">
          {!selectedOrder ? (
            <div className="flex min-h-[340px] flex-col items-center justify-center text-center text-slate-500">
              <Phone className="mb-3 h-10 w-10 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">
                Sélectionnez une commande dans la liste
              </p>
              <p className="mt-1 max-w-sm text-xs">
                Les coordonnées du client, le contenu du colis et les boutons
                de confirmation s&apos;afficheront ici.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-extrabold text-[#1D63DC]">
                      {selectedOrder.tracking_code}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                      {STATUS_LABELS[selectedOrder.status]}
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-xl font-extrabold text-slate-900">
                    {selectedOrder.customer_name ||
                      selectedOrder.external_customer_name ||
                      "Client à vérifier"}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Créée le {formatNdjamenaDate(selectedOrder.created_at)}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs font-semibold text-slate-500">
                    Montant à encaisser
                  </p>
                  <p className="text-xl font-extrabold text-[#071124]">
                    {selectedOrder.cod_amount_xaf !== null
                      ? formatFcfa(selectedOrder.cod_amount_xaf)
                      : selectedOrder.external_amount_original !== null
                        ? `${selectedOrder.external_amount_original} ${selectedOrder.external_currency || ""}`.trim()
                        : "Montant à vérifier"}
                  </p>
                </div>
              </div>

              {/* Coordonnées d'appel direct */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4">
                <div className="space-y-1 text-sm">
                  <p className="font-bold text-slate-900">
                    {selectedPhone || "Téléphone à vérifier"}
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {selectedZone
                        ? `${selectedZone.city} — ${selectedZone.district}`
                        : "Zone à vérifier"}{" "}
                      (
                      {selectedOrder.delivery_landmark ||
                        selectedOrder.external_address_text ||
                        "Adresse à compléter"}
                      )
                    </span>
                  </p>
                </div>

                {selectedWaDigits && (
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`tel:${selectedPhone}`}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Phone className="h-4 w-4" />
                      Appeler
                    </a>
                    <a
                      href={`https://wa.me/${selectedWaDigits}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
                    >
                      <MessageCircle className="h-4 w-4 text-[#16A34A]" />
                      WhatsApp
                    </a>
                  </div>
                )}
              </div>

              {selectedOrder.needs_verification && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                  Données incomplètes ou devise étrangère à vérifier :{" "}
                  <strong>
                    {selectedOrder.verification_note ||
                      "Vérification administrative requise avant confirmation."}
                  </strong>
                </div>
              )}

              {/* Articles */}
              <div className="rounded-2xl border border-slate-200 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <Package className="h-4 w-4" />
                  Articles commandés ({selectedItems.length})
                </div>
                {selectedItems.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Aucun article détaillé enregistré.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-1.5 text-sm text-slate-700">
                    {selectedItems.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span>
                          {item.quantity} × {item.product_label}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {item.unit_price_xaf !== null
                            ? formatFcfa(item.unit_price_xaf)
                            : item.external_unit_price_original !== null
                              ? `${item.external_unit_price_original} ${item.external_currency ?? ""}`.trim()
                              : "À vérifier"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Actions Closer */}
              {canActSelected && (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <label className="block text-xs font-bold text-slate-700">
                    Note d&apos;appel (optionnel)
                  </label>
                  <input
                    type="text"
                    value={notesByOrder[selectedOrder.id] ?? ""}
                    onChange={(e) =>
                      setNotesByOrder((prev) => ({
                        ...prev,
                        [selectedOrder.id]: e.target.value,
                      }))
                    }
                    placeholder="Ex. : Client joignable, livraison souhaitée après 14h"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-[#071124] focus:bg-white"
                  />

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={
                        busyOrderId === selectedOrder.id || !canConfirmSelected
                      }
                      onClick={() => handleAction(selectedOrder.id, "confirm")}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Confirmer la commande
                    </button>

                    <button
                      type="button"
                      disabled={busyOrderId === selectedOrder.id}
                      onClick={() => handleAction(selectedOrder.id, "postpone")}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Clock className="h-4 w-4 text-amber-600" />
                      Reporter l&apos;appel
                    </button>

                    <button
                      type="button"
                      disabled={busyOrderId === selectedOrder.id}
                      onClick={() =>
                        handleAction(selectedOrder.id, "unreachable")
                      }
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <PhoneOff className="h-4 w-4 text-slate-500" />
                      Client injoignable
                    </button>

                    <button
                      type="button"
                      disabled={busyOrderId === selectedOrder.id}
                      onClick={() => handleAction(selectedOrder.id, "cancel")}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Refus / Annuler
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
