"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  PackagePlus,
  Plus,
  Store,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  createManualOrderAction,
  createMerchantStoreAction,
  merchantOrderDecisionAction,
} from "@/actions/merchant-orders";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type { Database, OrderStatus } from "@/types/database.types";

type StoreRow = Database["public"]["Tables"]["stores"]["Row"];
type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type AccountingRuleRow = Database["public"]["Tables"]["accounting_rules"]["Row"];

interface DraftItem {
  productId: string;
  productLabel: string;
  quantity: string;
  unitPriceXaf: string;
}

interface MerchantOrdersViewProps {
  subscriptionActive: boolean;
  maxStores: number | null;
  allowsInventory: boolean;
  stores: StoreRow[];
  products: ProductRow[];
  zones: GeoZoneRow[];
  orders: OrderRow[];
  orderItems: OrderItemRow[];
  activeAccountingRule: AccountingRuleRow | null;
  storePrefill: {
    name: string;
    category: string;
    city: string;
    district: string;
    landmark: string;
    phone: string;
  };
}

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Nouvelle",
  pending_confirmation: "Attente confirmation",
  confirmed: "Confirmée",
  preparing: "En préparation",
  ready_for_pickup: "Prête en entrepôt",
  picked_up: "Récupérée",
  in_transit: "En livraison",
  delivered: "Livrée",
  delivery_failed: "Échec livraison",
  returned_to_warehouse: "Retournée entrepôt",
  returned_to_merchant: "Retournée commerçant",
  canceled: "Annulée",
  refunded: "Remboursée",
};

export function MerchantOrdersView({
  subscriptionActive,
  maxStores,
  allowsInventory,
  stores,
  products,
  zones,
  orders,
  orderItems,
  activeAccountingRule,
  storePrefill,
}: MerchantOrdersViewProps) {
  const router = useRouter();

  // Création boutique (si le commerçant n'en a pas encore ou souhaite en ajouter dans son quota)
  const [showStoreForm, setShowStoreForm] = useState(stores.length === 0);
  const [storeName, setStoreName] = useState(storePrefill.name);
  const [storeCategory, setStoreCategory] = useState(storePrefill.category);
  const [storeCity, setStoreCity] = useState(storePrefill.city);
  const [storeDistrict, setStoreDistrict] = useState(storePrefill.district);
  const [storeLandmark, setStoreLandmark] = useState(storePrefill.landmark);
  const [storePhone, setStorePhone] = useState(storePrefill.phone);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [isCreatingStore, setIsCreatingStore] = useState(false);

  // Formulaire de saisie manuelle de commande
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const [confirmationMode, setConfirmationMode] = useState<
    "merchant" | "closer"
  >("merchant");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? "");
  const [deliveryLandmark, setDeliveryLandmark] = useState("");
  const [codAmountXaf, setCodAmountXaf] = useState("0");
  const [items, setItems] = useState<DraftItem[]>([
    { productId: "", productLabel: "", quantity: "1", unitPriceXaf: "0" },
  ]);

  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderSuccess, setOrderSuccess] = useState<string | null>(null);
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const canAddMoreStores =
    subscriptionActive && (maxStores === null || stores.length < maxStores);

  const storeProducts = products.filter((p) => p.store_id === storeId);

  const computedItemsSubtotal = items.reduce((sum, item) => {
    const qty = Number.parseInt(item.quantity, 10) || 0;
    const price = Number.parseInt(item.unitPriceXaf, 10) || 0;
    return sum + Math.max(0, qty) * Math.max(0, price);
  }, 0);

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setStoreError(null);
    setIsCreatingStore(true);
    try {
      const res = await createMerchantStoreAction({
        name: storeName,
        category: storeCategory,
        city: storeCity,
        district: storeDistrict,
        landmark: storeLandmark,
        phone: storePhone,
      });
      if (!res.ok) {
        setStoreError(res.error ?? "Impossible de créer la boutique.");
        return;
      }
      setShowStoreForm(false);
      router.refresh();
    } finally {
      setIsCreatingStore(false);
    }
  };

  const handleItemProductChange = (index: number, productId: string) => {
    const chosen = storeProducts.find((p) => p.id === productId);
    setItems((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? chosen
            ? {
                ...item,
                productId: chosen.id,
                productLabel: chosen.name,
                unitPriceXaf: String(chosen.unit_price_xaf),
              }
            : { ...item, productId: "" }
          : item
      )
    );
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError(null);
    setOrderSuccess(null);

    const parsedCod = Number.parseInt(codAmountXaf, 10);
    if (Number.isNaN(parsedCod) || parsedCod < 0) {
      setOrderError("Montant à encaisser (COD) invalide.");
      return;
    }

    const mappedItems = items.map((item) => ({
      product_id: item.productId || null,
      product_label: item.productLabel,
      quantity: Number.parseInt(item.quantity, 10) || 0,
      unit_price_xaf: Number.parseInt(item.unitPriceXaf, 10) || 0,
    }));

    setIsCreatingOrder(true);
    try {
      const res = await createManualOrderAction({
        storeId,
        confirmationMode,
        customerName,
        customerPhone,
        zoneId,
        deliveryLandmark,
        codAmountXaf: parsedCod,
        items: mappedItems,
      });

      if (!res.ok) {
        setOrderError(res.error ?? "Échec de création de la commande.");
        return;
      }

      setCustomerName("");
      setCustomerPhone("");
      setDeliveryLandmark("");
      setCodAmountXaf("0");
      setItems([
        { productId: "", productLabel: "", quantity: "1", unitPriceXaf: "0" },
      ]);
      setOrderSuccess(
        "Commande enregistrée avec succès (code de suivi généré automatiquement)."
      );
      router.refresh();
    } finally {
      setIsCreatingOrder(false);
    }
  };

  const handleMerchantDecision = async (
    orderId: string,
    action: "confirm" | "cancel"
  ) => {
    setOrderError(null);
    setBusyOrderId(orderId);
    try {
      const res = await merchantOrderDecisionAction({ orderId, action });
      if (!res.ok) {
        setOrderError(res.error ?? "Opération impossible.");
        return;
      }
      router.refresh();
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Mes commandes</h1>
          <p className="text-sm text-slate-600">
            Saisie manuelle et suivi de vos commandes (aucun accès aux photos
            privées des livreurs).
          </p>
        </div>

        {canAddMoreStores && (
          <button
            type="button"
            onClick={() => setShowStoreForm((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-xl border border-brand-forest bg-white px-4 py-2 text-xs font-semibold text-brand-forest hover:bg-brand-emerald-soft/40"
          >
            <Store className="h-4 w-4" />
            {showStoreForm ? "Fermer formulaire boutique" : "Ajouter une boutique"}
          </button>
        )}
      </div>

      {!subscriptionActive && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          Votre abonnement n’est pas actif : la création de nouvelles commandes
          et de boutiques est désactivée, mais votre historique reste consultable
          ci-dessous.{" "}
          <Link href="/abonnement/paiement" className="font-semibold underline">
            Gérer mon abonnement
          </Link>
        </div>
      )}

      {/* Création / initialisation d'une boutique dans le quota du forfait */}
      {showStoreForm && canAddMoreStores && (
        <form
          onSubmit={handleCreateStore}
          className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {stores.length === 0
                ? "Activer votre première boutique"
                : "Nouvelle boutique"}
            </h2>
            <p className="text-xs text-slate-600">
              Quota de votre forfait :{" "}
              {maxStores === null ? "illimité" : `${stores.length} / ${maxStores}`}
              .
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nom de la boutique *
              </label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Téléphone (+235) *
              </label>
              <input
                type="tel"
                required
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ville *
              </label>
              <input
                type="text"
                required
                value={storeCity}
                onChange={(e) => setStoreCity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Quartier *
              </label>
              <input
                type="text"
                required
                value={storeDistrict}
                onChange={(e) => setStoreDistrict(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Point de repère *
              </label>
              <input
                type="text"
                required
                value={storeLandmark}
                onChange={(e) => setStoreLandmark(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Catégorie (optionnel)
              </label>
              <input
                type="text"
                value={storeCategory}
                onChange={(e) => setStoreCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>
          </div>

          {storeError && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
              {storeError}
            </p>
          )}

          <button
            type="submit"
            disabled={isCreatingStore}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forest-dark disabled:opacity-50"
          >
            {isCreatingStore ? "Création..." : "Enregistrer la boutique"}
          </button>
        </form>
      )}

      {/* Formulaire de saisie manuelle de commande */}
      {subscriptionActive && stores.length > 0 && (
        <form
          onSubmit={handleCreateOrder}
          className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-2.5">
            <PackagePlus className="h-5 w-5 text-brand-orange" />
            <h2 className="text-lg font-bold text-slate-900">
              Créer une commande manuelle
            </h2>
          </div>

          {zones.length === 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              Aucune zone géographique active trouvée dans{" "}
              <code>geo_zones</code>. Les Administrateurs doivent d’abord activer
              les zones de livraison.
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Boutique *
              </label>
              <select
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.district})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mode de confirmation *
              </label>
              <select
                value={confirmationMode}
                onChange={(e) =>
                  setConfirmationMode(e.target.value as "merchant" | "closer")
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              >
                <option value="merchant">
                  Confirmation directe par vous-même
                </option>
                <option value="closer">Confirmation par un Closer</option>
              </select>
            </div>

            {confirmationMode === "closer" && !activeAccountingRule && (
              <div className="sm:col-span-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-orange" />
                  <span>
                    Réglage manquant : aucune règle de frais de confirmation (
                    <code>accounting_rules</code>) n’est encore définie par la
                    Direction. Aucun frais de confirmation ni commission Closer
                    ne sera débité/crédité tant que la règle ne sera pas
                    configurée.
                  </span>
                </div>
              </div>
            )}

            {confirmationMode === "closer" && activeAccountingRule && (
              <div className="sm:col-span-2 rounded-2xl bg-brand-surface p-3.5 text-xs text-slate-700">
                Règle active ({activeAccountingRule.rule_name}) : frais de
                confirmation configurés à{" "}
                <strong>
                  {formatFcfa(activeAccountingRule.confirmation_fee_total_xaf)}
                </strong>
                .
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nom du destinataire *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ex. Aminata Oumar"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Téléphone client (+235) *
              </label>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+235 66 12 34 56"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Zone de livraison *
              </label>
              <select
                value={zoneId}
                onChange={(e) => setZoneId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.city} — {z.district}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Montant à encaisser à la livraison (FCFA) *
                </label>
                {computedItemsSubtotal > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setCodAmountXaf(String(computedItemsSubtotal))
                    }
                    className="text-[11px] font-bold text-[#1D63DC] hover:underline"
                  >
                    Appliquer total articles ({formatFcfa(computedItemsSubtotal)})
                  </button>
                )}
              </div>
              <input
                type="number"
                min={0}
                required
                value={codAmountXaf}
                onChange={(e) => setCodAmountXaf(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Point de repère de livraison *
              </label>
              <input
                type="text"
                required
                value={deliveryLandmark}
                onChange={(e) => setDeliveryLandmark(e.target.value)}
                placeholder="Ex. Près de la station, rue pavée..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>
          </div>

          {/* Articles */}
          <div className="space-y-3 rounded-2xl bg-brand-surface p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Articles de la commande
              </p>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    {
                      productId: "",
                      productLabel: "",
                      quantity: "1",
                      unitPriceXaf: "0",
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-brand-forest shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter un article
              </button>
            </div>

            {items.map((item, idx) => (
              <div
                key={idx}
                className="grid gap-2.5 rounded-xl bg-white p-3 sm:grid-cols-12"
              >
                {allowsInventory && storeProducts.length > 0 && (
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] text-slate-500">
                      Produit enregistré (optionnel)
                    </label>
                    <select
                      value={item.productId}
                      onChange={(e) =>
                        handleItemProductChange(idx, e.target.value)
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    >
                      <option value="">Saisie libre</option>
                      {storeProducts.map((prod) => (
                        <option key={prod.id} value={prod.id}>
                          {prod.name} ({formatFcfa(prod.unit_price_xaf)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div
                  className={
                    allowsInventory && storeProducts.length > 0
                      ? "sm:col-span-4"
                      : "sm:col-span-6"
                  }
                >
                  <label className="mb-1 block text-[11px] text-slate-500">
                    Libellé article *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(item.productId)}
                    value={item.productLabel}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, productLabel: e.target.value }
                            : row
                        )
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs disabled:bg-slate-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] text-slate-500">
                    Qté *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={item.quantity}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, quantity: e.target.value } : row
                        )
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>

                <div className="flex items-end gap-1.5 sm:col-span-2">
                  <div className="flex-1">
                    <label className="mb-1 block text-[11px] text-slate-500">
                      Prix unit. (FCFA)
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      disabled={Boolean(item.productId)}
                      value={item.unitPriceXaf}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, unitPriceXaf: e.target.value }
                              : row
                          )
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs disabled:bg-slate-100"
                    />
                  </div>

                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setItems((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Retirer l'article"
                      className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {orderError && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {orderError}
            </p>
          )}
          {orderSuccess && (
            <p className="rounded-xl border border-emerald-200 bg-brand-emerald-soft/50 px-4 py-3 text-sm font-medium text-brand-forest">
              {orderSuccess}
            </p>
          )}

          <button
            type="submit"
            disabled={isCreatingOrder || zones.length === 0}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-orange px-6 py-3 text-sm font-semibold text-white transition hover:bg-amber-600 disabled:opacity-50"
          >
            <PackagePlus className="h-4 w-4" />
            {isCreatingOrder
              ? "Enregistrement..."
              : "Enregistrer la commande"}
          </button>
        </form>
      )}

      {/* Liste des commandes du commerçant */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">
          Historique des commandes ({orders.length})
        </h2>

        {orders.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">
            Aucune commande enregistrée pour le moment.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {orders.map((order) => {
              const itemsForOrder = orderItems.filter(
                (i) => i.order_id === order.id
              );
              const canMerchantDecide =
                order.status === "new" ||
                order.status === "pending_confirmation";

              return (
                <div
                  key={order.id}
                  className="rounded-2xl border border-slate-200 bg-brand-surface p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-brand-forest">
                          {order.tracking_code}
                        </span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {ORDER_STATUS_LABELS[order.status]}
                        </span>
                        <span className="rounded-full bg-brand-orange-soft px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                          {order.confirmation_mode === "closer"
                            ? "Confirmation Closer"
                            : "Confirmation Commerçant"}
                        </span>
                        {order.needs_verification && (
                          <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-800">
                            À vérifier avant confirmation/expédition
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">
                        {order.customer_name ||
                          order.external_customer_name ||
                          "Client externe"}{" "}
                        •{" "}
                        {order.customer_phone ||
                          order.external_customer_phone ||
                          "Téléphone à vérifier"}
                      </p>
                      <p className="text-xs text-slate-600">
                        {!order.zone_id && (
                          <strong className="mr-1.5 text-amber-800">
                            Zone à vérifier •
                          </strong>
                        )}
                        Repère :{" "}
                        {order.delivery_landmark ||
                          order.external_address_text ||
                          "Adresse à vérifier"}{" "}
                        • Créée le {formatNdjamenaDate(order.created_at)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-slate-500">Montant COD</p>
                      <p className="text-base font-bold text-slate-900">
                        {order.cod_amount_xaf !== null
                          ? formatFcfa(order.cod_amount_xaf)
                          : order.external_amount_original !== null
                            ? `${order.external_amount_original} ${order.external_currency || ""} (vérification requise)`
                            : "À vérifier"}
                      </p>
                      <Link
                        href={`/suivi/${encodeURIComponent(order.tracking_code)}`}
                        className="mt-1 inline-block text-xs font-semibold text-brand-forest underline"
                      >
                        Lien suivi public
                      </Link>
                    </div>
                  </div>

                  {itemsForOrder.length > 0 && (
                    <ul className="mt-2.5 space-y-1 border-t border-slate-200/80 pt-2 text-xs text-slate-700">
                      {itemsForOrder.map((it) => (
                        <li key={it.id}>
                          • {it.product_label} × {it.quantity} (
                          {it.unit_price_xaf !== null
                            ? formatFcfa(it.unit_price_xaf)
                            : it.external_unit_price_original !== null
                              ? `${it.external_unit_price_original} ${it.external_currency ?? ""} (prix XAF à vérifier)`.trim()
                              : "Prix XAF à vérifier"}
                          )
                        </li>
                      ))}
                    </ul>
                  )}

                  {canMerchantDecide && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {order.confirmation_mode === "merchant" && (
                        <button
                          type="button"
                          disabled={
                            busyOrderId === order.id ||
                            order.needs_verification
                          }
                          onClick={() =>
                            handleMerchantDecision(order.id, "confirm")
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-forest px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-forest-dark disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {order.needs_verification
                            ? "Vérification requise"
                            : "Confirmer la commande"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() =>
                          handleMerchantDecision(order.id, "cancel")
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Annuler
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
