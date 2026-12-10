import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  SearchX,
  Truck,
} from "lucide-react";
import { LandingNavbar } from "@/components/home/landing-navbar";
import { TrackingSearchForm } from "@/components/tracking/tracking-search-form";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { formatNdjamenaDate } from "@/lib/formatters";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { OrderStatus } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Suivi du colis",
};

interface PublicTrackingEvent {
  status: OrderStatus;
  created_at: string;
}

interface PublicTrackingPayload {
  found: boolean;
  tracking_code?: string;
  status?: OrderStatus;
  created_at?: string;
  updated_at?: string;
  destination?: {
    region: string;
    city: string;
    district: string;
  };
  events?: PublicTrackingEvent[];
}

const PUBLIC_STATUS_LABELS: Record<OrderStatus, string> = {
  new: "Commande enregistrée",
  pending_confirmation: "En attente de confirmation",
  confirmed: "Commande confirmée",
  preparing: "Préparation en entrepôt",
  ready_for_pickup: "Prêt pour prise en charge",
  picked_up: "Colis récupéré par le livreur",
  in_transit: "En cours de livraison",
  delivered: "Colis livré",
  delivery_failed: "Tentative de livraison non aboutie",
  returned_to_warehouse: "Colis retourné à l'entrepôt",
  returned_to_merchant: "Colis retourné au commerçant",
  canceled: "Commande annulée",
  refunded: "Commande remboursée",
};

const IN_PROGRESS_STATUSES = new Set<OrderStatus>([
  "new",
  "pending_confirmation",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "picked_up",
  "in_transit",
]);

function getProgressStep(status: OrderStatus): number {
  switch (status) {
    case "new":
    case "pending_confirmation":
      return 1;
    case "confirmed":
    case "preparing":
    case "ready_for_pickup":
      return 2;
    case "picked_up":
    case "in_transit":
      return 3;
    case "delivered":
      return 4;
    default:
      return 0;
  }
}

export default async function SuiviCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const normalizedCode = decodeURIComponent(code).trim().toUpperCase();
  const supabaseConfigured = isSupabaseConfigured();

  if (!supabaseConfigured) {
    return (
      <div className="min-h-screen bg-[#F4F7F5]">
        <LandingNavbar activeHref="/suivi" />
        <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
          <SupabaseNotice context="La consultation publique d'un colis nécessite la connexion Supabase et l'application de la migration 0010 (get_public_parcel_tracking)." />
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-700">
              Code demandé : <strong>{normalizedCode}</strong>. Aucun suivi
              fictif n’est affiché tant que la base n’est pas connectée.
            </p>
            <div className="mt-4">
              <TrackingSearchForm initialCode={normalizedCode} />
            </div>
          </div>
        </main>
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: rawResult, error } = await supabase.rpc(
    "get_public_parcel_tracking",
    { p_tracking_code: normalizedCode }
  );

  const tracking = (rawResult as PublicTrackingPayload | null) ?? {
    found: false,
  };

  if (error || !tracking.found || !tracking.status) {
    return (
      <div className="min-h-screen bg-[#F4F7F5]">
        <LandingNavbar activeHref="/suivi" />
        <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
          <section className="rounded-3xl border border-orange-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-orange-soft text-brand-orange">
                <SearchX className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Code de suivi introuvable
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">
                  Aucun colis ne correspond au code{" "}
                  <strong className="text-slate-900">{normalizedCode}</strong>.
                  Vérifiez que vous avez bien saisi le code complet au format{" "}
                  <code className="rounded bg-brand-surface px-1.5 py-0.5 text-xs">
                    LE-XXXX-XXXX-XXXX
                  </code>
                  .
                </p>
              </div>
            </div>

            <div className="mt-6">
              <TrackingSearchForm initialCode={normalizedCode} />
            </div>
          </section>
        </main>
      </div>
    );
  }

  const isDelivered = tracking.status === "delivered";
  const isInProgress = IN_PROGRESS_STATUSES.has(tracking.status);
  const progressStep = getProgressStep(tracking.status);
  const events = tracking.events ?? [];

  return (
    <div className="min-h-screen bg-[#F4F7F5]">
      <LandingNavbar activeHref="/suivi" />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
        {/* État principal du colis */}
        <section
          className={`rounded-3xl border bg-white p-6 shadow-sm sm:p-8 ${
            isDelivered
              ? "border-emerald-300"
              : isInProgress
                ? "border-orange-200"
                : "border-slate-300"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                  isDelivered
                    ? "bg-brand-emerald-soft text-brand-forest"
                    : isInProgress
                      ? "bg-brand-orange-soft text-brand-orange"
                      : "bg-slate-100 text-slate-700"
                }`}
              >
                {isDelivered ? (
                  <CheckCircle2 className="h-7 w-7" />
                ) : isInProgress ? (
                  <Truck className="h-7 w-7" />
                ) : (
                  <AlertCircle className="h-7 w-7" />
                )}
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Suivi public • {tracking.tracking_code}
                </p>
                <h1 className="mt-1 text-2xl font-bold text-slate-900">
                  {isDelivered
                    ? "Colis livré"
                    : isInProgress
                      ? "Colis en cours"
                      : PUBLIC_STATUS_LABELS[tracking.status]}
                </h1>
                <p className="mt-1 text-sm font-medium text-brand-forest">
                  Étape actuelle : {PUBLIC_STATUS_LABELS[tracking.status]}
                </p>
              </div>
            </div>

            {tracking.updated_at && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-surface px-3 py-1 text-xs font-medium text-slate-600">
                <Clock className="h-3.5 w-3.5" />
                {formatNdjamenaDate(tracking.updated_at)}
              </span>
            )}
          </div>

          {/* Barre de progression 4 jalons (pour colis en cours ou livré) */}
          {progressStep > 0 && (
            <div className="mt-6">
              <div className="grid grid-cols-4 gap-2">
                {[
                  { step: 1, label: "Enregistré" },
                  { step: 2, label: "Préparé" },
                  { step: 3, label: "En livraison" },
                  { step: 4, label: "Livré" },
                ].map((milestone) => (
                  <div key={milestone.step} className="space-y-1.5">
                    <div
                      className={`h-2 rounded-full ${
                        milestone.step <= progressStep
                          ? isDelivered
                            ? "bg-brand-emerald"
                            : "bg-brand-orange"
                          : "bg-slate-200"
                      }`}
                    />
                    <p
                      className={`text-[11px] font-semibold ${
                        milestone.step <= progressStep
                          ? "text-slate-800"
                          : "text-slate-400"
                      }`}
                    >
                      {milestone.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Zone générale de livraison (sans repère précis ni coordonnées personnelles) */}
          {tracking.destination && (
            <div className="mt-5 flex items-center gap-2.5 rounded-2xl bg-brand-surface px-4 py-3 text-sm text-slate-700">
              <MapPin className="h-4 w-4 shrink-0 text-brand-forest" />
              <span>
                Zone de destination :{" "}
                <strong>
                  {tracking.destination.city} — {tracking.destination.district}
                </strong>{" "}
                ({tracking.destination.region})
              </span>
            </div>
          )}
        </section>

        {/* Chronologie publique horodatée */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-brand-forest" />
            <h2 className="text-base font-bold text-slate-900">
              Étapes de suivi
            </h2>
          </div>

          {events.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">
              {tracking.created_at
                ? `Colis enregistré le ${formatNdjamenaDate(
                    tracking.created_at
                  )}.`
                : "En attente de mise à jour logistique."}
            </p>
          ) : (
            <ol className="mt-4 space-y-3 border-l-2 border-brand-emerald/30 pl-4">
              {events.map((evt, index) => (
                <li key={`${evt.status}-${evt.created_at}-${index}`} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand-forest" />
                  <p className="text-sm font-semibold text-slate-900">
                    {PUBLIC_STATUS_LABELS[evt.status] ?? evt.status}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatNdjamenaDate(evt.created_at)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Rechercher un autre colis */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Rechercher un autre code de suivi
          </p>
          <TrackingSearchForm />
          <p className="mt-3 text-xs text-slate-500">
            <Link href="/" className="font-semibold text-brand-forest underline">
              Retour à l’accueil LIVRET EXPRESS
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
