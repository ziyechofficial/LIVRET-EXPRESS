"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Eye,
  FileSearch,
  LogOut,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { signOutAction } from "@/actions/auth";
import {
  getKycSignedUrlsAction,
  reviewKycApplicationAction,
} from "@/actions/kyc-admin";
import { ROLE_LABELS_FR } from "@/lib/auth/roles";
import { formatNdjamenaDate } from "@/lib/formatters";
import type { Database, KycDocKind } from "@/types/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type ApplicationRow = Database["public"]["Tables"]["partner_applications"]["Row"];
type KycDocRow = Database["public"]["Tables"]["kyc_documents"]["Row"];
type LegalAcceptanceRow = Database["public"]["Tables"]["legal_acceptances"]["Row"];

export interface ApplicationWithDetails {
  application: ApplicationRow;
  applicant: ProfileRow | null;
  kycDocs: KycDocRow[];
  legalAcceptances: LegalAcceptanceRow[];
}

interface KycReviewBoardProps {
  reviewer: ProfileRow;
  items: ApplicationWithDetails[];
}

const STATUS_BADGE: Record<
  ApplicationRow["status"],
  { label: string; classes: string }
> = {
  pending_review: {
    label: "En attente",
    classes: "bg-brand-orange-soft text-amber-900",
  },
  approved: {
    label: "Approuvé",
    classes: "bg-brand-emerald-soft text-brand-forest",
  },
  rejected: {
    label: "Refusé",
    classes: "bg-red-100 text-red-800",
  },
};

const DOC_TITLES: Record<KycDocKind, string> = {
  id_front: "Pièce d'identité — Recto",
  id_back: "Pièce d'identité — Verso",
  selfie: "Selfie de vérification",
};

export function KycReviewBoard({ reviewer, items }: KycReviewBoardProps) {
  const router = useRouter();
  const [filterStatus, setFilterStatus] = useState<
    "all" | ApplicationRow["status"]
  >("pending_review");
  const [selectedId, setSelectedId] = useState<string | null>(
    items.find((i) => i.application.status === "pending_review")?.application
      .id ??
      items[0]?.application.id ??
      null
  );

  const [signedUrls, setSignedUrls] = useState<
    Partial<Record<KycDocKind, string>>
  >({});
  const [loadingUrls, setLoadingUrls] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isDeciding, setIsDeciding] = useState(false);

  const filteredItems = items.filter((item) =>
    filterStatus === "all" ? true : item.application.status === filterStatus
  );

  const selectedItem =
    items.find((item) => item.application.id === selectedId) ?? null;

  const handleLoadSignedUrls = async (applicationId: string) => {
    setFeedback(null);
    setLoadingUrls(true);
    setSignedUrls({});
    try {
      const result = await getKycSignedUrlsAction(applicationId);
      if (!result.ok || !result.urls) {
        setFeedback(result.error ?? "Impossible de charger les pièces.");
        return;
      }
      setSignedUrls(result.urls);
    } finally {
      setLoadingUrls(false);
    }
  };

  const handleDecision = async (decision: "approved" | "rejected") => {
    if (!selectedItem) return;
    setFeedback(null);
    setIsDeciding(true);
    try {
      const result = await reviewKycApplicationAction({
        applicationId: selectedItem.application.id,
        decision,
        rejectionReason: decision === "rejected" ? rejectionReason : undefined,
      });

      if (!result.ok) {
        setFeedback(result.error ?? "Décision refusée.");
        return;
      }

      setRejectionReason("");
      setSignedUrls({});
      router.refresh();
    } finally {
      setIsDeciding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête examinateur */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10">
            <ShieldCheck className="h-6 w-6 text-brand-orange-amber" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
              Vérification des dossiers KYC ({ROLE_LABELS_FR[reviewer.role]})
            </p>
            <h1 className="text-xl font-bold">{reviewer.full_name}</h1>
          </div>
        </div>

        <form action={signOutAction}>
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
          >
            <LogOut className="h-4 w-4" />
            Déconnexion
          </button>
        </form>
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "pending_review", label: "En attente" },
            { id: "approved", label: "Approuvés" },
            { id: "rejected", label: "Refusés" },
            { id: "all", label: "Tous" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterStatus(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              filterStatus === tab.id
                ? "bg-brand-forest text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Liste des dossiers */}
        <section className="space-y-3 lg:col-span-5">
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              Aucun dossier dans cette catégorie.
            </div>
          ) : (
            filteredItems.map(({ application, applicant }) => {
              const badge = STATUS_BADGE[application.status];
              const isSelected = selectedId === application.id;
              return (
                <button
                  key={application.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(application.id);
                    setSignedUrls({});
                    setFeedback(null);
                    setRejectionReason("");
                  }}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? "border-brand-forest bg-brand-emerald-soft/30 shadow-sm"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {applicant?.full_name ?? "Candidat"}
                      </p>
                      <p className="text-xs text-slate-600">
                        {application.also_closer || application.also_courier
                          ? "Livreur & Closer (Cumulé)"
                          : ROLE_LABELS_FR[application.requested_role]}{" "}
                        • Soumission n°{application.submission_number}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    {applicant?.phone} • Reçu le{" "}
                    {formatNdjamenaDate(application.created_at)}
                  </p>
                </button>
              );
            })
          )}
        </section>

        {/* Détail & Décision */}
        <section className="lg:col-span-7">
          {!selectedItem ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              Sélectionnez un dossier à gauche pour consulter ses informations et
              ses pièces KYC.
            </div>
          ) : (
            <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedItem.applicant?.full_name ?? "Candidat"}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {selectedItem.application.also_closer ||
                    selectedItem.application.also_courier
                      ? "Livreur & Closer (Cumulé)"
                      : ROLE_LABELS_FR[selectedItem.application.requested_role]}{" "}
                    • {selectedItem.applicant?.email} •{" "}
                    {selectedItem.applicant?.phone}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    STATUS_BADGE[selectedItem.application.status].classes
                  }`}
                >
                  {STATUS_BADGE[selectedItem.application.status].label}
                </span>
              </div>

              {/* Détails métier */}
              <div className="grid gap-3 rounded-2xl bg-brand-surface p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500">Ville / Quartier</p>
                  <p className="font-medium text-slate-900">
                    {selectedItem.applicant?.city ?? "—"} /{" "}
                    {selectedItem.applicant?.district ?? "—"}
                  </p>
                </div>

                {selectedItem.application.business_name && (
                  <>
                    <div>
                      <p className="text-xs text-slate-500">Boutique</p>
                      <p className="font-medium text-slate-900">
                        {selectedItem.application.business_name}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs text-slate-500">
                        Localisation boutique & repère
                      </p>
                      <p className="font-medium text-slate-900">
                        {selectedItem.application.business_city} —{" "}
                        {selectedItem.application.business_district} (
                        {selectedItem.application.business_landmark})
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">
                        Forfait envisagé (indicatif)
                      </p>
                      <p className="font-medium uppercase text-brand-forest">
                        {selectedItem.application.intended_plan_code ?? "—"}
                      </p>
                    </div>
                  </>
                )}

                {selectedItem.application.vehicle_type && (
                  <div>
                    <p className="text-xs text-slate-500">Engin (Livreur)</p>
                    <p className="font-medium text-slate-900">
                      {selectedItem.application.vehicle_type}{" "}
                      {selectedItem.application.vehicle_plate
                        ? `(${selectedItem.application.vehicle_plate})`
                        : ""}
                    </p>
                  </div>
                )}

                {selectedItem.application.closer_experience && (
                  <div className="sm:col-span-2">
                    <p className="text-xs text-slate-500">Expérience Closer</p>
                    <p className="font-medium text-slate-900">
                      {selectedItem.application.closer_experience}
                    </p>
                  </div>
                )}
              </div>

              {/* Consentements légaux enregistrés */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Consentements légaux acceptés
                </p>
                {selectedItem.legalAcceptances.length === 0 ? (
                  <p className="mt-1 text-xs text-amber-700">
                    Aucune acceptation légale trouvée.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1 text-xs text-slate-700">
                    {selectedItem.legalAcceptances.map((acc) => (
                      <li key={acc.id}>
                        • <strong>{acc.doc_type.toUpperCase()}</strong> (version{" "}
                        {acc.version_snapshot}) accepté le{" "}
                        {formatNdjamenaDate(acc.accepted_at)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Pièces KYC privées */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Pièces d’identité privées ({selectedItem.kycDocs.length})
                  </p>
                  <button
                    type="button"
                    disabled={loadingUrls}
                    onClick={() =>
                      handleLoadSignedUrls(selectedItem.application.id)
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand-forest px-3.5 py-2 text-xs font-semibold text-brand-forest hover:bg-brand-emerald-soft/40 disabled:opacity-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {loadingUrls
                      ? "Chargement des liens privés..."
                      : "Afficher les pièces (lien temporaire 5 min)"}
                  </button>
                </div>

                {Object.keys(signedUrls).length > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {selectedItem.kycDocs.map((doc) => {
                      const url = signedUrls[doc.doc_kind];
                      const isPdf = doc.mime_type === "application/pdf";
                      return (
                        <div
                          key={doc.id}
                          className="rounded-2xl border border-slate-200 p-3"
                        >
                          <p className="mb-2 text-xs font-semibold text-slate-800">
                            {DOC_TITLES[doc.doc_kind]}
                          </p>
                          {url ? (
                            isPdf ? (
                              <a
                                href={url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-forest underline"
                              >
                                <FileSearch className="h-4 w-4" />
                                Ouvrir le PDF privé
                              </a>
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={url}
                                alt={DOC_TITLES[doc.doc_kind]}
                                className="h-36 w-full rounded-xl object-cover"
                              />
                            )
                          ) : (
                            <p className="text-xs text-slate-500">
                              Lien indisponible
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Cliquez sur « Afficher les pièces » pour générer des URL
                    signées temporaires contrôlées par votre permission{" "}
                    <code>can_review_kyc</code>.
                  </p>
                )}
              </div>

              {feedback && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {feedback}
                </p>
              )}

              {/* Actions Approuver / Refuser */}
              {selectedItem.application.status === "pending_review" ? (
                <div className="space-y-4 border-t border-slate-100 pt-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Motif de refus (obligatoire en cas de refus)
                    </label>
                    <textarea
                      rows={2}
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="Ex. Pièce d'identité floue ou selfie non conforme..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                    />
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      disabled={isDeciding}
                      onClick={() => handleDecision("approved")}
                      className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forest-dark disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approuver le dossier
                    </button>

                    <button
                      type="button"
                      disabled={isDeciding}
                      onClick={() => handleDecision("rejected")}
                      className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-50 px-5 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Refuser avec motif
                    </button>
                  </div>
                </div>
              ) : (
                selectedItem.application.rejection_reason && (
                  <div className="rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                    <strong>Motif enregistré :</strong>{" "}
                    {selectedItem.application.rejection_reason}
                  </div>
                )
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
