"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  MapPin,
  PlusCircle,
  Power,
} from "lucide-react";
import { createGeoZoneAction, toggleGeoZoneAction } from "@/actions/zones";
import { formatNdjamenaDate } from "@/lib/formatters";
import type { Database } from "@/types/database.types";

type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];

interface ZonesManagementBoardProps {
  zones: GeoZoneRow[];
  activeOrderCountByZone: Record<string, number>;
}

export function ZonesManagementBoard({
  zones,
  activeOrderCountByZone,
}: ZonesManagementBoardProps) {
  const router = useRouter();
  // Champs strictement vides : aucun tarif, délai ni coordonnée GPS fictive
  const [region, setRegion] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleCreateZone = async (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    setBusyKey("create");
    try {
      const res = await createGeoZoneAction({
        region,
        city,
        district,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de créer cette zone géographique.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Zone ajoutée et activée : ${city.trim()} — ${district.trim()} (${region.trim()}).`,
      });
      setRegion("");
      setCity("");
      setDistrict("");
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleZone = async (zone: GeoZoneRow) => {
    setFeedback(null);
    setBusyKey(zone.id);
    try {
      const nextState = !zone.is_active;
      const res = await toggleGeoZoneAction({
        zoneId: zone.id,
        isActive: nextState,
      });

      if (!res.ok) {
        setFeedback({
          type: "error",
          message: res.error ?? "Impossible de modifier l'état de cette zone.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: nextState
          ? `Zone réactivée : ${zone.city} — ${zone.district}.`
          : `Zone désactivée : ${zone.city} — ${zone.district}.`,
      });
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  const activeCount = zones.filter((z) => z.is_active).length;

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
              Direction ou Administrateur (can_manage_zones)
            </p>
            <h1 className="mt-1 text-2xl font-bold">
              Zones géographiques de livraison
            </h1>
            <p className="mt-1.5 text-sm text-emerald-100">
              Ajoutez et activez ou désactivez les zones prévues par le schéma
              (région, ville, quartier/district). La désactivation est bloquée
              dès qu’une commande en cours utilise la zone.
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3 text-right">
            <p className="text-xs text-emerald-100">Zones actives / total</p>
            <p className="text-2xl font-extrabold">
              {activeCount} / {zones.length}
            </p>
          </div>
        </div>
      </section>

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

      {/* Création de zone */}
      <form
        onSubmit={handleCreateZone}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Ajouter une zone géographique
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Champs conformes au schéma <code>geo_zones</code> uniquement (aucun
            tarif, délai ni coordonnée GPS inventée).
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Région <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ex. N'Djamena ou Ouaddaï"
              value={region}
              disabled={busyKey === "create"}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Ville <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ex. N'Djamena"
              value={city}
              disabled={busyKey === "create"}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Quartier / district <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="Ex. Moursal, Gassi..."
              value={district}
              disabled={busyKey === "create"}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-forest"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busyKey === "create"}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-forest px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
        >
          <PlusCircle className="h-4 w-4" />
          {busyKey === "create" ? "Ajout..." : "Créer et activer la zone"}
        </button>
      </form>

      {/* Liste des zones */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <MapPin className="h-4 w-4 text-brand-forest" />
          Zones enregistrées ({zones.length})
        </h2>

        {zones.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
            Aucune zone géographique créée pour le moment.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {zones.map((zone) => {
              const inProgressCount = activeOrderCountByZone[zone.id] ?? 0;
              const cannotDeactivate = zone.is_active && inProgressCount > 0;
              const isBusy = busyKey === zone.id;

              return (
                <div
                  key={zone.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-slate-900">
                        {zone.city} — {zone.district}
                      </p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          zone.is_active
                            ? "bg-brand-emerald-soft text-brand-forest"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {zone.is_active ? "Active" : "Désactivée"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Région : {zone.region}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Ajoutée le {formatNdjamenaDate(zone.created_at)}
                      {inProgressCount > 0
                        ? ` • ${inProgressCount} commande(s) en cours`
                        : ""}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy || cannotDeactivate}
                    onClick={() => handleToggleZone(zone)}
                    title={
                      cannotDeactivate
                        ? "Désactivation bloquée : des commandes en cours utilisent cette zone."
                        : undefined
                    }
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      zone.is_active
                        ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        : "bg-brand-forest text-white hover:bg-emerald-900"
                    }`}
                  >
                    {cannotDeactivate ? (
                      <Lock className="h-3.5 w-3.5" />
                    ) : (
                      <Power className="h-3.5 w-3.5" />
                    )}
                    {zone.is_active ? "Désactiver" : "Réactiver"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
