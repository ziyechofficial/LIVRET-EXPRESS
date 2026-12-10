"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Banknote,
  Camera,
  CheckCircle2,
  Eye,
  Lock,
  MapPin,
  Package,
  ShieldCheck,
  Store,
  Truck,
  XCircle,
} from "lucide-react";
import {
  assignOrderToCourierAction,
  decideCourierFeeAction,
  getDeliveryProofSignedUrlAction,
} from "@/actions/dispatch";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type {
  CourierFeeStatus,
  Database,
  OrderStatus,
  ProofType,
} from "@/types/database.types";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
type FeeHistoryRow =
  Database["public"]["Tables"]["delivery_fee_history"]["Row"];
type ProofRow = Database["public"]["Tables"]["delivery_proofs"]["Row"];
type StoreSummary = Pick<
  Database["public"]["Tables"]["stores"]["Row"],
  "id" | "name" | "city" | "district"
>;
export type CourierProfileSummary = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "phone" | "city" | "district"
>;

interface DispatchCouriersBoardProps {
  canDispatch: boolean;
  canApproveFees: boolean;
  canViewProofs: boolean;
  unassignedReadyOrders: OrderRow[];
  deliveries: DeliveryRow[];
  missionOrders: OrderRow[];
  couriers: CourierProfileSummary[];
  orderItems: OrderItemRow[];
  zones: GeoZoneRow[];
  stores: StoreSummary[];
  feeHistory: FeeHistoryRow[];
  proofs: ProofRow[];
}

const FEE_STATUS_META: Record<
  CourierFeeStatus,
  { label: string; classes: string }
> = {
  awaiting_proposal: {
    label: "Tarif à proposer par le Livreur",
    classes: "bg-slate-100 text-slate-700",
  },
  awaiting_approval: {
    label: "Tarif proposé — à approuver",
    classes: "bg-brand-orange-soft text-amber-900",
  },
  approved: {
    label: "Tarif approuvé (remise débloquée)",
    classes: "bg-brand-emerald-soft text-brand-forest",
  },
  rejected: {
    label: "Tarif refusé",
    classes: "bg-red-100 text-red-800",
  },
};

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Nouvelle",
  pending_confirmation: "À confirmer",
  confirmed: "Confirmée",
  preparing: "En préparation",
  ready_for_pickup: "Prête à être prise en charge",
  picked_up: "Prise en charge",
  in_transit: "En livraison",
  delivered: "Livrée",
  delivery_failed: "Échec livraison",
  returned_to_warehouse: "Retournée entrepôt",
  returned_to_merchant: "Retournée commerçant",
  canceled: "Annulée",
  refunded: "Remboursée",
};

const PROOF_TYPE_LABELS: Record<ProofType, string> = {
  pickup: "Prise en charge",
  delivered: "Livraison réussie",
  delivery_failed: "Échec / tentative",
  returned: "Retour entrepôt",
};

export function DispatchCouriersBoard({
  canDispatch,
  canApproveFees,
  canViewProofs,
  unassignedReadyOrders,
  deliveries,
  missionOrders,
  couriers,
  orderItems,
  zones,
  stores,
  feeHistory,
  proofs,
}: DispatchCouriersBoardProps) {
  const router = useRouter();
  const initialTab = canDispatch
    ? "assign"
    : canApproveFees
      ? "fees"
      : "proofs";
  const [tab, setTab] = useState<"assign" | "fees" | "proofs">(initialTab);
  const [selectedCourierByOrder, setSelectedCourierByOrder] = useState<
    Record<string, string>
  >({});
  const [feeInputByDelivery, setFeeInputByDelivery] = useState<
    Record<string, string>
  >({});
  const [noteByDelivery, setNoteByDelivery] = useState<Record<string, string>>(
    {}
  );
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const zoneMap = new Map(zones.map((z) => [z.id, z]));
  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const courierMap = new Map(couriers.map((c) => [c.id, c]));
  const orderMap = new Map(missionOrders.map((o) => [o.id, o]));

  const handleAssignCourier = async (orderId: string) => {
    const courierId = selectedCourierByOrder[orderId];
    if (!courierId) {
      setFeedback({
        type: "error",
        message: "Sélectionnez un Livreur approuvé avant de valider.",
      });
      return;
    }

    setFeedback(null);
    setBusyKey(orderId);
    try {
      const res = await assignOrderToCourierAction({ orderId, courierId });
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible d'affecter ce Livreur.",
        });
        return;
      }

      const chosen = courierMap.get(courierId);
      setFeedback({
        type: "success",
        message: `Commande ${res.trackingCode ?? ""} affectée au Livreur ${
          chosen?.full_name ?? ""
        }. Statut tarif : en attente de proposition avant remise (picked_up).`,
      });
      setSelectedCourierByOrder((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleFeeDecision = async (
    delivery: DeliveryRow,
    decision: "approve" | "reject"
  ) => {
    setFeedback(null);
    const rawAmount = feeInputByDelivery[delivery.id]?.trim();
    let explicitAmount: number | null = null;

    if (rawAmount) {
      const parsed = Number(rawAmount);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        setFeedback({
          type: "error",
          message:
            "Le tarif saisi doit être un nombre entier strictement positif en FCFA.",
        });
        return;
      }
      explicitAmount = parsed;
    } else if (decision === "approve" && delivery.proposed_fee_xaf) {
      explicitAmount = delivery.proposed_fee_xaf;
    }

    if (decision === "approve" && !explicitAmount) {
      setFeedback({
        type: "error",
        message:
          "Aucun tarif proposé par le Livreur : saisissez explicitement le montant approuvé en FCFA (aucun tarif par défaut).",
      });
      return;
    }

    setBusyKey(delivery.id);
    try {
      const res = await decideCourierFeeAction({
        deliveryId: delivery.id,
        decision,
        approvedFeeXaf: explicitAmount,
        note: noteByDelivery[delivery.id],
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de statuer sur ce tarif.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message:
          decision === "approve"
            ? `Tarif Livreur approuvé (${formatFcfa(res.approvedFeeXaf ?? 0)}). La remise au Livreur (picked_up) est désormais débloquée.`
            : "Tarif refusé : le Livreur peut soumettre une nouvelle proposition.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleLoadProofUrl = async (proofId: string) => {
    setFeedback(null);
    setBusyKey(proofId);
    try {
      const res = await getDeliveryProofSignedUrlAction(proofId);
      if (!res.ok || !res.signedUrl) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible d'ouvrir cette preuve privée.",
        });
        return;
      }
      setSignedUrls((prev) => ({ ...prev, [proofId]: res.signedUrl! }));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
              Dispatch Livreurs • Tournées & Preuves privées
            </p>
            <h1 className="mt-1 text-2xl font-bold">
              Affectation Livreurs, Tarifs & Preuves
            </h1>
            <p className="mt-1.5 text-sm text-emerald-100">
              Affectez manuellement les commandes prêtes (
              <code>ready_for_pickup</code>) aux Livreurs approuvés. Aucune
              prise en charge (<code>picked_up</code>) n’est autorisée tant que
              le tarif de livraison n’est pas approuvé.
            </p>
          </div>
          <div className="flex gap-3">
            {canDispatch && (
              <div className="rounded-2xl bg-white/10 px-4 py-3 text-right">
                <p className="text-xs text-emerald-100">Prêtes à affecter</p>
                <p className="text-2xl font-extrabold">
                  {unassignedReadyOrders.length}
                </p>
              </div>
            )}
            <div className="rounded-2xl bg-white/10 px-4 py-3 text-right">
              <p className="text-xs text-emerald-100">Missions actives</p>
              <p className="text-2xl font-extrabold">{deliveries.length}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Onglets selon les permissions granulaires */}
      <div className="flex flex-wrap gap-2">
        {canDispatch && (
          <button
            type="button"
            onClick={() => setTab("assign")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === "assign"
                ? "bg-brand-forest text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            <Truck className="h-3.5 w-3.5" />
            Commandes prêtes ({unassignedReadyOrders.length})
          </button>
        )}
        {(canApproveFees || canDispatch) && (
          <button
            type="button"
            onClick={() => setTab("fees")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === "fees"
                ? "bg-brand-forest text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            <Banknote className="h-3.5 w-3.5" />
            Missions & tarifs ({deliveries.length})
          </button>
        )}
        {canViewProofs && (
          <button
            type="button"
            onClick={() => setTab("proofs")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === "proofs"
                ? "bg-brand-forest text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Preuves photo privées ({proofs.length})
          </button>
        )}
      </div>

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

      {/* TAB 1 : AFFECTATION MANUELLE LIVREUR */}
      {tab === "assign" && canDispatch && (
        <div className="space-y-4">
          {couriers.length === 0 && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
              <div>
                <p className="font-semibold">
                  Aucun Livreur approuvé disponible
                </p>
                <p className="mt-0.5 text-xs">
                  Seuls les comptes ayant le rôle <code>courier</code> et un
                  dossier KYC approuvé peuvent recevoir des missions.
                </p>
              </div>
            </div>
          )}

          {unassignedReadyOrders.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <Truck className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-800">
                Aucune commande prête sans Livreur affecté
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Les commandes confirmées doivent d’abord être marquées{" "}
                <code>ready_for_pickup</code> en entrepôt avant affectation.
              </p>
            </div>
          ) : (
            unassignedReadyOrders.map((order) => {
              const zone = order.zone_id ? zoneMap.get(order.zone_id) : null;
              const store = storeMap.get(order.store_id);
              const items = orderItems.filter((i) => i.order_id === order.id);
              const chosenCourier = selectedCourierByOrder[order.id] ?? "";
              const isBusy = busyKey === order.id;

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
                        <span className="rounded-full bg-brand-emerald-soft px-2.5 py-0.5 text-xs font-semibold text-brand-forest">
                          {ORDER_STATUS_LABELS[order.status]}
                        </span>
                      </div>
                      <h2 className="text-lg font-bold text-slate-900">
                        {order.customer_name} • {order.customer_phone}
                      </h2>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {zone
                            ? `${zone.city} — ${zone.district}`
                            : "Zone"}{" "}
                          ({order.delivery_landmark})
                        </span>
                        {store && (
                          <span className="inline-flex items-center gap-1">
                            <Store className="h-3.5 w-3.5 text-slate-400" />
                            {store.name}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        Prête depuis le{" "}
                        {formatNdjamenaDate(
                          order.prepared_at ?? order.updated_at
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">COD client</p>
                      <p className="text-lg font-extrabold text-slate-900">
                        {order.cod_amount_xaf !== null
                          ? formatFcfa(order.cod_amount_xaf)
                          : "À vérifier"}
                      </p>
                    </div>
                  </div>

                  {items.length > 0 && (
                    <div className="mt-3 rounded-2xl bg-brand-surface p-3">
                      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Package className="h-3.5 w-3.5 text-brand-forest" />
                        Articles
                      </p>
                      <ul className="space-y-0.5 text-xs text-slate-700">
                        {items.map((item) => (
                          <li key={item.id}>
                            • {item.product_label} × {item.quantity}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label
                        htmlFor={`courier-select-${order.id}`}
                        className="mb-1 block text-xs font-semibold text-slate-700"
                      >
                        Livreur approuvé (affectation manuelle sans tarif par
                        défaut)
                      </label>
                      <select
                        id={`courier-select-${order.id}`}
                        value={chosenCourier}
                        disabled={isBusy || couriers.length === 0}
                        onChange={(e) =>
                          setSelectedCourierByOrder((prev) => ({
                            ...prev,
                            [order.id]: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest disabled:bg-slate-100"
                      >
                        <option value="">
                          — Choisir un Livreur approuvé —
                        </option>
                        {couriers.map((c) => {
                          const loc = [c.city, c.district]
                            .filter(Boolean)
                            .join(" / ");
                          return (
                            <option key={c.id} value={c.id}>
                              {c.full_name} ({c.phone}
                              {loc ? ` • ${loc}` : ""})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy || !chosenCourier || couriers.length === 0}
                      onClick={() => handleAssignCourier(order.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-forest px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Truck className="h-4 w-4" />
                      {isBusy ? "Affectation..." : "Affecter au Livreur"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2 : SUIVI DES MISSIONS & APPROBATION DES TARIFS */}
      {tab === "fees" && (canApproveFees || canDispatch) && (
        <div className="space-y-4">
          {deliveries.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
              Aucune mission de livraison créée pour le moment.
            </div>
          ) : (
            deliveries.map((delivery) => {
              const order = orderMap.get(delivery.order_id);
              const courier = courierMap.get(delivery.courier_id);
              const zone = order && order.zone_id ? zoneMap.get(order.zone_id) : null;
              const feeMeta = FEE_STATUS_META[delivery.fee_status];
              const history = feeHistory.filter(
                (h) => h.delivery_id === delivery.id
              );
              const canDecideFee =
                canApproveFees &&
                order?.status === "ready_for_pickup" &&
                delivery.fee_status !== "approved" &&
                !delivery.pickup_at;

              return (
                <div
                  key={delivery.id}
                  className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-brand-forest">
                          {order?.tracking_code ?? delivery.order_id}
                        </span>
                        {order && (
                          <span className="rounded-full bg-brand-surface px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                            {ORDER_STATUS_LABELS[order.status]}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${feeMeta.classes}`}
                        >
                          {feeMeta.label}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-bold text-slate-900">
                        Livreur :{" "}
                        {courier
                          ? `${courier.full_name} (${courier.phone})`
                          : delivery.courier_id}
                      </p>
                      {order && (
                        <p className="text-xs text-slate-600">
                          Client : {order.customer_name} •{" "}
                          {zone
                            ? `${zone.city} — ${zone.district}`
                            : "Zone"}{" "}
                          ({order.delivery_landmark}) • COD :{" "}
                          {order.cod_amount_xaf !== null
                            ? formatFcfa(order.cod_amount_xaf)
                            : "À vérifier"}
                        </p>
                      )}
                    </div>

                    <div className="text-right text-xs">
                      <p className="text-slate-500">
                        Proposé :{" "}
                        <strong className="text-slate-900">
                          {delivery.proposed_fee_xaf
                            ? formatFcfa(delivery.proposed_fee_xaf)
                            : "Non encore proposé"}
                        </strong>
                      </p>
                      <p className="mt-0.5 text-slate-500">
                        Approuvé :{" "}
                        <strong className="text-brand-forest">
                          {delivery.approved_fee_xaf
                            ? formatFcfa(delivery.approved_fee_xaf)
                            : "En attente"}
                        </strong>
                      </p>
                    </div>
                  </div>

                  {order?.status === "ready_for_pickup" &&
                    delivery.fee_status !== "approved" && (
                      <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        Remise au Livreur et passage à <code>picked_up</code>{" "}
                        bloqués jusqu’à approbation du tarif.
                      </div>
                    )}

                  {canDecideFee && (
                    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Tarif approuvé (FCFA)
                          </label>
                          <input
                            type="number"
                            min={1}
                            placeholder={
                              delivery.proposed_fee_xaf
                                ? String(delivery.proposed_fee_xaf)
                                : "Ex. 1500"
                            }
                            value={
                              feeInputByDelivery[delivery.id] ??
                              (delivery.proposed_fee_xaf
                                ? String(delivery.proposed_fee_xaf)
                                : "")
                            }
                            onChange={(e) =>
                              setFeeInputByDelivery((prev) => ({
                                ...prev,
                                [delivery.id]: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-forest"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Note ou motif (obligatoire si refus)
                          </label>
                          <input
                            type="text"
                            placeholder="Commentaire ou motif du refus..."
                            value={noteByDelivery[delivery.id] ?? ""}
                            onChange={(e) =>
                              setNoteByDelivery((prev) => ({
                                ...prev,
                                [delivery.id]: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-forest"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyKey === delivery.id}
                          onClick={() => handleFeeDecision(delivery, "approve")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approuver le tarif
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === delivery.id}
                          onClick={() => handleFeeDecision(delivery, "reject")}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Refuser le tarif
                        </button>
                      </div>
                    </div>
                  )}

                  {history.length > 0 && (
                    <div className="mt-3 rounded-2xl bg-brand-surface p-3 text-xs text-slate-600">
                      <p className="mb-1 font-semibold text-slate-700">
                        Historique des décisions tarifaires
                      </p>
                      <ul className="space-y-1">
                        {history.map((item) => (
                          <li key={item.id}>
                            • {formatNdjamenaDate(item.created_at)} —{" "}
                            <strong>{item.action}</strong> :{" "}
                            {formatFcfa(item.amount_xaf)}
                            {item.note ? ` (${item.note})` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3 : PREUVES PHOTO PRIVÉES (Direction ou can_view_delivery_proofs) */}
      {tab === "proofs" && canViewProofs && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-brand-emerald-soft/40 p-4 text-xs text-brand-forest">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">
                Confidentialité stricte des preuves photographiques
              </p>
              <p className="mt-0.5">
                Stockage privé <code>delivery-proofs</code>. Accès réservé au
                Livreur dépositaire, à la Direction et aux Administrateurs avec{" "}
                <code>can_view_delivery_proofs</code>. Aucun commerçant
                (Standard, PRO, PRO MAX) n’y a accès.
              </p>
            </div>
          </div>

          {proofs.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
              Aucune preuve photographique déposée pour le moment.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {proofs.map((proof) => {
                const order = orderMap.get(proof.order_id);
                const courier = courierMap.get(proof.uploaded_by);
                const signedUrl = signedUrls[proof.id];

                return (
                  <div
                    key={proof.id}
                    className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-brand-forest">
                          {order?.tracking_code ?? proof.order_id}
                        </span>
                        <p className="mt-1 text-sm font-bold text-slate-900">
                          Preuve : {PROOF_TYPE_LABELS[proof.proof_type]}
                        </p>
                        <p className="text-xs text-slate-600">
                          Livreur : {courier?.full_name ?? proof.uploaded_by}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Déposée le {formatNdjamenaDate(proof.created_at)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey === proof.id}
                        onClick={() => handleLoadProofUrl(proof.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-forest px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {busyKey === proof.id
                          ? "Chargement..."
                          : signedUrl
                            ? "Actualiser lien privé"
                            : "Afficher (lien 5 min)"}
                      </button>
                    </div>

                    {signedUrl && (
                      <div className="mt-3 space-y-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={signedUrl}
                          alt={`Preuve ${proof.proof_type}`}
                          className="max-h-64 w-full rounded-2xl border border-slate-200 object-cover"
                        />
                        <a
                          href={signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block text-xs font-semibold text-brand-forest underline"
                        >
                          Ouvrir dans un onglet (URL signée temporaire)
                        </a>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
