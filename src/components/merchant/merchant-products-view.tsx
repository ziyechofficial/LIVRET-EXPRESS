"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Edit3,
  Lock,
  Package,
  PlusCircle,
  Store,
  Warehouse,
} from "lucide-react";
import { upsertMerchantProductAction } from "@/actions/merchant-catalog";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type { Database } from "@/types/database.types";

type StoreRow = Database["public"]["Tables"]["stores"]["Row"];
type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type StoreStockRow =
  Database["public"]["Tables"]["merchant_store_stocks"]["Row"];
type WarehouseRow = Database["public"]["Tables"]["warehouses"]["Row"];
type InventoryItemRow = Database["public"]["Tables"]["inventory_items"]["Row"];
type InventoryMovementRow =
  Database["public"]["Tables"]["inventory_movements"]["Row"];

interface MerchantProductsViewProps {
  subscriptionActive: boolean;
  allowsInventory: boolean;
  planName: string;
  stores: StoreRow[];
  products: ProductRow[];
  storeStocks: StoreStockRow[];
  warehouses: WarehouseRow[];
  warehouseInventory: InventoryItemRow[];
  warehouseMovements: InventoryMovementRow[];
}

export function MerchantProductsView({
  subscriptionActive,
  allowsInventory,
  planName,
  stores,
  products,
  storeStocks,
  warehouses,
  warehouseInventory,
  warehouseMovements,
}: MerchantProductsViewProps) {
  const router = useRouter();

  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [storeId, setStoreId] = useState("");
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [unitPriceXaf, setUnitPriceXaf] = useState("");
  const [storeStockQuantity, setStoreStockQuantity] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const activeStores = stores.filter((s) => s.is_active);
  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const storeStockMap = new Map(storeStocks.map((s) => [s.product_id, s]));
  const warehouseMap = new Map(warehouses.map((w) => [w.id, w]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const invItemToProductId = new Map(
    warehouseInventory.map((i) => [i.id, i.product_id])
  );

  const resetForm = () => {
    setEditingProductId(null);
    setStoreId("");
    setName("");
    setSku("");
    setUnitPriceXaf("");
    setStoreStockQuantity("");
    setIsActive(true);
  };

  const startEdit = (product: ProductRow) => {
    setFeedback(null);
    const ownStock = storeStockMap.get(product.id);
    setEditingProductId(product.id);
    setStoreId(product.store_id);
    setName(product.name);
    setSku(product.sku ?? "");
    setUnitPriceXaf(String(product.unit_price_xaf));
    setStoreStockQuantity(String(ownStock?.quantity ?? 0));
    setIsActive(product.is_active);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (!allowsInventory || !subscriptionActive) {
      setFeedback({
        type: "error",
        message:
          "Un forfait PRO ou PRO MAX avec abonnement actif est requis pour gérer votre catalogue.",
      });
      return;
    }

    const parsedPrice = Number(unitPriceXaf);
    const parsedQty = Number(storeStockQuantity);
    if (
      !storeId ||
      unitPriceXaf.trim() === "" ||
      storeStockQuantity.trim() === "" ||
      !Number.isInteger(parsedPrice) ||
      parsedPrice < 0 ||
      !Number.isInteger(parsedQty) ||
      parsedQty < 0
    ) {
      setFeedback({
        type: "error",
        message:
          "Sélectionnez une boutique et renseignez un prix unitaire et un stock boutique entiers (positifs ou nuls).",
      });
      return;
    }

    setBusy(true);
    try {
      const res = await upsertMerchantProductAction({
        productId: editingProductId,
        storeId,
        name,
        sku,
        unitPriceXaf: parsedPrice,
        storeStockQuantity: parsedQty,
        isActive,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible d'enregistrer ce produit.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: editingProductId
          ? "Produit et stock boutique mis à jour."
          : "Produit ajouté à votre catalogue avec son stock boutique.",
      });
      resetForm();
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
          Forfait {planName} • Catalogue & séparation des stocks
        </p>
        <h1 className="mt-1 text-2xl font-bold">
          Mes produits & état des stocks
        </h1>
        <p className="mt-1.5 text-sm text-emerald-100">
          Gérez les prix marchands et votre stock déclaratif en boutique. Les
          quantités physiques des entrepôts LIVRET EXPRESS restent gérées
          exclusivement par les Administrateurs habilités (lecture seule ici).
        </p>
      </section>

      {!allowsInventory ? (
        <div className="rounded-3xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950">
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
            <div className="space-y-2">
              <p className="font-bold">
                Catalogue produits & gestion de stock réservés aux forfaits PRO
                et PRO MAX
              </p>
              <p className="text-xs">
                Votre forfait actuel (<strong>{planName}</strong>) n’inclut pas
                le catalogue produits ni le suivi de stock. Vous pouvez
                continuer à créer vos commandes manuellement avec des articles
                libres dans{" "}
                <Link
                  href="/commercant/commandes"
                  className="font-semibold underline"
                >
                  Mes commandes
                </Link>
                , ou faire évoluer votre forfait depuis{" "}
                <Link
                  href="/abonnement/selection"
                  className="font-semibold underline"
                >
                  Mon abonnement
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {!subscriptionActive && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">
                  Abonnement inactif — Lecture seule sur votre catalogue
                </p>
                <p className="mt-0.5 text-xs">
                  Régularisez votre abonnement pour ajouter ou modifier des
                  produits.{" "}
                  <Link
                    href="/abonnement/paiement"
                    className="font-semibold underline"
                  >
                    Mon abonnement
                  </Link>
                </p>
              </div>
            </div>
          )}

          {activeStores.length === 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
              Vous devez disposer d’au moins une boutique active avant d’ajouter
              un produit.{" "}
              <Link
                href="/commercant/boutiques"
                className="font-semibold underline"
              >
                Créer une boutique
              </Link>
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

          {/* Formulaire produit + stock boutique */}
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingProductId
                    ? "Modifier le produit"
                    : "Ajouter un produit au catalogue"}
                </h2>
                <p className="text-xs text-slate-600">
                  Le prix unitaire est votre tarif de vente marchand (distinct
                  des frais de livraison ou de confirmation LIVRET EXPRESS).
                </p>
              </div>
              {editingProductId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Nouveau produit
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Boutique propriétaire <span className="text-red-600">*</span>
                </label>
                <select
                  required
                  disabled={!subscriptionActive || busy || activeStores.length === 0}
                  value={storeId}
                  onChange={(e) => setStoreId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm disabled:bg-slate-100"
                >
                  <option value="">— Choisir une boutique —</option>
                  {activeStores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nom du produit <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={!subscriptionActive || busy}
                  placeholder="Ex. Sac à dos cuir"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Référence SKU (optionnel)
                </label>
                <input
                  type="text"
                  disabled={!subscriptionActive || busy}
                  placeholder="Ex. SAC-001"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Prix unitaire marchand (FCFA){" "}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  disabled={!subscriptionActive || busy}
                  placeholder="Saisir votre prix de vente"
                  value={unitPriceXaf}
                  onChange={(e) => setUnitPriceXaf(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Stock boutique (déclaratif){" "}
                  <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  disabled={!subscriptionActive || busy}
                  placeholder="Quantité dans votre boutique"
                  value={storeStockQuantity}
                  onChange={(e) => setStoreStockQuantity(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm disabled:bg-slate-100"
                />
              </div>

              <div className="flex items-end">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-brand-surface px-3 py-2.5 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={isActive}
                    disabled={!subscriptionActive || busy}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-brand-forest"
                  />
                  Produit actif au catalogue
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={
                !subscriptionActive || busy || activeStores.length === 0
              }
              className="inline-flex items-center gap-2 rounded-xl bg-brand-forest px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PlusCircle className="h-4 w-4" />
              {busy
                ? "Enregistrement..."
                : editingProductId
                  ? "Enregistrer le produit"
                  : "Ajouter au catalogue"}
            </button>
          </form>

          {/* Liste des produits avec séparation claire stock boutique vs stock entrepôt */}
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Package className="h-4 w-4 text-brand-forest" />
              Catalogue produits ({products.length})
            </h2>

            {products.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
                Aucun produit enregistré dans votre catalogue pour le moment.
              </div>
            ) : (
              <div className="space-y-3">
                {products.map((product) => {
                  const store = storeMap.get(product.store_id);
                  const ownStock = storeStockMap.get(product.id);
                  const whItems = warehouseInventory.filter(
                    (i) => i.product_id === product.id
                  );

                  return (
                    <div
                      key={product.id}
                      className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900">
                              {product.name}
                            </h3>
                            {product.sku && (
                              <span className="rounded bg-brand-surface px-2 py-0.5 font-mono text-[11px] text-slate-700">
                                {product.sku}
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                product.is_active
                                  ? "bg-brand-emerald-soft text-brand-forest"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {product.is_active ? "Actif" : "Inactif"}
                            </span>
                          </div>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                            <Store className="h-3.5 w-3.5 text-slate-400" />
                            Boutique : {store?.name ?? "—"} • Prix marchand :{" "}
                            <strong className="text-slate-900">
                              {formatFcfa(product.unit_price_xaf)}
                            </strong>
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!subscriptionActive}
                          onClick={() => startEdit(product)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Modifier
                        </button>
                      </div>

                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-2xl border border-emerald-200 bg-brand-emerald-soft/20 p-3 text-xs">
                          <p className="flex items-center gap-1.5 font-semibold text-brand-forest">
                            <Boxes className="h-3.5 w-3.5" />
                            Stock en boutique (déclaratif commerçant)
                          </p>
                          <p className="mt-1 text-base font-extrabold text-slate-900">
                            {ownStock?.quantity ?? 0} unité(s)
                          </p>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-brand-surface p-3 text-xs">
                          <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                            <Warehouse className="h-3.5 w-3.5 text-brand-forest" />
                            Stock en entrepôt LIVRET EXPRESS (lecture seule)
                          </p>
                          {whItems.length === 0 ? (
                            <p className="mt-1 text-slate-600">
                              Aucune unité réceptionnée en entrepôt pour le
                              moment.
                            </p>
                          ) : (
                            <ul className="mt-1 space-y-0.5 text-slate-700">
                              {whItems.map((wi) => {
                                const wh = warehouseMap.get(wi.warehouse_id);
                                return (
                                  <li key={wi.id}>
                                    • {wh?.name ?? wi.warehouse_id} :{" "}
                                    <strong>{wi.quantity_available}</strong>{" "}
                                    disp., {wi.quantity_reserved} réservée(s),{" "}
                                    {wi.quantity_damaged} endommagée(s)
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Journal mouvements entrepôt (lecture seule pour PRO / PRO MAX) */}
          {warehouseMovements.length > 0 && (
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">
                Derniers mouvements en entrepôt LIVRET EXPRESS (lecture seule)
              </h2>
              <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
                {warehouseMovements.map((mv) => {
                  const prodId = invItemToProductId.get(mv.inventory_item_id);
                  const prod = prodId ? productMap.get(prodId) : null;
                  const wh = warehouseMap.get(mv.warehouse_id);
                  return (
                    <li
                      key={mv.id}
                      className="flex flex-wrap justify-between gap-2 rounded-xl bg-brand-surface px-3 py-2"
                    >
                      <span>
                        <strong>{prod?.name ?? "Produit"}</strong> (
                        {wh?.name ?? "Entrepôt"}) — {mv.movement_type} (
                        {mv.quantity_delta > 0
                          ? `+${mv.quantity_delta}`
                          : mv.quantity_delta}
                        )
                      </span>
                      <span className="text-slate-500">
                        {formatNdjamenaDate(mv.created_at)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
