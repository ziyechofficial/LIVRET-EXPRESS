"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Headphones,
  Lock,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  QrCode,
  RotateCcw,
  ShieldAlert,
  Truck,
  Warehouse,
  X,
  XCircle,
} from "lucide-react";
import {
  courierUpdateDeliveryStepAction,
  proposeCourierFeeAction,
  recordCourierProofAction,
  requestCourierPayoutAction,
} from "@/actions/courier";
import { getDeliveryProofSignedUrlAction } from "@/actions/dispatch";
import { DeliveryProofCapture } from "@/components/deliveries/delivery-proof-capture";
import { uploadPrivateDeliveryProof } from "@/lib/deliveries/upload-proof";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import {
  COURIER_TRANSLATIONS,
  ORDER_STATUS_LABELS_BY_LANG,
} from "@/lib/i18n/app-translations";
import { useAppLanguage } from "@/lib/i18n/translations";
import type {
  CollectionMethod,
  CourierFeeStatus,
  Database,
  OrderStatus,
  PaymentProvider,
  ProofType,
} from "@/types/database.types";

type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type WarehouseRow = Database["public"]["Tables"]["warehouses"]["Row"];
type FeeHistoryRow =
  Database["public"]["Tables"]["delivery_fee_history"]["Row"];
type ProofRow = Database["public"]["Tables"]["delivery_proofs"]["Row"];
type DeliveryEventRow = Database["public"]["Tables"]["delivery_events"]["Row"];
type CashReconciliationRow =
  Database["public"]["Tables"]["cash_reconciliations"]["Row"];
type PayoutRow = Database["public"]["Tables"]["payouts"]["Row"];

export interface CourierFinancialRulesSummary {
  has_accounting_rule: boolean;
  rule_name: string | null;
  max_courier_cash_holding_xaf: number | null;
  failed_delivery_courier_pct: number | null;
}

interface CourierWorkspaceViewProps {
  courierId: string;
  courierName: string;
  isMergedCloser?: boolean;
  todayIsoPrefix: string;
  monthIsoPrefix: string;
  deliveries: DeliveryRow[];
  orders: OrderRow[];
  orderItems: OrderItemRow[];
  zones: GeoZoneRow[];
  warehouses: WarehouseRow[];
  feeHistory: FeeHistoryRow[];
  proofs: ProofRow[];
  events: DeliveryEventRow[];
  reconciliations: CashReconciliationRow[];
  payouts: PayoutRow[];
  financialRules: CourierFinancialRulesSummary;
}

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

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Nouvelle",
  pending_confirmation: "À confirmer",
  confirmed: "Confirmée",
  preparing: "En préparation",
  ready_for_pickup: "Prête à récupérer",
  picked_up: "Prise en charge",
  in_transit: "En livraison",
  delivered: "Livrée",
  delivery_failed: "Échec livraison",
  returned_to_warehouse: "Retournée entrepôt",
  returned_to_merchant: "Retournée commerçant",
  canceled: "Annulée",
  refunded: "Remboursée",
};

const FEE_STATUS_META: Record<
  CourierFeeStatus,
  { label: string; classes: string }
> = {
  awaiting_proposal: {
    label: "Tarif à proposer",
    classes: "bg-slate-100 text-slate-800",
  },
  awaiting_approval: {
    label: "En attente d'approbation",
    classes: "bg-brand-orange-soft text-amber-900",
  },
  approved: {
    label: "Tarif approuvé",
    classes: "bg-brand-emerald-soft text-brand-forest",
  },
  rejected: {
    label: "Tarif refusé",
    classes: "bg-red-100 text-red-800",
  },
};

const PROOF_TYPE_LABELS: Record<ProofType, string> = {
  pickup: "Prise en charge",
  delivered: "Livraison réussie",
  delivery_failed: "Échec / tentative",
  returned: "Retour entrepôt",
};

export function CourierWorkspaceView({
  courierId,
  courierName,
  isMergedCloser = false,
  todayIsoPrefix,
  monthIsoPrefix,
  deliveries,
  orders,
  orderItems,
  zones,
  warehouses,
  feeHistory,
  proofs,
  events,
  reconciliations,
  payouts,
  financialRules,
}: CourierWorkspaceViewProps) {
  const router = useRouter();
  const lang = useAppLanguage();
  const t = COURIER_TRANSLATIONS[lang];
  const orderStatusLabels = ORDER_STATUS_LABELS_BY_LANG[lang];
  const isRtl = lang === "ar";
  const [isOnline, setIsOnline] = useState(true);
  const [hideEarnings, setHideEarnings] = useState(false);
  const [deliveryListTab, setDeliveryListTab] = useState<
    "all" | "in_progress" | "to_deliver" | "delivered"
  >("all");
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanQuery, setScanQuery] = useState("");
  const [routeModalOpen, setRouteModalOpen] = useState(false);
  const [feeInputs, setFeeInputs] = useState<Record<string, string>>({});
  const [feeNotes, setFeeNotes] = useState<Record<string, string>>({});
  const [stepNotes, setStepNotes] = useState<Record<string, string>>({});
  const [failedReasons, setFailedReasons] = useState<Record<string, string>>(
    {}
  );
  const [collectionMethods, setCollectionMethods] = useState<
    Record<string, CollectionMethod>
  >({});
  const [cashInputs, setCashInputs] = useState<Record<string, string>>({});
  const [proofFiles, setProofFiles] = useState<Record<string, File | null>>({});
  const [standaloneProofTypes, setStandaloneProofTypes] = useState<
    Record<string, ProofType>
  >({});
  const [standaloneFiles, setStandaloneFiles] = useState<
    Record<string, File | null>
  >({});
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [payoutAmountInput, setPayoutAmountInput] = useState("");
  const [payoutMethodInput, setPayoutMethodInput] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "warning" | "error";
    message: string;
  } | null>(null);

  const orderMap = useMemo(
    () => new Map(orders.map((o) => [o.id, o])),
    [orders]
  );
  const zoneMap = new Map(zones.map((z) => [z.id, z]));
  const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));

  const awaitingFeeMissions = deliveries.filter((d) => {
    const o = orderMap.get(d.order_id);
    return (
      o?.status === "ready_for_pickup" &&
      (d.fee_status !== "approved" || d.approved_fee_xaf === null)
    );
  });

  const activeRouteMissions = deliveries.filter((d) => {
    const o = orderMap.get(d.order_id);
    if (!o) return false;
    return (
      (o.status === "ready_for_pickup" && d.fee_status === "approved") ||
      o.status === "picked_up" ||
      o.status === "in_transit" ||
      o.status === "delivery_failed"
    );
  });

  const closedMissions = deliveries.filter((d) => {
    const o = orderMap.get(d.order_id);
    return (
      o &&
      !awaitingFeeMissions.some((m) => m.id === d.id) &&
      !activeRouteMissions.some((m) => m.id === d.id)
    );
  });

  const totalCashCollected = deliveries.reduce(
    (sum, d) => sum + (d.cash_collected_xaf ?? 0),
    0
  );
  const totalCashReconciled = reconciliations.reduce(
    (sum, r) => sum + (r.received_cash_xaf ?? 0),
    0
  );
  const netCashInCustody = Math.max(0, totalCashCollected - totalCashReconciled);
  const totalApprovedFeesOnDelivered = deliveries.reduce((sum, d) => {
    const o = orderMap.get(d.order_id);
    if (o?.status === "delivered" && d.approved_fee_xaf) {
      return sum + d.approved_fee_xaf;
    }
    return sum;
  }, 0);

  const deliveredDeliveries = deliveries.filter(
    (d) => orderMap.get(d.order_id)?.status === "delivered"
  );
  const toDeliverDeliveries = deliveries.filter((d) => {
    const st = orderMap.get(d.order_id)?.status;
    return st === "ready_for_pickup" || st === "picked_up" || st === "in_transit";
  });
  const inProgressDeliveries = deliveries.filter((d) => {
    const st = orderMap.get(d.order_id)?.status;
    return st === "picked_up" || st === "in_transit";
  });
  const returnsDeliveries = deliveries.filter((d) => {
    const st = orderMap.get(d.order_id)?.status;
    return (
      st === "delivery_failed" ||
      st === "returned_to_warehouse" ||
      st === "returned_to_merchant"
    );
  });

  const todayDeliveredDeliveries = deliveredDeliveries.filter((d) => {
    const refDate = d.delivered_at ?? d.updated_at ?? d.created_at;
    return toNdjamenaDayKey(refDate) === todayIsoPrefix;
  });
  const todayEarningsXaf = todayDeliveredDeliveries.reduce(
    (sum, d) => sum + (d.approved_fee_xaf ?? 0),
    0
  );
  const monthEarningsXaf = deliveredDeliveries
    .filter((d) => {
      const refDate = d.delivered_at ?? d.updated_at ?? d.created_at;
      return toNdjamenaDayKey(refDate).startsWith(monthIsoPrefix);
    })
    .reduce((sum, d) => sum + (d.approved_fee_xaf ?? 0), 0);

  const filteredListDeliveries = useMemo(() => {
    const base =
      deliveryListTab === "in_progress"
        ? inProgressDeliveries
        : deliveryListTab === "to_deliver"
          ? toDeliverDeliveries
          : deliveryListTab === "delivered"
            ? deliveredDeliveries
            : deliveries;
    return base.slice(0, 6);
  }, [
    deliveries,
    deliveredDeliveries,
    deliveryListTab,
    inProgressDeliveries,
    toDeliverDeliveries,
  ]);

  const scannedMatches = useMemo(() => {
    const q = scanQuery.trim().toLowerCase();
    if (!q) return [];
    return deliveries.filter((d) => {
      const o = orderMap.get(d.order_id);
      if (!o) return false;
      return (
        o.tracking_code.toLowerCase().includes(q) ||
        (o.customer_name ?? "").toLowerCase().includes(q) ||
        (o.customer_phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [deliveries, orderMap, scanQuery]);

  const firstName = courierName.split(" ")[0] || t.workspaceTitle;

  const missingSettingsMessages: string[] = [];
  if (!financialRules.has_accounting_rule) {
    missingSettingsMessages.push(t.ruleMissingGeneral);
  } else {
    if (financialRules.max_courier_cash_holding_xaf === null) {
      missingSettingsMessages.push(t.ruleMissingCashCap);
    }
    if (financialRules.failed_delivery_courier_pct === null) {
      missingSettingsMessages.push(t.ruleMissingFailedPct);
    }
  }

  const handleProposeFee = async (delivery: DeliveryRow) => {
    const raw = feeInputs[delivery.id]?.trim() ?? "";
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setFeedback({
        type: "error",
        message:
          "Saisissez un tarif entier strictement positif en FCFA avant d'envoyer.",
      });
      return;
    }

    setFeedback(null);
    setBusyKey(`fee-${delivery.id}`);
    try {
      const res = await proposeCourierFeeAction({
        deliveryId: delivery.id,
        proposedFeeXaf: parsed,
        note: feeNotes[delivery.id],
      });
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de soumettre ce tarif.",
        });
        return;
      }
      setFeedback({
        type: "success",
        message: `Tarif de ${formatFcfa(parsed)} proposé. En attente d'approbation avant prise en charge.`,
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleTransition = async (
    delivery: DeliveryRow,
    order: OrderRow,
    targetStatus: Extract<
      OrderStatus,
      | "picked_up"
      | "in_transit"
      | "delivered"
      | "delivery_failed"
      | "returned_to_warehouse"
    >
  ) => {
    setFeedback(null);
    const key = `${delivery.id}-${targetStatus}`;
    const existingProofs = proofs.filter((p) => p.delivery_id === delivery.id);
    const attachedFile = proofFiles[key] ?? null;

    let requiredProofType: ProofType | null = null;
    if (targetStatus === "delivered") requiredProofType = "delivered";
    if (targetStatus === "delivery_failed")
      requiredProofType = "delivery_failed";

    if (
      requiredProofType &&
      !attachedFile &&
      !existingProofs.some((p) => p.proof_type === requiredProofType)
    ) {
      setFeedback({
        type: "error",
        message:
          targetStatus === "delivered"
            ? "Veuillez joindre une photo de preuve de livraison (bucket privé delivery-proofs)."
            : "Veuillez joindre une photo de preuve de tentative / d'échec (bucket privé delivery-proofs).",
      });
      return;
    }

    const collectionMethod: CollectionMethod | null =
      targetStatus === "delivered"
        ? (collectionMethods[delivery.id] ?? "cash")
        : null;

    let cashCollectedXaf: number | null = null;
    if (targetStatus === "delivered") {
      if (collectionMethod === "cash") {
        const rawCash =
          cashInputs[delivery.id]?.trim() ?? String(order.cod_amount_xaf ?? 0);
        const parsedCash = Number(rawCash);
        if (!Number.isInteger(parsedCash) || parsedCash < 0) {
          setFeedback({
            type: "error",
            message:
              "Renseignez un montant d'espèces encaissées entier positif ou nul.",
          });
          return;
        }
        cashCollectedXaf = parsedCash;
      } else {
        cashCollectedXaf = 0;
      }
    }

    if (targetStatus === "delivery_failed") {
      const reason = (failedReasons[delivery.id] ?? "").trim();
      if (reason.length < 3) {
        setFeedback({
          type: "error",
          message:
            "Précisez le motif de l'échec de livraison (3 caractères minimum).",
        });
        return;
      }
    }

    setBusyKey(delivery.id);
    try {
      let proofStoragePath: string | null = null;
      if (attachedFile) {
        const proofType: ProofType =
          targetStatus === "picked_up"
            ? "pickup"
            : targetStatus === "delivered"
              ? "delivered"
              : targetStatus === "delivery_failed"
                ? "delivery_failed"
                : "returned";

        proofStoragePath = await uploadPrivateDeliveryProof({
          courierId,
          deliveryId: delivery.id,
          proofType,
          file: attachedFile,
        });
      }

      const res = await courierUpdateDeliveryStepAction({
        deliveryId: delivery.id,
        targetStatus,
        note: stepNotes[delivery.id],
        failedReason: failedReasons[delivery.id],
        collectionMethod,
        cashCollectedXaf,
        proofStoragePath,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de mettre à jour cette étape.",
        });
        return;
      }

      setProofFiles((prev) => ({ ...prev, [key]: null }));

      if (targetStatus === "delivery_failed" && !res.hasFailedDeliveryPct) {
        setFeedback({
          type: "warning",
          message: t.failedDeliveryNoIndemnity,
        });
      } else {
        setFeedback({
          type: "success",
          message: `${t.statusUpdatedPrefix} ${orderStatusLabels[targetStatus]}.`,
        });
      }

      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Erreur lors du téléversement ou de la mise à jour.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleStandaloneProofUpload = async (delivery: DeliveryRow) => {
    const file = standaloneFiles[delivery.id];
    const proofType = standaloneProofTypes[delivery.id] ?? "pickup";
    if (!file) {
      setFeedback({
        type: "error",
        message: "Sélectionnez une photo avant de déposer la preuve.",
      });
      return;
    }

    setFeedback(null);
    setBusyKey(`proof-${delivery.id}`);
    try {
      const storagePath = await uploadPrivateDeliveryProof({
        courierId,
        deliveryId: delivery.id,
        proofType,
        file,
      });
      const res = await recordCourierProofAction({
        deliveryId: delivery.id,
        proofType,
        storagePath,
      });
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible d'enregistrer la preuve.",
        });
        return;
      }
      setStandaloneFiles((prev) => ({ ...prev, [delivery.id]: null }));
      setFeedback({
        type: "success",
        message: "Preuve photo déposée dans le bucket privé delivery-proofs.",
      });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Erreur lors du téléversement de la preuve.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handlePreviewOwnProof = async (proofId: string) => {
    setFeedback(null);
    setBusyKey(`view-${proofId}`);
    try {
      const res = await getDeliveryProofSignedUrlAction(proofId);
      if (!res.ok || !res.signedUrl) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de générer le lien privé.",
        });
        return;
      }
      setSignedUrls((prev) => ({ ...prev, [proofId]: res.signedUrl! }));
    } finally {
      setBusyKey(null);
    }
  };

  const renderMissionCard = (delivery: DeliveryRow, mode: "fee" | "route" | "closed") => {
    const order = orderMap.get(delivery.order_id);
    if (!order) return null;

    const zone = order.zone_id ? zoneMap.get(order.zone_id) : null;
    const warehouse = order.warehouse_id
      ? warehouseMap.get(order.warehouse_id)
      : null;
    const items = orderItems.filter((i) => i.order_id === order.id);
    const missionProofs = proofs.filter((p) => p.delivery_id === delivery.id);
    const missionEvents = events.filter((e) => e.order_id === order.id);
    const missionFeeHist = feeHistory.filter(
      (h) => h.delivery_id === delivery.id
    );
    const feeMeta = FEE_STATUS_META[delivery.fee_status];
    const waDigits = (order.customer_phone ?? "").replace(/\D/g, "");
    const feeApproved =
      delivery.fee_status === "approved" && delivery.approved_fee_xaf !== null;
    const isBusy = busyKey === delivery.id || busyKey === `fee-${delivery.id}`;

    const selectedMethod = collectionMethods[delivery.id] ?? "cash";

    return (
      <article
        key={delivery.id}
        className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        {/* En-tête mobile-first */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-sm font-bold text-brand-forest">
                {order.tracking_code}
              </span>
              <span className="rounded-full bg-brand-surface px-2.5 py-0.5 text-[11px] font-semibold text-slate-800">
                {ORDER_STATUS_LABELS[order.status]}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${feeMeta.classes}`}
              >
                {feeMeta.label}
              </span>
            </div>

            <h3 className="text-base font-bold text-slate-900">
              {order.customer_name}
            </h3>

            <p className="flex items-start gap-1.5 text-xs text-slate-600">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-orange" />
              <span>
                {zone ? `${zone.city} — ${zone.district}` : "Zone"} •{" "}
                <strong>{order.delivery_landmark}</strong>
              </span>
            </p>

            {warehouse && (
              <p className="flex items-start gap-1.5 text-xs text-slate-600">
                <Warehouse className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-forest" />
                <span>
                  Retrait : {warehouse.name} ({warehouse.district} —{" "}
                  {warehouse.address_landmark})
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="text-right">
              <p className="text-[11px] text-slate-500">À encaisser (COD)</p>
              <p className="text-base font-extrabold text-slate-900">
                {order.cod_amount_xaf !== null
                  ? formatFcfa(order.cod_amount_xaf)
                  : "À vérifier"}
              </p>
              {delivery.approved_fee_xaf ? (
                <p className="text-[11px] font-semibold text-brand-forest">
                  Tarif approuvé : {formatFcfa(delivery.approved_fee_xaf)}
                </p>
              ) : delivery.proposed_fee_xaf ? (
                <p className="text-[11px] text-amber-800">
                  Tarif proposé : {formatFcfa(delivery.proposed_fee_xaf)}
                </p>
              ) : null}
            </div>

            <div className="flex gap-2">
              <a
                href={`tel:${order.customer_phone}`}
                className="inline-flex items-center gap-1 rounded-xl bg-brand-emerald px-3 py-2 text-xs font-semibold text-white"
              >
                <Phone className="h-3.5 w-3.5" />
                Appeler
              </a>
              <a
                href={`https://wa.me/${waDigits}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-brand-emerald bg-brand-emerald-soft/40 px-3 py-2 text-xs font-semibold text-brand-forest"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
            </div>
          </div>
        </div>

        {/* Articles (lecture seule) */}
        {items.length > 0 && (
          <div className="mt-3 rounded-2xl bg-brand-surface p-3 text-xs text-slate-700">
            <p className="mb-1 flex items-center gap-1.5 font-semibold">
              <Package className="h-3.5 w-3.5 text-brand-forest" />
              Contenu du colis (lecture seule)
            </p>
            <ul className="space-y-0.5">
              {items.map((it) => (
                <li key={it.id}>
                  • {it.product_label} × {it.quantity}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Section 1 : Proposition de tarif avant prise en charge */}
        {mode === "fee" && (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                La prise en charge (<code>picked_up</code>) est bloquée tant que
                votre tarif de livraison n’est pas approuvé par la Direction ou
                un Administrateur habilité.
              </span>
            </div>

            {delivery.fee_decision_note && (
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                Note précédente : <strong>{delivery.fee_decision_note}</strong>
              </p>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Votre proposition de tarif (FCFA)
                </label>
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  placeholder="Ex. 1500"
                  value={
                    feeInputs[delivery.id] ??
                    (delivery.proposed_fee_xaf
                      ? String(delivery.proposed_fee_xaf)
                      : "")
                  }
                  onChange={(e) =>
                    setFeeInputs((prev) => ({
                      ...prev,
                      [delivery.id]: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Précision trajet (optionnel)
                </label>
                <input
                  type="text"
                  placeholder="Distance, zone..."
                  value={feeNotes[delivery.id] ?? ""}
                  onChange={(e) =>
                    setFeeNotes((prev) => ({
                      ...prev,
                      [delivery.id]: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-brand-forest"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleProposeFee(delivery)}
              className="w-full rounded-xl bg-brand-forest px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50 sm:w-auto"
            >
              {busyKey === `fee-${delivery.id}`
                ? "Envoi..."
                : delivery.fee_status === "awaiting_approval"
                  ? "Mettre à jour ma proposition"
                  : "Proposer ce tarif"}
            </button>
          </div>
        )}

        {/* Section 2 : Étapes de tournée autorisées */}
        {mode === "route" && (
          <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Note d’étape (optionnel)
              </label>
              <input
                type="text"
                placeholder="Commentaire de tournée..."
                value={stepNotes[delivery.id] ?? ""}
                onChange={(e) =>
                  setStepNotes((prev) => ({
                    ...prev,
                    [delivery.id]: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-forest"
              />
            </div>

            {/* ready_for_pickup + feeApproved -> picked_up */}
            {order.status === "ready_for_pickup" && feeApproved && (
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-brand-emerald-soft/20 p-3.5">
                <p className="text-xs font-bold text-brand-forest">
                  Étape 1 : Prise en charge du colis (tarif approuvé :{" "}
                  {formatFcfa(delivery.approved_fee_xaf ?? 0)})
                </p>
                <DeliveryProofCapture
                  label="Photo de prise en charge (optionnelle)"
                  description="Envoyée uniquement dans le bucket privé delivery-proofs."
                  file={proofFiles[`${delivery.id}-picked_up`] ?? null}
                  onChange={(file) =>
                    setProofFiles((prev) => ({
                      ...prev,
                      [`${delivery.id}-picked_up`]: file,
                    }))
                  }
                  disabled={isBusy}
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleTransition(delivery, order, "picked_up")}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-forest px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  <Truck className="h-4 w-4" />
                  Confirmer prise en charge (picked_up)
                </button>
              </div>
            )}

            {/* picked_up -> in_transit */}
            {order.status === "picked_up" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleTransition(delivery, order, "in_transit")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-3 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
              >
                <Navigation className="h-4 w-4" />
                Démarrer la livraison (in_transit)
              </button>
            )}

            {/* picked_up or in_transit -> delivered OR delivery_failed */}
            {(order.status === "picked_up" || order.status === "in_transit") && (
              <div className="grid gap-4 sm:grid-cols-2">
                {/* Livraison réussie */}
                <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5">
                  <p className="text-xs font-bold text-brand-forest">
                    Livraison réussie (delivered)
                  </p>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Mode d’encaissement
                    </label>
                    <select
                      value={selectedMethod}
                      onChange={(e) =>
                        setCollectionMethods((prev) => ({
                          ...prev,
                          [delivery.id]: e.target.value as CollectionMethod,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="cash">Espèces (Cash)</option>
                      <option value="airtel_money">Airtel Money</option>
                      <option value="moov_money">Moov Money</option>
                      <option value="prepaid">Déjà payée (Prepaid)</option>
                    </select>
                  </div>

                  {selectedMethod === "cash" && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Espèces encaissées (FCFA)
                      </label>
                      <input
                        type="number"
                        min={0}
                        inputMode="numeric"
                        value={
                          cashInputs[delivery.id] ??
                          String(order.cod_amount_xaf ?? 0)
                        }
                        onChange={(e) =>
                          setCashInputs((prev) => ({
                            ...prev,
                            [delivery.id]: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                      />
                    </div>
                  )}

                  <DeliveryProofCapture
                    label="Preuve photo de livraison"
                    description="JPEG, PNG ou WebP (max 10 Mo) — strictement masquée aux commerçants."
                    required
                    file={proofFiles[`${delivery.id}-delivered`] ?? null}
                    onChange={(file) =>
                      setProofFiles((prev) => ({
                        ...prev,
                        [`${delivery.id}-delivered`]: file,
                      }))
                    }
                    disabled={isBusy}
                  />

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleTransition(delivery, order, "delivered")
                    }
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-forest px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Valider livraison réussie
                  </button>
                </div>

                {/* Échec de livraison */}
                <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50/40 p-3.5">
                  <p className="text-xs font-bold text-red-800">
                    Échec de livraison (delivery_failed)
                  </p>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Motif de l’échec <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Client absent, adresse introuvable..."
                      value={failedReasons[delivery.id] ?? ""}
                      onChange={(e) =>
                        setFailedReasons((prev) => ({
                          ...prev,
                          [delivery.id]: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>

                  <DeliveryProofCapture
                    label="Preuve photo d'échec / tentative"
                    description="JPEG, PNG ou WebP (max 10 Mo) dans delivery-proofs."
                    required
                    file={proofFiles[`${delivery.id}-delivery_failed`] ?? null}
                    onChange={(file) =>
                      setProofFiles((prev) => ({
                        ...prev,
                        [`${delivery.id}-delivery_failed`]: file,
                      }))
                    }
                    disabled={isBusy}
                  />

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleTransition(delivery, order, "delivery_failed")
                    }
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    Signaler échec de livraison
                  </button>
                </div>
              </div>
            )}

            {/* picked_up, in_transit, delivery_failed -> returned_to_warehouse */}
            {(order.status === "picked_up" ||
              order.status === "in_transit" ||
              order.status === "delivery_failed") && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-xs font-bold text-slate-800">
                  Retour vers l’entrepôt (returned_to_warehouse)
                </p>
                <DeliveryProofCapture
                  label="Photo de retour entrepôt (optionnelle)"
                  description="Preuve déposée dans le bucket privé delivery-proofs."
                  file={
                    proofFiles[`${delivery.id}-returned_to_warehouse`] ?? null
                  }
                  onChange={(file) =>
                    setProofFiles((prev) => ({
                      ...prev,
                      [`${delivery.id}-returned_to_warehouse`]: file,
                    }))
                  }
                  disabled={isBusy}
                />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    handleTransition(delivery, order, "returned_to_warehouse")
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  Enregistrer retour entrepôt
                </button>
              </div>
            )}

            {/* Dépôt de preuve complémentaire */}
            <div className="space-y-2 rounded-2xl border border-slate-200 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Camera className="h-3.5 w-3.5 text-brand-forest" />
                  Déposer une preuve photo supplémentaire
                </p>
                <select
                  value={standaloneProofTypes[delivery.id] ?? "pickup"}
                  onChange={(e) =>
                    setStandaloneProofTypes((prev) => ({
                      ...prev,
                      [delivery.id]: e.target.value as ProofType,
                    }))
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                >
                  <option value="pickup">Prise en charge</option>
                  <option value="delivered">Livraison</option>
                  <option value="delivery_failed">Échec</option>
                  <option value="returned">Retour</option>
                </select>
              </div>
              <DeliveryProofCapture
                label="Fichier preuve"
                description="Stocké uniquement dans le bucket privé delivery-proofs."
                file={standaloneFiles[delivery.id] ?? null}
                onChange={(file) =>
                  setStandaloneFiles((prev) => ({
                    ...prev,
                    [delivery.id]: file,
                  }))
                }
                disabled={isBusy}
              />
              {standaloneFiles[delivery.id] && (
                <button
                  type="button"
                  disabled={busyKey === `proof-${delivery.id}`}
                  onClick={() => handleStandaloneProofUpload(delivery)}
                  className="rounded-xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {busyKey === `proof-${delivery.id}`
                    ? "Envoi..."
                    : "Enregistrer cette preuve privée"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Résumé fin de mission + preuves déposées */}
        {(missionProofs.length > 0 ||
          missionFeeHist.length > 0 ||
          missionEvents.length > 0 ||
          mode === "closed") && (
          <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            {delivery.delivered_at && (
              <p className="font-medium text-brand-forest">
                Livrée le {formatNdjamenaDate(delivery.delivered_at)} • Mode :{" "}
                {delivery.collection_method ?? "—"} • Espèces :{" "}
                {formatFcfa(delivery.cash_collected_xaf)}
              </p>
            )}
            {delivery.failed_reason && (
              <p className="font-medium text-red-700">
                Motif d’échec : {delivery.failed_reason}
              </p>
            )}

            {missionProofs.length > 0 && (
              <div className="rounded-2xl bg-brand-surface p-3">
                <p className="mb-1.5 font-semibold text-slate-800">
                  Vos preuves privées déposées ({missionProofs.length})
                </p>
                <div className="space-y-2">
                  {missionProofs.map((proof) => (
                    <div key={proof.id} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          • {PROOF_TYPE_LABELS[proof.proof_type]} (
                          {formatNdjamenaDate(proof.created_at)})
                        </span>
                        <button
                          type="button"
                          disabled={busyKey === `view-${proof.id}`}
                          onClick={() => handlePreviewOwnProof(proof.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-forest"
                        >
                          <Eye className="h-3 w-3" />
                          {signedUrls[proof.id] ? "Actualiser" : "Aperçu privé"}
                        </button>
                      </div>
                      {signedUrls[proof.id] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={signedUrls[proof.id]}
                          alt={`Preuve ${proof.proof_type}`}
                          className="max-h-48 rounded-xl border border-slate-200 object-cover"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {missionEvents.length > 0 && (
              <details className="rounded-2xl bg-slate-50 px-3 py-2">
                <summary className="cursor-pointer font-semibold text-slate-700">
                  Historique des étapes ({missionEvents.length})
                </summary>
                <ul className="mt-1.5 space-y-1">
                  {missionEvents.map((ev) => (
                    <li key={ev.id}>
                      • {formatNdjamenaDate(ev.created_at)} —{" "}
                      <strong>{ORDER_STATUS_LABELS[ev.status]}</strong>
                      {ev.note ? ` : ${ev.note}` : ""}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="space-y-6">
      {isMergedCloser ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F5B700]/60 bg-[#071124] px-4 py-3 text-white shadow-sm">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#F5B700] text-[#071124]">
              <Headphones className="h-4 w-4" />
            </span>
            <div>
              <p className="font-extrabold">
                {t.mergedWorkspaceBannerTitle}
              </p>
              <p className="text-[11px] text-slate-300">
                {t.mergedWorkspaceBannerBody}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/closer"
              className="rounded-xl bg-[#F5B700] px-3 py-1.5 text-xs font-extrabold text-[#071124] hover:bg-[#e0a800]"
            >
              {t.openCloserSpace}
            </Link>
          </div>
        </section>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-2.5 text-xs text-slate-600">
          <span>{t.cumulCloserNotice}</span>
          <Link
            href="/inscription?mode=cumul"
            className="inline-flex items-center gap-1 font-bold text-[#1D63DC] hover:underline"
          >
            <Headphones className="h-3.5 w-3.5" />
            {t.cumulCloserLink}
          </Link>
        </div>
      )}

      {/* Cockpit Espace Livreur fidèle à la maquette mobile & bureau */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Colonne gauche : Accueil Livreur, KPI, Gains du jour & Scan */}
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold text-[#071124]">
                {t.workspaceTitle}
              </h1>
              <p className="text-xs text-slate-600">
                {t.greeting(firstName)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setIsOnline((v) => !v)}
              aria-pressed={isOnline}
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                isOnline
                  ? "bg-[#16A34A] text-white"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              <span>{isOnline ? t.online : t.paused}</span>
              <span
                className={`h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
                  isOnline ? "translate-x-0.5" : "-translate-x-0.5"
                }`}
              />
            </button>
          </div>

          {/* Mini Bannière Hero */}
          <div className="relative overflow-hidden rounded-2xl bg-[#071124] px-5 py-5 text-white">
            <div className="pointer-events-none absolute inset-y-0 end-0 w-2/3 opacity-65">
              <Image
                src="/images/hero-livret-express.jpg"
                alt="LIVRET EXPRESS"
                fill
                sizes="(max-width: 768px) 100vw, 480px"
                className="object-cover object-right"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#071124] via-[#071124]/85 to-transparent" />
            </div>
            <div className="relative z-10 max-w-[240px]">
              <p className="text-lg font-black italic tracking-tight" dir="ltr">
                <span className="text-white">LIVRET </span>
                <span className="text-[#F5B700]">EXPRESS</span>
              </p>
              <p className="mt-1 text-xs font-medium text-slate-200">
                {t.bannerTagline}
              </p>
            </div>
          </div>

          {/* 4 cartes KPI 2x2 lisibles sans coupure de texte */}
          <div className="grid grid-cols-2 gap-3">
            <a
              href="#missions"
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5 transition hover:border-[#1D63DC]"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D63DC] text-white">
                <Package className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-[#071124]">
                  {toDeliverDeliveries.length + awaitingFeeMissions.length}
                </p>
                <p className="text-[11px] font-semibold leading-snug text-slate-600">
                  {t.kpiToDeliver}
                </p>
              </div>
            </a>

            <a
              href="#tournee"
              className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-3.5 transition hover:border-[#16A34A]"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#16A34A] text-white">
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-[#071124]">
                  {deliveredDeliveries.length}
                </p>
                <p className="text-[11px] font-semibold leading-snug text-slate-600">
                  {t.kpiDelivered}
                </p>
              </div>
            </a>

            <a
              href="#tournee"
              className="flex items-center gap-3 rounded-2xl border border-amber-100 bg-amber-50/40 p-3.5 transition hover:border-[#F5B700]"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5B700] text-[#071124]">
                <Clock className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-[#071124]">
                  {inProgressDeliveries.length}
                </p>
                <p className="text-[11px] font-semibold leading-snug text-slate-600">
                  {t.kpiInProgress}
                </p>
              </div>
            </a>

            <a
              href="#tournee"
              className="flex items-center gap-3 rounded-2xl border border-red-100 bg-red-50/40 p-3.5 transition hover:border-red-500"
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white">
                <RotateCcw className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xl font-black text-[#071124]">
                  {returnsDeliveries.length}
                </p>
                <p className="text-[11px] font-semibold leading-snug text-slate-600">
                  {t.kpiReturns}
                </p>
              </div>
            </a>
          </div>

          {/* Mes gains du jour */}
          <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#071124]">
                <BarChart3 className="h-4 w-4 text-[#071124]" />
                <span>{t.todayEarningsTitle}</span>
              </div>
              <button
                type="button"
                onClick={() => setHideEarnings((v) => !v)}
                aria-label={hideEarnings ? t.showEarnings : t.hideEarnings}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 hover:text-[#071124]"
              >
                {hideEarnings ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>

            <div className="mt-2.5 flex items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF3CC] text-[#B45309]">
                <Coins className="h-5 w-5" />
              </span>
              <div>
                <p className="text-2xl font-black text-[#071124]" dir="ltr">
                  {hideEarnings ? "•••••• FCFA" : formatFcfa(todayEarningsXaf)}
                </p>
                <p className="text-[11px] text-slate-600">
                  {t.todayDeliveredSummary(todayDeliveredDeliveries.length)} •{" "}
                  {t.cashInHandLabel}{" "}
                  <strong dir="ltr">
                    {hideEarnings ? "••••" : formatFcfa(netCashInCustody)}
                  </strong>
                </p>
              </div>
            </div>
          </div>

          {/* Ce mois & Total livraisons */}
          <div className="grid grid-cols-2 gap-3">
            <a
              href="#caisse"
              className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-[#1D63DC]"
            >
              <Calendar className="h-5 w-5 shrink-0 text-[#071124]" />
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500">{t.thisMonthLabel}</p>
                <p className="truncate text-sm font-extrabold text-[#071124]" dir="ltr">
                  {hideEarnings ? "•••••• FCFA" : formatFcfa(monthEarningsXaf)}
                </p>
              </div>
            </a>

            <a
              href="#caisse"
              className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-[#1D63DC]"
            >
              <Truck className="h-5 w-5 shrink-0 text-[#071124]" />
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500">
                  {t.totalDeliveriesLabel}
                </p>
                <p className="text-sm font-extrabold text-[#071124]">
                  {deliveredDeliveries.length}
                </p>
              </div>
            </a>
          </div>

          {/* Bouton Scanner un colis */}
          <button
            type="button"
            onClick={() => setScanModalOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F5B700] px-5 py-3.5 text-sm font-extrabold text-[#071124] shadow-sm transition hover:brightness-95"
          >
            <QrCode className="h-5 w-5" />
            <span>{t.scanParcelBtn}</span>
          </button>
        </div>

        {/* Colonne droite : Mes livraisons (Aujourd'hui) */}
        <div className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:col-span-6">
          <div className="bg-[#071124] px-5 py-4 text-white">
            <h2 className="text-base font-extrabold">
              {t.myDeliveriesTodayTitle}
            </h2>
          </div>

          {/* Onglets de filtre */}
          <div className="flex flex-wrap gap-1.5 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            {[
              { id: "all" as const, label: t.tabAll(deliveries.length) },
              {
                id: "in_progress" as const,
                label: t.tabInProgress(inProgressDeliveries.length),
              },
              {
                id: "to_deliver" as const,
                label: t.tabToDeliver(toDeliverDeliveries.length),
              },
              {
                id: "delivered" as const,
                label: t.tabDelivered(deliveredDeliveries.length),
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDeliveryListTab(tab.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  deliveryListTab === tab.id
                    ? "bg-[#F5B700] text-[#071124] shadow-sm"
                    : "bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-2.5 p-4">
            {filteredListDeliveries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
                {t.emptyDeliveryList}
              </div>
            ) : (
              filteredListDeliveries.map((del) => {
                const o = orderMap.get(del.order_id);
                if (!o) return null;
                const zone = o.zone_id ? zoneMap.get(o.zone_id) : null;
                const badge =
                  o.status === "delivered"
                    ? {
                        label: t.badgeDelivered,
                        cls: "bg-[#16A34A] text-white",
                      }
                    : o.status === "picked_up" || o.status === "in_transit"
                      ? {
                          label: t.badgeInProgress,
                          cls: "bg-[#FFF3CC] text-[#92400E]",
                        }
                      : o.status === "delivery_failed" ||
                          o.status === "returned_to_warehouse" ||
                          o.status === "returned_to_merchant"
                        ? {
                            label: t.badgeReturnFailed,
                            cls: "bg-red-100 text-red-800",
                          }
                        : {
                            label: t.badgeToDeliver,
                            cls: "bg-[#1D63DC] text-white",
                          };

                const targetAnchor =
                  o.status === "ready_for_pickup" &&
                  del.fee_status !== "approved"
                    ? "#missions"
                    : "#tournee";

                return (
                  <a
                    key={del.id}
                    href={targetAnchor}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 transition hover:border-[#1D63DC] hover:bg-blue-50/20"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF3CC] text-[#92400E]">
                        <Package className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-mono text-xs font-extrabold text-[#071124]" dir="ltr">
                          {o.tracking_code}
                        </p>
                        <p className="truncate text-xs font-semibold text-slate-700">
                          {o.customer_name || t.customerFallback}
                        </p>
                        <p className="text-[11px] text-slate-500" dir="ltr">
                          {o.customer_phone || t.phoneMissing}
                        </p>
                        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                          <MapPin className="h-3 w-3 text-[#1D63DC]" />
                          {zone ? zone.district : t.zoneUndefined}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-end">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                        <p className="mt-1.5 text-xs font-extrabold text-[#071124]" dir="ltr">
                          {o.cod_amount_xaf != null
                            ? formatFcfa(o.cod_amount_xaf)
                            : t.toVerifyPrice}
                        </p>
                      </div>
                      <ChevronRight
                        className={`h-4 w-4 text-slate-400 ${
                          isRtl ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </a>
                );
              })
            )}
          </div>

          <div className="border-t border-slate-100 p-4">
            <button
              type="button"
              onClick={() => setRouteModalOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-extrabold text-[#1D63DC] shadow-sm transition hover:border-[#1D63DC] hover:bg-blue-50/40"
            >
              <MapPin className="h-4 w-4" />
              <span>{t.viewRouteBtn}</span>
            </button>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-brand-emerald-soft/40 text-brand-forest"
              : feedback.type === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      {/* SECTION 1 : MISSIONS EN ATTENTE DE TARIF */}
      <section id="missions" className="scroll-mt-20 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {t.sectionMissionsTitle(awaitingFeeMissions.length)}
          </h2>
        </div>

        {awaitingFeeMissions.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 shadow-sm">
            {t.sectionMissionsEmpty}
          </div>
        ) : (
          <div className="space-y-4">
            {awaitingFeeMissions.map((d) => renderMissionCard(d, "fee"))}
          </div>
        )}
      </section>

      {/* SECTION 2 : TOURNÉE DU JOUR */}
      <section id="tournee" className="scroll-mt-20 space-y-3">
        <h2 className="text-lg font-bold text-slate-900">
          {t.sectionRouteTitle(activeRouteMissions.length)}
        </h2>

        {activeRouteMissions.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600 shadow-sm">
            Aucune mission active en tournée pour le moment.
          </div>
        ) : (
          <div className="space-y-4">
            {activeRouteMissions.map((d) => renderMissionCard(d, "route"))}
          </div>
        )}
      </section>

      {/* SECTION 3 : FIN DE LIVRAISON, ESPÈCES & RÉGLAGES MÉTIER */}
      <section id="caisse" className="scroll-mt-20 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">
          {t.sectionCashTitle}
        </h2>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{t.codCollectedCard}</p>
            <p className="mt-1 text-xl font-extrabold text-slate-900" dir="ltr">
              {formatFcfa(totalCashCollected)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {t.alreadyReconciled}{" "}
              <span dir="ltr">{formatFcfa(totalCashReconciled)}</span>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{t.cashCapCard}</p>
            <p className="mt-1 text-xl font-extrabold text-slate-900" dir="ltr">
              {financialRules.max_courier_cash_holding_xaf !== null
                ? formatFcfa(financialRules.max_courier_cash_holding_xaf)
                : t.notConfigured}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {t.activeRuleLabel}{" "}
              {financialRules.rule_name ?? t.noActiveRuleLabel}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{t.approvedFeesCard}</p>
            <p className="mt-1 text-xl font-extrabold text-brand-forest" dir="ltr">
              {formatFcfa(totalApprovedFeesOnDelivered)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {t.payoutsCountLabel(payouts.length)}
            </p>
          </div>
        </div>

        {/* Règles financières publiées par la Direction (sans noms techniques internes) */}
        <div className="rounded-3xl border border-amber-300 bg-amber-50 p-5 text-amber-950">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
            <div className="space-y-2 text-xs">
              <p className="text-sm font-bold">{t.rulesCardTitle}</p>

              {missingSettingsMessages.length > 0 ? (
                <ul className="list-disc space-y-1 ps-4">
                  {missingSettingsMessages.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              ) : (
                financialRules.max_courier_cash_holding_xaf !== null &&
                financialRules.failed_delivery_courier_pct !== null && (
                  <p>
                    {t.ruleActiveSummary(
                      financialRules.rule_name ?? "",
                      formatFcfa(financialRules.max_courier_cash_holding_xaf),
                      `${financialRules.failed_delivery_courier_pct}%`
                    )}
                  </p>
                )
              )}

              <p>{t.ruleCashRoleNote}</p>
            </div>
          </div>
        </div>

        {/* Demande de reversement par le Livreur */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-900">
            {t.payoutRequestTitle}
          </h3>
          <p className="mt-1 text-xs text-slate-600">{t.payoutRequestDesc}</p>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setFeedback(null);
              const amt = Number(payoutAmountInput);
              if (!Number.isInteger(amt) || amt <= 0 || !payoutMethodInput) {
                setFeedback({
                  type: "error",
                  message:
                    "Saisissez un montant entier positif (FCFA) et sélectionnez un mode de reversement.",
                });
                return;
              }
              setBusyKey("request-payout");
              try {
                const res = await requestCourierPayoutAction({
                  amountXaf: amt,
                  paymentMethod: payoutMethodInput as PaymentProvider,
                });
                if (!res.ok) {
                  setFeedback({
                    type: "error",
                    message:
                      res.error ??
                      "Impossible d'enregistrer la demande de reversement.",
                  });
                  return;
                }
                setFeedback({
                  type: "success",
                  message:
                    "Demande de reversement enregistrée (en attente de validation et paiement par la Direction).",
                });
                setPayoutAmountInput("");
                setPayoutMethodInput("");
                router.refresh();
              } finally {
                setBusyKey(null);
              }
            }}
            className="mt-4 grid gap-3 sm:grid-cols-3"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {t.payoutAmountLabel}
              </label>
              <input
                type="number"
                min={1}
                disabled={!financialRules.has_accounting_rule || busyKey === "request-payout"}
                placeholder={t.payoutAmountPlaceholder}
                value={payoutAmountInput}
                onChange={(e) => setPayoutAmountInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {t.payoutMethodLabel}
              </label>
              <select
                value={payoutMethodInput}
                disabled={!financialRules.has_accounting_rule || busyKey === "request-payout"}
                onChange={(e) => setPayoutMethodInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                <option value="">{t.payoutChooseMethod}</option>
                <option value="airtel_money">{t.methods.airtel_money}</option>
                <option value="moov_money">{t.methods.moov_money}</option>
                <option value="bank_transfer">{t.methods.bank_transfer}</option>
                <option value="cash_agency">{t.methods.cash_agency}</option>
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={
                  !financialRules.has_accounting_rule ||
                  busyKey === "request-payout"
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#071124] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0d1f3f] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Banknote className="h-4 w-4" />
                {!financialRules.has_accounting_rule
                  ? t.payoutBlockedBtn
                  : busyKey === "request-payout"
                    ? t.payoutSubmittingBtn
                    : t.payoutSubmitBtn}
              </button>
            </div>
          </form>

          {payouts.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs">
              <p className="font-semibold text-slate-800">
                {t.payoutHistoryTitle(payouts.length)}
              </p>
              {payouts.map((p) => {
                const isTrulyPaid =
                  p.status === "paid" &&
                  Boolean(p.paid_at) &&
                  Boolean(p.ledger_transaction_id) &&
                  Boolean(p.external_reference);
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-brand-surface p-3"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        <span dir="ltr">{formatFcfa(p.amount_xaf)}</span> •{" "}
                        {p.payment_method}
                      </p>
                      <p className="text-slate-600">
                        {isTrulyPaid && p.paid_at
                          ? t.payoutPaidOn(
                              formatNdjamenaDate(p.paid_at),
                              p.external_reference ?? ""
                            )
                          : p.status === "rejected"
                            ? t.payoutRejected(p.rejection_reason ?? "—")
                            : p.status === "approved"
                              ? t.payoutApprovedWaiting
                              : t.payoutRequestedWaiting}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Historique des missions terminées */}
      {closedMissions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900">
            {t.closedMissionsTitle(closedMissions.length)}
          </h2>
          <div className="space-y-4">
            {closedMissions.map((d) => renderMissionCard(d, "closed"))}
          </div>
        </section>
      )}

      {/* Modale Scanner / Rechercher un colis par code */}
      {scanModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <QrCode className="h-5 w-5 text-[#F5B700]" />
                <h3 className="text-base font-extrabold text-[#071124]">
                  {t.scanModalTitle}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t.closeBtn}
                onClick={() => setScanModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <input
                type="search"
                autoFocus
                value={scanQuery}
                onChange={(e) => setScanQuery(e.target.value)}
                placeholder={t.scanPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-[#071124] focus:border-[#1D63DC] focus:bg-white focus:outline-none"
              />

              {scanQuery.trim().length > 0 && (
                <div className="max-h-60 space-y-2 overflow-y-auto">
                  {scannedMatches.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
                      {t.scanEmpty}
                    </p>
                  ) : (
                    scannedMatches.map((del) => {
                      const o = orderMap.get(del.order_id);
                      if (!o) return null;
                      return (
                        <a
                          key={del.id}
                          href={
                            o.status === "ready_for_pickup" &&
                            del.fee_status !== "approved"
                              ? "#missions"
                              : "#tournee"
                          }
                          onClick={() => setScanModalOpen(false)}
                          className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs hover:border-[#1D63DC]"
                        >
                          <div>
                            <p className="font-mono font-bold text-[#071124]" dir="ltr">
                              {o.tracking_code}
                            </p>
                            <p className="text-slate-600">
                              {o.customer_name} • {orderStatusLabels[o.status]}
                            </p>
                          </div>
                          <ChevronRight
                            className={`h-4 w-4 text-[#1D63DC] ${
                              isRtl ? "rotate-180" : ""
                            }`}
                          />
                        </a>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modale Itinéraire / Points d'arrêt par quartier */}
      {routeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Navigation className="h-5 w-5 text-[#1D63DC]" />
                <h3 className="text-base font-extrabold text-[#071124]">
                  {t.routeModalTitle} ({toDeliverDeliveries.length})
                </h3>
              </div>
              <button
                type="button"
                aria-label={t.closeBtn}
                onClick={() => setRouteModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto">
              {toDeliverDeliveries.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                  {t.routeModalEmpty}
                </p>
              ) : (
                toDeliverDeliveries.map((del, index) => {
                  const o = orderMap.get(del.order_id);
                  if (!o) return null;
                  const z = o.zone_id ? zoneMap.get(o.zone_id) : null;
                  const mapQuery = encodeURIComponent(
                    `${o.delivery_landmark ?? ""} ${z ? `${z.district} ${z.city}` : "N'Djamena Tchad"}`.trim()
                  );
                  return (
                    <div
                      key={del.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-xs"
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#071124] text-[11px] font-bold text-[#F5B700]">
                          {index + 1}
                        </span>
                        <div>
                          <p className="font-bold text-[#071124]">
                            {o.tracking_code} — {o.customer_name || "Client"}
                          </p>
                          <p className="text-slate-600">
                            {z ? `${z.city} (${z.district})` : "Zone à vérifier"}
                            {o.delivery_landmark
                              ? ` • ${o.delivery_landmark}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 rounded-xl bg-blue-50 px-3 py-1.5 font-bold text-[#1D63DC] hover:bg-blue-100"
                      >
                        Carte
                      </a>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
