"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Lock,
  MapPin,
  Phone,
  PlusCircle,
  Power,
  Store,
} from "lucide-react";
import {
  createMerchantStoreFromManagerAction,
  updateMerchantStoreAction,
} from "@/actions/merchant-catalog";
import { formatNdjamenaDate } from "@/lib/formatters";
import type { Database } from "@/types/database.types";

type StoreRow = Database["public"]["Tables"]["stores"]["Row"];

interface MerchantStoresViewProps {
  subscriptionActive: boolean;
  planName: string;
  maxStores: number | null;
  stores: StoreRow[];
  activeOrdersCountByStore: Record<string, number>;
}

export function MerchantStoresView({
  subscriptionActive,
  planName,
  maxStores,
  stores,
  activeOrdersCountByStore,
}: MerchantStoresViewProps) {
  const router = useRouter();

  // Champs vides par défaut : aucune boutique fictive ni coordonnée inventée
  const [editingStoreId, setEditingStoreId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [landmark, setLandmark] = useState("");
  const [phone, setPhone] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const activeCount = stores.filter((s) => s.is_active).length;
  const quotaReached = maxStores !== null && activeCount >= maxStores;

  const resetForm = () => {
    setEditingStoreId(null);
    setName("");
    setCategory("");
    setCity("");
    setDistrict("");
    setLandmark("");
    setPhone("");
    setIsActive(true);
  };

  const startEdit = (store: StoreRow) => {
    setFeedback(null);
    setEditingStoreId(store.id);
    setName(store.name);
    setCategory(store.category ?? "");
    setCity(store.city);
    setDistrict(store.district);
    setLandmark(store.landmark);
    setPhone(store.phone);
    setIsActive(store.is_active);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);

    if (!subscriptionActive) {
      setFeedback({
        type: "error",
        message:
          "Un abonnement actif est requis pour ajouter ou modifier une boutique.",
      });
      return;
    }

    setBusyKey("form");
    try {
      if (editingStoreId) {
        const res = await updateMerchantStoreAction({
          storeId: editingStoreId,
          name,
          category,
          city,
          district,
          landmark,
          phone,
          isActive,
        });
        if (!res.ok) {
          setFeedback({
            type: "error",
            message: res.error ?? "Impossible de mettre à jour la boutique.",
          });
          return;
        }
        setFeedback({
          type: "success",
          message: "Informations de la boutique mises à jour.",
        });
        resetForm();
      } else {
        const res = await createMerchantStoreFromManagerAction({
          name,
          category,
          city,
          district,
          landmark,
          phone,
        });
        if (!res.ok) {
          setFeedback({
            type: "error",
            message: res.error ?? "Impossible de créer cette boutique.",
          });
          return;
        }
        setFeedback({
          type: "success",
          message: "Nouvelle boutique créée avec succès.",
        });
        resetForm();
      }

      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickToggle = async (store: StoreRow) => {
    setFeedback(null);
    setBusyKey(store.id);
    try {
      const res = await updateMerchantStoreAction({
        storeId: store.id,
        name: store.name,
        category: store.category ?? "",
        city: store.city,
        district: store.district,
        landmark: store.landmark,
        phone: store.phone,
        isActive: !store.is_active,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message:
            res.error ?? "Impossible de modifier le statut de cette boutique.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: !store.is_active
          ? `Boutique « ${store.name} » réactivée.`
          : `Boutique « ${store.name} » désactivée.`,
      });
      router.refresh();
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
              Forfait {planName} • Mes boutiques
            </p>
            <h1 className="mt-1 text-2xl font-bold">
              Gestion de mes boutiques
            </h1>
            <p className="mt-1.5 text-sm text-emerald-100">
              Consultez vos boutiques, ajoutez-en dans la limite exacte de votre
              forfait ou mettez à jour vos coordonnées.
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3 text-right">
            <p className="text-xs text-emerald-100">Quota boutiques actives</p>
            <p className="text-2xl font-extrabold">
              {activeCount} / {maxStores === null ? "Illimité" : maxStores}
            </p>
          </div>
        </div>
      </section>

      {!subscriptionActive && (
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="font-semibold">
              Abonnement inactif — Création et modification bloquées
            </p>
            <p className="mt-0.5 text-xs">
              Votre abonnement doit être <code>active</code> pour créer ou
              modifier une boutique.{" "}
              <Link
                href="/abonnement/paiement"
                className="font-semibold underline"
              >
                Régulariser mon abonnement
              </Link>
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

      {/* Formulaire création / modification */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {editingStoreId
                ? "Modifier la boutique sélectionnée"
                : "Ajouter une boutique"}
            </h2>
            <p className="text-xs text-slate-600">
              Limite de votre forfait {planName} :{" "}
              {maxStores === null
                ? "boutiques illimitées"
                : `${maxStores} boutique(s) active(s) maximum`}
              .
            </p>
          </div>

          {editingStoreId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Annuler la modification
            </button>
          )}
        </div>

        {!editingStoreId && quotaReached && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            Quota atteint ({activeCount}/{maxStores}). Désactivez une boutique
            ou passez à un forfait supérieur pour en ajouter une nouvelle.
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nom de la boutique <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              disabled={!subscriptionActive || busyKey === "form"}
              placeholder="Saisir le nom officiel de votre boutique"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Catégorie (optionnel)
            </label>
            <input
              type="text"
              disabled={!subscriptionActive || busyKey === "form"}
              placeholder="Ex. Mode, Cosmétique, Électronique..."
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Ville <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              disabled={!subscriptionActive || busyKey === "form"}
              placeholder="Ex. N'Djamena"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Quartier <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              disabled={!subscriptionActive || busyKey === "form"}
              placeholder="Ex. Moursal, Gassi..."
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Point de repère <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              disabled={!subscriptionActive || busyKey === "form"}
              placeholder="Précisez un repère clair"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Téléphone Tchad (+235XXXXXXXX){" "}
              <span className="text-red-600">*</span>
            </label>
            <input
              type="tel"
              required
              disabled={!subscriptionActive || busyKey === "form"}
              placeholder="+23560000000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest disabled:bg-slate-100"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={
            !subscriptionActive ||
            busyKey === "form" ||
            (!editingStoreId && quotaReached)
          }
          className="inline-flex items-center gap-2 rounded-xl bg-brand-forest px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <PlusCircle className="h-4 w-4" />
          {busyKey === "form"
            ? "Enregistrement..."
            : editingStoreId
              ? "Enregistrer les modifications"
              : "Créer la boutique"}
        </button>
      </form>

      {/* Liste des boutiques du commerçant */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Store className="h-4 w-4 text-brand-forest" />
          Mes boutiques enregistrées ({stores.length})
        </h2>

        {stores.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
            Vous n’avez pas encore créé de boutique. Utilisez le formulaire
            ci-dessus pour ajouter votre première boutique.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {stores.map((store) => {
              const inProgressOrders = activeOrdersCountByStore[store.id] ?? 0;
              const cannotDeactivate = store.is_active && inProgressOrders > 0;
              const cannotReactivate = !store.is_active && quotaReached;
              const isBusy = busyKey === store.id;

              return (
                <div
                  key={store.id}
                  className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {store.name}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            store.is_active
                              ? "bg-brand-emerald-soft text-brand-forest"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {store.is_active ? "Active" : "Inactive"}
                        </span>
                      </div>
                      {store.category && (
                        <p className="text-xs text-slate-500">
                          {store.category}
                        </p>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={!subscriptionActive || isBusy}
                        onClick={() => startEdit(store)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Modifier
                      </button>
                      <button
                        type="button"
                        disabled={
                          !subscriptionActive ||
                          isBusy ||
                          cannotDeactivate ||
                          cannotReactivate
                        }
                        onClick={() => handleQuickToggle(store)}
                        title={
                          cannotDeactivate
                            ? "Désactivation impossible tant que des commandes en cours utilisent cette boutique."
                            : cannotReactivate
                              ? "Quota de boutiques actives atteint pour ce forfait."
                              : undefined
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Power className="h-3.5 w-3.5" />
                        {store.is_active ? "Désactiver" : "Réactiver"}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {store.city} — {store.district} ({store.landmark})
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {store.phone}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Créée le {formatNdjamenaDate(store.created_at)}
                      {inProgressOrders > 0
                        ? ` • ${inProgressOrders} commande(s) en cours`
                        : ""}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
