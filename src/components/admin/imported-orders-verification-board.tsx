"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  Package,
  Phone,
  ShieldAlert,
  Store,
  Wallet,
} from "lucide-react";
import { verifyImportedOrderAction } from "@/actions/order-verification";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type { Database } from "@/types/database.types";

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type StoreSummary = Pick<
  Database["public"]["Tables"]["stores"]["Row"],
  "id" | "name" | "city" | "district"
>;

interface ImportedOrdersVerificationBoardProps {
  pendingOrders: OrderRow[];
  recentlyVerifiedOrders: OrderRow[];
  orderItems: OrderItemRow[];
  activeZones: GeoZoneRow[];
  stores: StoreSummary[];
}

interface VerificationDraft {
  customerName: string;
  customerPhone: string;
  zoneId: string;
  deliveryLandmark: string;
  codAmountXaf: string;
  verificationNote: string;
  fallbackItemLabel: string;
  fallbackItemQuantity: string;
  fallbackItemUnitPriceXaf: string;
  itemPricesXaf: Record<string, string>;
}

const REASON_LABELS: Record<string, string> = {
  zone_to_verify: "Zone à vérifier",
  phone_to_verify: "Téléphone à vérifier (+235XXXXXXXX)",
  address_to_verify: "Adresse / repère à compléter",
  amount_currency_to_verify: "Vérification financière requise (devise/montant XAF)",
  customer_to_verify: "Nom client à vérifier",
  items_to_verify: "Articles à préciser",
  item_prices_to_verify: "Prix unitaires XAF des articles à vérifier",
};

function buildInitialDraft(
  order: OrderRow,
  orderSpecificItems: OrderItemRow[]
): VerificationDraft {
  // Aucun champ manquant n'est prérempli ni inventé : seuls les prix XAF déjà
  // valides sont repris ; sinon le champ reste vide pour vérification explicite.
  const itemPricesXaf: Record<string, string> = {};
  for (const item of orderSpecificItems) {
    itemPricesXaf[item.id] =
      item.unit_price_xaf !== null ? String(item.unit_price_xaf) : "";
  }

  return {
    customerName: order.customer_name ?? "",
    customerPhone: order.customer_phone ?? "",
    zoneId: order.zone_id ?? "",
    deliveryLandmark: order.delivery_landmark ?? "",
    codAmountXaf:
      order.cod_amount_xaf !== null ? String(order.cod_amount_xaf) : "",
    verificationNote: "",
    fallbackItemLabel: "",
    fallbackItemQuantity: "1",
    fallbackItemUnitPriceXaf: "",
    itemPricesXaf,
  };
}

export function ImportedOrdersVerificationBoard({
  pendingOrders,
  recentlyVerifiedOrders,
  orderItems,
  activeZones,
  stores,
}: ImportedOrdersVerificationBoardProps) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<string, VerificationDraft>>(() => {
    const map: Record<string, VerificationDraft> = {};
    for (const order of pendingOrders) {
      map[order.id] = buildInitialDraft(
        order,
        orderItems.filter((it) => it.order_id === order.id)
      );
    }
    return map;
  });
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const storeMap = new Map(stores.map((s) => [s.id, s]));
  const zoneMap = new Map(activeZones.map((z) => [z.id, z]));

  const updateDraft = (
    order: OrderRow,
    patch: Partial<VerificationDraft>
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [order.id]: {
        ...(prev[order.id] ??
          buildInitialDraft(
            order,
            orderItems.filter((it) => it.order_id === order.id)
          )),
        ...patch,
      },
    }));
  };

  const handleSubmit = async (
    event: React.FormEvent,
    order: OrderRow,
    itemsForOrder: OrderItemRow[]
  ) => {
    event.preventDefault();
    const draft =
      drafts[order.id] ?? buildInitialDraft(order, itemsForOrder);
    const parsedCod = Number(draft.codAmountXaf.trim());

    if (
      draft.codAmountXaf.trim() === "" ||
      !Number.isInteger(parsedCod) ||
      parsedCod < 0
    ) {
      setFeedback({
        type: "error",
        message:
          "Renseignez un montant COD vérifié entier en FCFA (XAF) avant de valider.",
      });
      return;
    }

    const parsedItemPrices: Array<{ id: string; unit_price_xaf: number }> = [];
    for (const item of itemsForOrder) {
      const rawItemPrice = (draft.itemPricesXaf[item.id] ?? "").trim();
      const parsedItemPrice = Number(rawItemPrice);
      if (
        rawItemPrice === "" ||
        !Number.isInteger(parsedItemPrice) ||
        parsedItemPrice < 0
      ) {
        setFeedback({
          type: "error",
          message: `Renseignez le prix unitaire vérifié en FCFA (XAF) pour l'article « ${item.product_label} ».`,
        });
        return;
      }
      parsedItemPrices.push({
        id: item.id,
        unit_price_xaf: parsedItemPrice,
      });
    }

    const hasExistingItems = itemsForOrder.length > 0;
    const parsedQty = Number.parseInt(draft.fallbackItemQuantity, 10);
    const rawFallbackUnitPrice = draft.fallbackItemUnitPriceXaf.trim();
    const parsedFallbackUnitPrice =
      rawFallbackUnitPrice === "" ? NaN : Number(rawFallbackUnitPrice);

    if (
      !hasExistingItems &&
      (!Number.isInteger(parsedFallbackUnitPrice) ||
        parsedFallbackUnitPrice < 0)
    ) {
      setFeedback({
        type: "error",
        message:
          "Précisez le prix unitaire vérifié en FCFA (XAF) pour l'article ajouté.",
      });
      return;
    }

    setBusyOrderId(order.id);
    setFeedback(null);

    const result = await verifyImportedOrderAction({
      orderId: order.id,
      customerName: draft.customerName,
      customerPhone: draft.customerPhone,
      zoneId: draft.zoneId,
      deliveryLandmark: draft.deliveryLandmark,
      codAmountXaf: parsedCod,
      verificationNote: draft.verificationNote,
      fallbackItemLabel: !hasExistingItems ? draft.fallbackItemLabel : undefined,
      fallbackItemQuantity:
        !hasExistingItems && Number.isInteger(parsedQty) && parsedQty > 0
          ? parsedQty
          : null,
      fallbackItemUnitPriceXaf: !hasExistingItems
        ? parsedFallbackUnitPrice
        : null,
      itemPrices: parsedItemPrices,
    });

    setBusyOrderId(null);

    if (!result.ok) {
      setFeedback({
        type: "error",
        message:
          result.error ?? "Impossible de valider la vérification de la commande.",
      });
      return;
    }

    setFeedback({
      type: "success",
      message: `Commande ${order.tracking_code} vérifiée : elle peut maintenant suivre le parcours normal (${order.confirmation_mode === "closer" ? "dispatch Closer" : "confirmation commerçant"}).`,
    });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <ShieldAlert className="h-3.5 w-3.5 text-brand-orange" />
              Contrôle avant expédition
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight">
              Commandes importées à vérifier ({pendingOrders.length})
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-emerald-100">
              Les commandes confirmées par Shopify ou YouCan avec données
              manquantes, zone introuvable ou devise non-XAF sont importées ici
              sans perte ni conversion automatique. Elles restent bloquées avant
              confirmation, préparation et dispatch Livreur jusqu’à correction.
            </p>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          )}
          <p>{feedback.message}</p>
        </div>
      )}

      {pendingOrders.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <ClipboardCheck className="mx-auto h-8 w-8 text-brand-forest" />
          <p className="mt-3 text-sm font-semibold text-slate-900">
            Aucune commande importée en attente de vérification
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Toutes les commandes Shopify et YouCan importées ont des données
            opérationnelles et financières vérifiées.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {pendingOrders.map((order) => {
            const store = storeMap.get(order.store_id);
            const items = orderItems.filter((it) => it.order_id === order.id);
            const draft = drafts[order.id] ?? buildInitialDraft(order, items);
            const isBusy = busyOrderId === order.id;

            return (
              <form
                key={order.id}
                onSubmit={(e) => handleSubmit(e, order, items)}
                className="rounded-3xl border border-amber-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-brand-forest">
                        {order.tracking_code}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold uppercase text-slate-700">
                        {order.source}
                      </span>
                      {order.external_order_ref && (
                        <span className="rounded-full bg-brand-surface px-2.5 py-0.5 font-mono text-xs text-slate-700">
                          Réf. ext. : {order.external_order_ref}
                        </span>
                      )}
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        Mode :{" "}
                        {order.confirmation_mode === "closer"
                          ? "Confirmation Closer"
                          : "Confirmation Commerçant"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {store && (
                        <span className="inline-flex items-center gap-1">
                          <Store className="h-3.5 w-3.5 text-slate-400" />
                          Boutique : <strong>{store.name}</strong>
                        </span>
                      )}
                      <span>
                        Importée le {formatNdjamenaDate(order.created_at)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Motifs précis de blocage */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {order.verification_reasons.map((reason) => (
                    <span
                      key={reason}
                      className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-800"
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {REASON_LABELS[reason] ?? reason}
                    </span>
                  ))}
                </div>

                {/* Données brutes reçues du fournisseur */}
                <div className="mt-4 rounded-2xl border border-slate-200 bg-brand-surface p-4 text-xs text-slate-700">
                  <p className="font-bold text-slate-900">
                    Données brutes reçues du fournisseur (aucune donnée inventée)
                  </p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <span className="text-slate-500">Client reçu :</span>{" "}
                      <strong>{order.external_customer_name || "Absent"}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Téléphone reçu :</span>{" "}
                      <strong className="font-mono">
                        {order.external_customer_phone || "Absent"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Montant / devise reçus :</span>{" "}
                      <strong>
                        {order.external_amount_original !== null
                          ? `${order.external_amount_original} ${order.external_currency || "(devise absente)"}`
                          : "Absent ou illisible"}
                      </strong>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-1">
                      <span className="text-slate-500">Adresse reçue :</span>{" "}
                      <strong>{order.external_address_text || "Absente"}</strong>
                    </div>
                  </div>

                  {items.length > 0 && (
                    <div className="mt-3 border-t border-slate-200 pt-2">
                      <span className="font-semibold text-slate-800">
                        Articles reçus :
                      </span>
                      <ul className="mt-1 flex flex-wrap gap-2">
                        {items.map((item) => (
                          <li
                            key={item.id}
                            className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800"
                          >
                            {item.product_label} × {item.quantity} — Prix reçu
                            :{" "}
                            <strong>
                              {item.external_unit_price_original !== null
                                ? `${item.external_unit_price_original} ${item.external_currency || ""}`.trim()
                                : "Absent"}
                            </strong>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Formulaire de correction */}
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nom client vérifié *
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.customerName}
                      onChange={(e) =>
                        updateDraft(order, { customerName: e.target.value })
                      }
                      placeholder="Nom complet du client"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      Téléphone client (+235XXXXXXXX) *
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.customerPhone}
                      onChange={(e) =>
                        updateDraft(order, { customerPhone: e.target.value })
                      }
                      placeholder="+235XXXXXXXX"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      Zone géographique active *
                    </label>
                    <select
                      required
                      value={draft.zoneId}
                      onChange={(e) =>
                        updateDraft(order, { zoneId: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                    >
                      <option value="">
                        Zone à vérifier — choisir une zone active
                      </option>
                      {activeZones.map((zone) => (
                        <option key={zone.id} value={zone.id}>
                          {zone.region} / {zone.city} — {zone.district}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Adresse / repère de livraison vérifié *
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.deliveryLandmark}
                      onChange={(e) =>
                        updateDraft(order, { deliveryLandmark: e.target.value })
                      }
                      placeholder="Repère clair pour le livreur (min. 3 caractères)"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                      <Wallet className="h-3.5 w-3.5 text-slate-400" />
                      Montant COD vérifié (FCFA / XAF) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      required
                      value={draft.codAmountXaf}
                      onChange={(e) =>
                        updateDraft(order, { codAmountXaf: e.target.value })
                      }
                      placeholder="Montant entier en FCFA"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                    />
                  </div>

                  {items.length > 0 && (
                    <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                      <p className="text-xs font-bold text-slate-900">
                        Vérification des prix unitaires par article (XAF) *
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        Chaque prix en devise étrangère ou absent conserve son
                        prix d’origine ci-dessous et doit recevoir un prix XAF
                        vérifié avant confirmation ou expédition.
                      </p>
                      <div className="mt-3 space-y-2.5">
                        {items.map((item) => {
                          const needsItemPrice = item.unit_price_xaf === null;
                          return (
                            <div
                              key={item.id}
                              className="grid items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-3"
                            >
                              <div>
                                <p className="text-xs font-semibold text-slate-900">
                                  {item.product_label} × {item.quantity}
                                </p>
                              </div>
                              <div className="text-xs text-slate-600">
                                <span className="block text-[11px] text-slate-500">
                                  Prix reçu dans la devise d’origine
                                </span>
                                <strong className="text-slate-900">
                                  {item.external_unit_price_original !== null
                                    ? `${item.external_unit_price_original} ${item.external_currency || "(devise absente)"}`
                                    : "Absent"}
                                </strong>
                              </div>
                              <div>
                                <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                                  {needsItemPrice
                                    ? "Prix XAF à vérifier *"
                                    : "Prix unitaire XAF vérifié *"}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  step={1}
                                  required
                                  value={draft.itemPricesXaf[item.id] ?? ""}
                                  onChange={(e) =>
                                    updateDraft(order, {
                                      itemPricesXaf: {
                                        ...draft.itemPricesXaf,
                                        [item.id]: e.target.value,
                                      },
                                    })
                                  }
                                  placeholder="Prix unitaire en FCFA"
                                  className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {items.length === 0 && (
                    <>
                      <div>
                        <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                          <Package className="h-3.5 w-3.5 text-slate-400" />
                          Article principal (aucun article exploitable reçu) *
                        </label>
                        <input
                          type="text"
                          required
                          value={draft.fallbackItemLabel}
                          onChange={(e) =>
                            updateDraft(order, {
                              fallbackItemLabel: e.target.value,
                            })
                          }
                          placeholder="Libellé de l'article vérifié avec le commerçant"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Quantité *
                        </label>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          required
                          value={draft.fallbackItemQuantity}
                          onChange={(e) =>
                            updateDraft(order, {
                              fallbackItemQuantity: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Prix unitaire XAF vérifié *
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          required
                          value={draft.fallbackItemUnitPriceXaf}
                          onChange={(e) =>
                            updateDraft(order, {
                              fallbackItemUnitPriceXaf: e.target.value,
                            })
                          }
                          placeholder="Prix unitaire en FCFA"
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Note de vérification (optionnelle)
                    </label>
                    <input
                      type="text"
                      value={draft.verificationNote}
                      onChange={(e) =>
                        updateDraft(order, { verificationNote: e.target.value })
                      }
                      placeholder="Ex. : montant XAF confirmé avec le commerçant, quartier précisé..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <p className="text-xs text-slate-500">
                    Une fois validée, la commande rejoindra{" "}
                    <strong>
                      {order.confirmation_mode === "closer"
                        ? "le Dispatch Closer"
                        : "la confirmation Commerçant"}
                    </strong>
                    .
                  </p>
                  <button
                    type="submit"
                    disabled={isBusy}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand-forest px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-900 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {isBusy
                      ? "Validation en cours..."
                      : "Valider les données et débloquer"}
                  </button>
                </div>
              </form>
            );
          })}
        </div>
      )}

      {recentlyVerifiedOrders.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Récemment vérifiées ({recentlyVerifiedOrders.length})
          </h2>
          <div className="mt-3 space-y-2 text-xs">
            {recentlyVerifiedOrders.map((order) => {
              const zone = order.zone_id ? zoneMap.get(order.zone_id) : null;
              return (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-brand-surface px-4 py-3"
                >
                  <div>
                    <span className="font-mono font-bold text-brand-forest">
                      {order.tracking_code}
                    </span>{" "}
                    • <span className="font-semibold">{order.customer_name}</span>{" "}
                    ({order.customer_phone}) •{" "}
                    <span>
                      {zone ? `${zone.city} — ${zone.district}` : "Zone"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-slate-900">
                      {order.cod_amount_xaf !== null
                        ? formatFcfa(order.cod_amount_xaf)
                        : "—"}
                    </span>
                    <span className="rounded-full bg-brand-emerald-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand-forest">
                      Vérifiée{" "}
                      {order.verified_at
                        ? formatNdjamenaDate(order.verified_at)
                        : ""}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
