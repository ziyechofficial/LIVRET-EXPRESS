"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Package,
  RotateCcw,
  Truck,
  Warehouse,
} from "lucide-react";
import {
  warehouseReportIncidentAction,
  warehouseStockReceiptAction,
  warehouseTransitionOrderAction,
} from "@/actions/warehouse";
import { formatNdjamenaDate } from "@/lib/formatters";
import type { Database, WarehouseIncidentType } from "@/types/database.types";

type WarehouseRow = Database["public"]["Tables"]["warehouses"]["Row"];
type PackagingRow = Database["public"]["Tables"]["packaging_types"]["Row"];
type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type InventoryItemRow = Database["public"]["Tables"]["inventory_items"]["Row"];
type InventoryMovementRow =
  Database["public"]["Tables"]["inventory_movements"]["Row"];
type WarehouseIncidentRow =
  Database["public"]["Tables"]["warehouse_incidents"]["Row"];
type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];

interface AdminWarehouseViewProps {
  warehouses: WarehouseRow[];
  packagingTypes: PackagingRow[];
  products: ProductRow[];
  inventoryItems: InventoryItemRow[];
  movements: InventoryMovementRow[];
  incidents: WarehouseIncidentRow[];
  orders: OrderRow[];
  deliveries: DeliveryRow[];
}

export function AdminWarehouseView({
  warehouses,
  packagingTypes,
  products,
  inventoryItems,
  movements,
  incidents,
  orders,
  deliveries,
}: AdminWarehouseViewProps) {
  const router = useRouter();
  const [tab, setTab] = useState<
    "orders" | "stock" | "returns" | "incidents"
  >("orders");

  // Sélections préparation / emballage
  const [selectedWarehouseByOrder, setSelectedWarehouseByOrder] = useState<
    Record<string, string>
  >({});
  const [selectedPkgByOrder, setSelectedPkgByOrder] = useState<
    Record<string, string>
  >({});
  const [restockByOrder, setRestockByOrder] = useState<Record<string, boolean>>(
    {}
  );

  // Réception stock
  const [receiptProductId, setReceiptProductId] = useState(
    products[0]?.id ?? ""
  );
  const [receiptWarehouseId, setReceiptWarehouseId] = useState(
    warehouses[0]?.id ?? ""
  );
  const [receiptQty, setReceiptQty] = useState("1");
  const [receiptNotes, setReceiptNotes] = useState("");

  // Incident
  const [incidentWarehouseId, setIncidentWarehouseId] = useState(
    warehouses[0]?.id ?? ""
  );
  const [incidentType, setIncidentType] =
    useState<WarehouseIncidentType>("damaged_product");
  const [incidentQty, setIncidentQty] = useState("1");
  const [incidentDesc, setIncidentDesc] = useState("");
  const [incidentOrderId, setIncidentOrderId] = useState("");
  const [incidentProductId, setIncidentProductId] = useState("");
  const [deductDamagedStock, setDeductDamagedStock] = useState(false);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const deliveryMap = new Map(deliveries.map((d) => [d.order_id, d]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));

  const prepOrders = orders.filter(
    (o) =>
      o.status === "confirmed" ||
      o.status === "preparing" ||
      o.status === "ready_for_pickup"
  );

  const returnOrders = orders.filter(
    (o) =>
      o.status === "delivery_failed" ||
      o.status === "returned_to_warehouse" ||
      o.status === "returned_to_merchant"
  );

  const runOrderAction = async (
    order: OrderRow,
    action:
      | "start_preparing"
      | "mark_ready"
      | "handover_to_courier"
      | "receive_return"
      | "return_to_merchant"
  ) => {
    setFeedback(null);
    setBusyKey(order.id);
    try {
      const whId =
        selectedWarehouseByOrder[order.id] ||
        order.warehouse_id ||
        warehouses[0]?.id ||
        null;
      const pkgId = selectedPkgByOrder[order.id] || null;
      const res = await warehouseTransitionOrderAction({
        orderId: order.id,
        action,
        warehouseId: whId,
        packagingTypeId: pkgId,
        restockOnReturn: Boolean(restockByOrder[order.id]),
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Opération refusée.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: "Opération d'entrepôt enregistrée et tracée.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleStockReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusyKey("receipt");
    try {
      const res = await warehouseStockReceiptAction({
        productId: receiptProductId,
        warehouseId: receiptWarehouseId,
        quantity: Number.parseInt(receiptQty, 10) || 0,
        notes: receiptNotes,
      });
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Erreur de réception stock.",
        });
        return;
      }
      setReceiptNotes("");
      setReceiptQty("1");
      setFeedback({
        type: "success",
        message: "Réception de stock enregistrée dans le journal immuable.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleReportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusyKey("incident");
    try {
      const res = await warehouseReportIncidentAction({
        warehouseId: incidentWarehouseId,
        incidentType,
        quantity: Number.parseInt(incidentQty, 10) || 0,
        description: incidentDesc,
        orderId: incidentOrderId || null,
        productId: incidentProductId || null,
        deductDamagedStock,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de signaler l'incident.",
        });
        return;
      }

      setIncidentDesc("");
      setIncidentQty("1");
      setDeductDamagedStock(false);
      setFeedback({
        type: "success",
        message: "Incident enregistré au nom de votre compte Administrateur.",
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <Warehouse className="h-7 w-7 text-brand-orange-amber" />
          <div>
            <h1 className="text-2xl font-bold">
              Entrepôt & Stocks (Espace Administrateur)
            </h1>
            <p className="text-sm text-emerald-100">
              Réception, préparation, emballage, remise au livreur, retours et
              incidents. Chaque action est attribuée à votre compte et immuable.
            </p>
          </div>
        </div>
      </section>

      {warehouses.length === 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          Aucun entrepôt actif n’est encore créé dans <code>warehouses</code>.
          Créez au moins un entrepôt avant de préparer ou réceptionner du stock.
        </div>
      )}

      {/* Onglets */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            {
              id: "orders",
              label: `Préparation & Remise (${prepOrders.length})`,
              icon: Package,
            },
            {
              id: "stock",
              label: `Stocks & Réceptions (${inventoryItems.length})`,
              icon: Boxes,
            },
            {
              id: "returns",
              label: `Retours (${returnOrders.length})`,
              icon: RotateCcw,
            },
            {
              id: "incidents",
              label: `Incidents (${incidents.length})`,
              icon: AlertTriangle,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === item.id
                  ? "bg-brand-forest text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-brand-emerald-soft/40 text-brand-forest"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* TAB 1 : PRÉPARATION, EMBALLAGE & REMISE LIVREUR */}
      {tab === "orders" && (
        <div className="space-y-4">
          {prepOrders.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              Aucune commande confirmée en attente de préparation ou remise.
            </div>
          ) : (
            prepOrders.map((order) => {
              const chosenWh =
                selectedWarehouseByOrder[order.id] ??
                order.warehouse_id ??
                warehouses[0]?.id ??
                "";
              const warehousePkgs = packagingTypes.filter(
                (p) => p.warehouse_id === chosenWh && p.is_active
              );
              const delivery = deliveryMap.get(order.id);
              const feeApproved =
                delivery?.fee_status === "approved" &&
                delivery.approved_fee_xaf !== null;

              return (
                <div
                  key={order.id}
                  className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="font-mono text-sm font-bold text-brand-forest">
                        {order.tracking_code}
                      </span>
                      <span className="ml-2 rounded-full bg-brand-orange-soft px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        {order.status}
                      </span>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {order.customer_name} • {order.delivery_landmark}
                      </p>
                    </div>
                  </div>

                  {(order.status === "confirmed" ||
                    order.status === "preparing") && (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Entrepôt
                        </label>
                        <select
                          value={chosenWh}
                          onChange={(e) =>
                            setSelectedWarehouseByOrder((prev) => ({
                              ...prev,
                              [order.id]: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          {warehouses.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.name} ({w.district})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Emballage (optionnel)
                        </label>
                        <select
                          value={selectedPkgByOrder[order.id] ?? ""}
                          onChange={(e) =>
                            setSelectedPkgByOrder((prev) => ({
                              ...prev,
                              [order.id]: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          <option value="">Sans emballage spécifique</option>
                          {warehousePkgs.map((pkg) => (
                            <option key={pkg.id} value={pkg.id}>
                              {pkg.name} (stock : {pkg.stock_quantity})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {order.status === "confirmed" && (
                      <button
                        type="button"
                        disabled={busyKey === order.id || warehouses.length === 0}
                        onClick={() => runOrderAction(order, "start_preparing")}
                        className="rounded-xl border border-brand-forest bg-white px-4 py-2 text-xs font-semibold text-brand-forest hover:bg-brand-emerald-soft/40 disabled:opacity-50"
                      >
                        Démarrer préparation
                      </button>
                    )}

                    {(order.status === "confirmed" ||
                      order.status === "preparing") && (
                      <button
                        type="button"
                        disabled={busyKey === order.id || warehouses.length === 0}
                        onClick={() => runOrderAction(order, "mark_ready")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-orange px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Marquer prêt & Emballer
                      </button>
                    )}

                    {order.status === "ready_for_pickup" &&
                      (feeApproved ? (
                        <button
                          type="button"
                          disabled={busyKey === order.id}
                          onClick={() =>
                            runOrderAction(order, "handover_to_courier")
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white hover:bg-brand-forest-dark disabled:opacity-50"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          Remettre au livreur
                        </button>
                      ) : (
                        <span className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                          Remise bloquée : en attente d’affectation livreur et
                          d’approbation du tarif de livraison.
                        </span>
                      ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2 : RÉCEPTION & STOCKS */}
      {tab === "stock" && (
        <div className="space-y-6">
          <form
            onSubmit={handleStockReceipt}
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Enregistrer une réception de stock
            </h2>
            {products.length === 0 || warehouses.length === 0 ? (
              <p className="text-sm text-slate-600">
                Un produit actif et un entrepôt actif sont nécessaires pour
                enregistrer une réception.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Produit
                  </label>
                  <select
                    value={receiptProductId}
                    onChange={(e) => setReceiptProductId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Entrepôt
                  </label>
                  <select
                    value={receiptWarehouseId}
                    onChange={(e) => setReceiptWarehouseId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Quantité reçue
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={receiptQty}
                    onChange={(e) => setReceiptQty(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-3">
                  <input
                    type="text"
                    value={receiptNotes}
                    onChange={(e) => setReceiptNotes(e.target.value)}
                    placeholder="Note de réception optionnelle..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={
                busyKey === "receipt" ||
                products.length === 0 ||
                warehouses.length === 0
              }
              className="rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forest-dark disabled:opacity-50"
            >
              Enregistrer l’entrée en stock
            </button>
          </form>

          {/* État actuel des stocks & mouvements */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Stocks actuels ({inventoryItems.length})
            </h3>
            <div className="mt-3 space-y-2 text-sm">
              {inventoryItems.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-brand-surface px-4 py-3"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {productMap.get(item.product_id)?.name ?? item.product_id}
                    </p>
                    <p className="text-xs text-slate-600">
                      {warehouseMap.get(item.warehouse_id)?.name ??
                        item.warehouse_id}
                    </p>
                  </div>
                  <div className="flex gap-3 text-xs font-semibold">
                    <span className="text-brand-forest">
                      Dispo : {item.quantity_available}
                    </span>
                    <span className="text-brand-orange">
                      Réservé : {item.quantity_reserved}
                    </span>
                    <span className="text-red-700">
                      Endommagé : {item.quantity_damaged}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Derniers mouvements immuables ({movements.length})
            </h3>
            <div className="mt-3 space-y-2 text-xs text-slate-700">
              {movements.map((mov) => (
                <div
                  key={mov.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-surface px-3.5 py-2.5"
                >
                  <span>
                    <strong>{mov.movement_type}</strong> ({mov.quantity_delta > 0 ? `+${mov.quantity_delta}` : mov.quantity_delta}) — {mov.notes ?? "—"}
                  </span>
                  <span className="text-slate-500">
                    {formatNdjamenaDate(mov.created_at)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3 : RETOURS */}
      {tab === "returns" && (
        <div className="space-y-4">
          {returnOrders.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              Aucun colis en retour actuellement.
            </div>
          ) : (
            returnOrders.map((order) => (
              <div
                key={order.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-sm font-bold text-brand-forest">
                      {order.tracking_code}
                    </span>
                    <span className="ml-2 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                      {order.status}
                    </span>
                    <p className="mt-1 text-sm text-slate-700">
                      {order.customer_name} • {order.delivery_landmark}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {order.status === "delivery_failed" && (
                      <>
                        <label className="flex items-center gap-1.5 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={Boolean(restockByOrder[order.id])}
                            onChange={(e) =>
                              setRestockByOrder((prev) => ({
                                ...prev,
                                [order.id]: e.target.checked,
                              }))
                            }
                          />
                          Remettre en stock disponible
                        </label>
                        <button
                          type="button"
                          disabled={busyKey === order.id}
                          onClick={() =>
                            runOrderAction(order, "receive_return")
                          }
                          className="rounded-xl bg-brand-orange px-4 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                        >
                          Réceptionner en entrepôt
                        </button>
                      </>
                    )}

                    {order.status === "returned_to_warehouse" && (
                      <button
                        type="button"
                        disabled={busyKey === order.id}
                        onClick={() =>
                          runOrderAction(order, "return_to_merchant")
                        }
                        className="rounded-xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white hover:bg-brand-forest-dark disabled:opacity-50"
                      >
                        Remettre au commerçant
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4 : INCIDENTS & PRODUITS ENDOMMAGÉS */}
      {tab === "incidents" && (
        <div className="space-y-6">
          <form
            onSubmit={handleReportIncident}
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-bold text-slate-900">
              Signaler une anomalie ou un produit endommagé
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Entrepôt *
                </label>
                <select
                  value={incidentWarehouseId}
                  onChange={(e) => setIncidentWarehouseId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Type d’incident *
                </label>
                <select
                  value={incidentType}
                  onChange={(e) =>
                    setIncidentType(e.target.value as WarehouseIncidentType)
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="damaged_product">Produit endommagé</option>
                  <option value="missing_item">Article manquant</option>
                  <option value="packaging_issue">Problème d’emballage</option>
                  <option value="return_anomaly">Anomalie sur retour</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Commande concernée (optionnel)
                </label>
                <select
                  value={incidentOrderId}
                  onChange={(e) => setIncidentOrderId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Aucune</option>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.tracking_code} — {o.customer_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Produit concerné (optionnel)
                </label>
                <select
                  value={incidentProductId}
                  onChange={(e) => setIncidentProductId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Aucun</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Quantité *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={incidentQty}
                  onChange={(e) => setIncidentQty(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={deductDamagedStock}
                    onChange={(e) => setDeductDamagedStock(e.target.checked)}
                  />
                  Sortir cette quantité du stock disponible vers endommagé
                </label>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description détaillée *
                </label>
                <textarea
                  rows={2}
                  required
                  value={incidentDesc}
                  onChange={(e) => setIncidentDesc(e.target.value)}
                  placeholder="Décrivez précisément l'anomalie constatée..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busyKey === "incident" || warehouses.length === 0}
              className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              Signaler l’incident
            </button>
          </form>

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">
              Incidents enregistrés ({incidents.length})
            </h3>
            <div className="mt-3 space-y-2 text-xs">
              {incidents.map((inc) => (
                <div
                  key={inc.id}
                  className="rounded-2xl bg-brand-surface px-4 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {inc.incident_type} (qté : {inc.quantity})
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-slate-700">
                      {inc.status}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700">{inc.description}</p>
                  <p className="mt-0.5 text-slate-500">
                    Signalé le {formatNdjamenaDate(inc.created_at)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
