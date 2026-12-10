"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Headphones,
  Mail,
  MapPin,
  Phone,
  Search,
  ShoppingCart,
  Store,
  Truck,
  Users,
  X,
} from "lucide-react";
import type { UserRole } from "@/lib/auth/roles";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type {
  AccountStatus,
  CollectionMethod,
  CourierFeeStatus,
  OrderStatus,
  PlanCode,
} from "@/types/database.types";

export type DirectionDetailCategory =
  | "merchants"
  | "orders"
  | "deliveries"
  | "couriers"
  | "closers"
  | "admins";

export interface DirectionStoreSummary {
  id: string;
  merchant_id: string;
  name: string;
  city: string;
  district: string;
  landmark: string;
  phone: string;
  is_active: boolean;
}

export interface DirectionPersonDetail {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  city: string | null;
  district: string | null;
  role: UserRole;
  account_status: AccountStatus;
  created_at: string;
  planCode?: PlanCode | null;
  subscriptionStatus?: string | null;
  stores?: DirectionStoreSummary[];
}

export interface DirectionOrderDetail {
  id: string;
  tracking_code: string;
  status: OrderStatus;
  customer_name: string;
  customer_phone: string;
  address_text: string;
  cod_amount_xaf: number | null;
  external_amount_original: number | null;
  external_currency: string | null;
  needs_verification: boolean;
  confirmation_mode: string;
  merchant_name: string;
  store_name: string;
  created_at: string;
}

export interface DirectionDeliveryDetail {
  id: string;
  order_id: string;
  tracking_code: string;
  order_status: OrderStatus | null;
  customer_name: string;
  customer_phone: string;
  courier_name: string;
  courier_phone: string;
  fee_status: CourierFeeStatus;
  proposed_fee_xaf: number | null;
  approved_fee_xaf: number | null;
  collection_method: CollectionMethod | null;
  cash_collected_xaf: number;
  delivered_at: string | null;
  created_at: string;
}

export interface DirectionDetailsPayload {
  merchants: DirectionPersonDetail[];
  couriers: DirectionPersonDetail[];
  closers: DirectionPersonDetail[];
  admins: DirectionPersonDetail[];
  orders: DirectionOrderDetail[];
  deliveries: DirectionDeliveryDetail[];
}

interface DirectionDetailModalProps {
  category: DirectionDetailCategory | null;
  details: DirectionDetailsPayload;
  onClose: () => void;
}

const ACCOUNT_STATUS_BADGES: Record<
  AccountStatus,
  { label: string; className: string }
> = {
  approved: { label: "Actif", className: "bg-emerald-100 text-emerald-800" },
  pending_review: { label: "En attente", className: "bg-amber-100 text-amber-900" },
  suspended: { label: "Suspendu", className: "bg-red-100 text-red-800" },
  rejected: { label: "Refusé", className: "bg-red-100 text-red-800" },
};

const PLAN_LABELS: Record<PlanCode, string> = {
  standard: "Standard",
  pro: "PRO",
  pro_max: "PRO MAX",
};

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Reçue",
  pending_confirmation: "À confirmer",
  confirmed: "Confirmée",
  preparing: "Préparation",
  ready_for_pickup: "Prête",
  picked_up: "Récupérée",
  in_transit: "En livraison",
  delivered: "Livrée",
  delivery_failed: "Échec",
  returned_to_warehouse: "Retournée entrepôt",
  returned_to_merchant: "Retournée commerçant",
  canceled: "Annulée",
  refunded: "Remboursée",
};

const CATEGORY_META: Record<
  DirectionDetailCategory,
  { title: string; subtitle: string; manageHref?: string; manageLabel?: string }
> = {
  merchants: {
    title: "Commerçants & Boutiques",
    subtitle: "Coordonnées complètes, forfaits et boutiques rattachées.",
    manageHref: "/admin/commandes-a-verifier",
    manageLabel: "Superviser les commandes",
  },
  orders: {
    title: "Toutes les commandes",
    subtitle: "Statuts, coordonnées clients, boutiques et montants.",
    manageHref: "/admin/commandes-a-verifier",
    manageLabel: "Commandes à vérifier",
  },
  deliveries: {
    title: "Toutes les livraisons",
    subtitle: "Suivi des livreurs, tarifs et encaissements.",
    manageHref: "/admin/dispatch-livreurs",
    manageLabel: "Gérer le dispatch livreurs",
  },
  couriers: {
    title: "Livreurs",
    subtitle: "Coordonnées des livreurs actifs, en attente ou suspendus.",
    manageHref: "/admin/dispatch-livreurs",
    manageLabel: "Superviser les livreurs",
  },
  closers: {
    title: "Closers",
    subtitle: "Coordonnées et disponibilité des chargés de confirmation.",
    manageHref: "/admin/dispatch",
    manageLabel: "Dispatch Closers",
  },
  admins: {
    title: "Administrateurs",
    subtitle: "Coordonnées des administrateurs et accès équipe.",
    manageHref: "/direction/equipe",
    manageLabel: "Gérer les administrateurs",
  },
};

export function DirectionDetailModal({
  category,
  details,
  onClose,
}: DirectionDetailModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "pending">(
    "all"
  );

  const isPersonCategory =
    category === "merchants" ||
    category === "couriers" ||
    category === "closers" ||
    category === "admins";

  const peopleList = useMemo(() => {
    if (!category || !isPersonCategory) return [];
    const base =
      category === "merchants"
        ? details.merchants
        : category === "couriers"
          ? details.couriers
          : category === "closers"
            ? details.closers
            : details.admins;

    const q = searchQuery.trim().toLowerCase();
    return base.filter((p) => {
      if (statusFilter === "active" && p.account_status !== "approved") {
        return false;
      }
      if (statusFilter === "pending" && p.account_status !== "pending_review") {
        return false;
      }
      if (!q) return true;
      const storesText = (p.stores ?? [])
        .map((s) => `${s.name} ${s.city} ${s.district} ${s.phone}`)
        .join(" ")
        .toLowerCase();
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.city ?? "").toLowerCase().includes(q) ||
        (p.district ?? "").toLowerCase().includes(q) ||
        storesText.includes(q)
      );
    });
  }, [category, isPersonCategory, details, searchQuery, statusFilter]);

  const filteredOrders = useMemo(() => {
    if (category !== "orders") return [];
    const q = searchQuery.trim().toLowerCase();
    return details.orders.filter((o) => {
      if (
        statusFilter === "active" &&
        ![
          "confirmed",
          "preparing",
          "ready_for_pickup",
          "picked_up",
          "in_transit",
          "delivered",
        ].includes(o.status)
      ) {
        return false;
      }
      if (
        statusFilter === "pending" &&
        !o.needs_verification &&
        o.status !== "new" &&
        o.status !== "pending_confirmation"
      ) {
        return false;
      }
      if (!q) return true;
      return (
        o.tracking_code.toLowerCase().includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_phone.toLowerCase().includes(q) ||
        o.store_name.toLowerCase().includes(q) ||
        o.merchant_name.toLowerCase().includes(q) ||
        o.address_text.toLowerCase().includes(q)
      );
    });
  }, [category, details.orders, searchQuery, statusFilter]);

  const filteredDeliveries = useMemo(() => {
    if (category !== "deliveries") return [];
    const q = searchQuery.trim().toLowerCase();
    return details.deliveries.filter((d) => {
      if (statusFilter === "active" && d.order_status !== "delivered") {
        return false;
      }
      if (
        statusFilter === "pending" &&
        d.fee_status !== "awaiting_proposal" &&
        d.fee_status !== "awaiting_approval"
      ) {
        return false;
      }
      if (!q) return true;
      return (
        d.tracking_code.toLowerCase().includes(q) ||
        d.customer_name.toLowerCase().includes(q) ||
        d.customer_phone.toLowerCase().includes(q) ||
        d.courier_name.toLowerCase().includes(q) ||
        d.courier_phone.toLowerCase().includes(q)
      );
    });
  }, [category, details.deliveries, searchQuery, statusFilter]);

  if (!category) return null;

  const meta = CATEGORY_META[category];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        {/* En-tête modal */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-[#071124] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5B700] text-[#071124]">
              {category === "merchants" && <Store className="h-5 w-5" />}
              {category === "orders" && <ShoppingCart className="h-5 w-5" />}
              {(category === "deliveries" || category === "couriers") && (
                <Truck className="h-5 w-5" />
              )}
              {category === "closers" && <Headphones className="h-5 w-5" />}
              {category === "admins" && <Users className="h-5 w-5" />}
            </span>
            <div>
              <h2 className="text-lg font-extrabold">{meta.title}</h2>
              <p className="text-xs text-slate-300">{meta.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="rounded-xl bg-white/10 p-2 text-white transition hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Barre de recherche et filtres */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-3 sm:px-6">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "all", label: "Tous" },
                {
                  key: "active",
                  label:
                    category === "orders"
                      ? "Confirmées / Livrées"
                      : category === "deliveries"
                        ? "Livrées"
                        : "Actifs",
                },
                {
                  key: "pending",
                  label:
                    category === "orders"
                      ? "À confirmer / À vérifier"
                      : category === "deliveries"
                        ? "Tarif en attente"
                        : "En attente",
                },
              ] as const
            ).map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setStatusFilter(pill.key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === pill.key
                    ? "bg-[#071124] text-white"
                    : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nom, téléphone, boutique, code..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-[#071124]"
            />
          </div>
        </div>

        {/* Corps scrollable */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5 sm:p-6">
          {isPersonCategory &&
            (peopleList.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                Aucun profil trouvé dans cette catégorie.
              </div>
            ) : (
              peopleList.map((person) => {
                const badge = ACCOUNT_STATUS_BADGES[person.account_status];
                return (
                  <div
                    key={person.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-extrabold text-[#0B1B36]">
                            {person.full_name}
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          {person.planCode && (
                            <span className="rounded-full bg-[#071124] px-2.5 py-0.5 text-[11px] font-bold text-[#F5B700]">
                              {PLAN_LABELS[person.planCode]}
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-600">
                          <a
                            href={`tel:${person.phone}`}
                            className="inline-flex items-center gap-1.5 font-semibold text-[#1D63DC] hover:underline"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            {person.phone}
                          </a>
                          <a
                            href={`mailto:${person.email}`}
                            className="inline-flex items-center gap-1.5 hover:underline"
                          >
                            <Mail className="h-3.5 w-3.5 text-slate-400" />
                            {person.email}
                          </a>
                          {(person.city || person.district) && (
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 text-slate-400" />
                              {[person.city, person.district]
                                .filter(Boolean)
                                .join(" — ")}
                            </span>
                          )}
                        </div>
                      </div>

                      <span className="text-[11px] text-slate-400">
                        Inscrit le {formatNdjamenaDate(person.created_at)}
                      </span>
                    </div>

                    {category === "merchants" && (
                      <div className="mt-3 border-t border-slate-100 pt-3">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          Boutiques ({person.stores?.length ?? 0})
                        </p>
                        {!person.stores || person.stores.length === 0 ? (
                          <p className="mt-1 text-xs text-slate-500">
                            Aucune boutique enregistrée pour le moment.
                          </p>
                        ) : (
                          <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            {person.stores.map((store) => (
                              <div
                                key={store.id}
                                className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-[#0B1B36]">
                                    {store.name}
                                  </span>
                                  <span
                                    className={`text-[10px] font-bold ${
                                      store.is_active
                                        ? "text-emerald-700"
                                        : "text-slate-400"
                                    }`}
                                  >
                                    {store.is_active ? "Active" : "Inactive"}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-slate-600">
                                  {store.city} — {store.district} (
                                  {store.landmark})
                                </p>
                                <p className="mt-0.5 text-slate-500">
                                  Tél boutique : {store.phone}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            ))}

          {category === "orders" &&
            (filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                Aucune commande trouvée pour ce filtre.
              </div>
            ) : (
              filteredOrders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#1D63DC]">
                          {order.tracking_code}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                          {ORDER_STATUS_LABELS[order.status] ?? order.status}
                        </span>
                        {order.needs_verification && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                            À vérifier
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 text-sm font-bold text-slate-900">
                        Client : {order.customer_name} •{" "}
                        <span className="font-semibold text-[#1D63DC]">
                          {order.customer_phone}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Boutique : {order.store_name} ({order.merchant_name}) •
                        Mode :{" "}
                        {order.confirmation_mode === "closer"
                          ? "Closer"
                          : "Commerçant"}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Adresse / Repère : {order.address_text}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-extrabold text-[#0B1B36]">
                        {order.cod_amount_xaf !== null
                          ? formatFcfa(order.cod_amount_xaf)
                          : order.external_amount_original !== null
                            ? `${order.external_amount_original} ${order.external_currency ?? ""}`.trim()
                            : "À vérifier"}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatNdjamenaDate(order.created_at)}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            ))}

          {category === "deliveries" &&
            (filteredDeliveries.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                Aucune livraison enregistrée pour ce filtre.
              </div>
            ) : (
              filteredDeliveries.map((del) => (
                <div
                  key={del.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-[#1D63DC]">
                          {del.tracking_code}
                        </span>
                        {del.order_status && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                            {del.order_status === "delivered" ? (
                              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Clock className="h-3 w-3 text-amber-600" />
                            )}
                            {ORDER_STATUS_LABELS[del.order_status]}
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 text-sm font-bold text-slate-900">
                        Livreur : {del.courier_name} ({del.courier_phone})
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Client : {del.customer_name} ({del.customer_phone})
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Tarif livraison :{" "}
                        {del.approved_fee_xaf !== null
                          ? formatFcfa(del.approved_fee_xaf)
                          : del.proposed_fee_xaf !== null
                            ? `${formatFcfa(del.proposed_fee_xaf)} (proposé)`
                            : "Non défini"}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-sm font-extrabold text-emerald-700">
                        {formatFcfa(del.cash_collected_xaf)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {del.collection_method
                          ? `Encaissement : ${del.collection_method}`
                          : "En attente d'encaissement"}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatNdjamenaDate(del.delivered_at ?? del.created_at)}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            ))}
        </div>

        {/* Pied modal */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            Fermer
          </button>

          {meta.manageHref && (
            <Link
              href={meta.manageHref}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#071124] px-4 py-2 text-xs font-bold text-[#F5B700] hover:bg-[#0f2246]"
            >
              {meta.manageLabel}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
