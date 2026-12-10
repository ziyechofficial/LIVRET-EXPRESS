"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileSearch,
  LogOut,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { signOutAction } from "@/actions/auth";
import {
  getPaymentProofSignedUrlAction,
  verifyLocalPaymentAction,
} from "@/actions/payment-admin";
import { ROLE_LABELS_FR } from "@/lib/auth/roles";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type { Database } from "@/types/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type PaymentRow = Database["public"]["Tables"]["subscription_payments"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];
type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];

export interface PaymentReviewItem {
  payment: PaymentRow;
  merchant: ProfileRow | null;
  subscription: SubscriptionRow | null;
  plan: PlanRow | null;
}

interface PaymentVerificationBoardProps {
  verifier: ProfileRow;
  items: PaymentReviewItem[];
}

const PROVIDER_LABELS: Record<PaymentRow["provider"], string> = {
  airtel_money: "Airtel Money",
  moov_money: "Moov Money",
  bank_transfer: "Virement bancaire",
  cash_agency: "Paiement en agence / espèces",
  stripe: "Stripe",
};

const PAYMENT_STATUS_BADGE: Record<
  PaymentRow["status"],
  { label: string; classes: string }
> = {
  pending_verification: {
    label: "À vérifier",
    classes: "bg-brand-orange-soft text-amber-900",
  },
  confirmed: {
    label: "Confirmé",
    classes: "bg-brand-emerald-soft text-brand-forest",
  },
  rejected: {
    label: "Rejeté",
    classes: "bg-red-100 text-red-800",
  },
  failed: {
    label: "Échoué",
    classes: "bg-red-100 text-red-800",
  },
};

export function PaymentVerificationBoard({
  verifier,
  items,
}: PaymentVerificationBoardProps) {
  const router = useRouter();
  const [filterStatus, setFilterStatus] = useState<
    "all" | PaymentRow["status"]
  >("pending_verification");
  const [selectedId, setSelectedId] = useState<string | null>(
    items.find((i) => i.payment.status === "pending_verification")?.payment
      .id ??
      items[0]?.payment.id ??
      null
  );

  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingProof, setLoadingProof] = useState(false);
  const [notes, setNotes] = useState("");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [resultBanner, setResultBanner] = useState<{
    type: "active" | "warning" | "rejected";
    message: string;
  } | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const filteredItems = items.filter((item) =>
    filterStatus === "all" ? true : item.payment.status === filterStatus
  );

  const selectedItem =
    items.find((item) => item.payment.id === selectedId) ?? null;

  const handleLoadProof = async (paymentId: string) => {
    setErrorBanner(null);
    setLoadingProof(true);
    setSignedUrl(null);
    try {
      const res = await getPaymentProofSignedUrlAction(paymentId);
      if (!res.ok || !res.signedUrl) {
        setErrorBanner(res.error ?? "Impossible de charger le justificatif.");
        return;
      }
      setSignedUrl(res.signedUrl);
    } finally {
      setLoadingProof(false);
    }
  };

  const handleVerify = async (decision: "confirmed" | "rejected") => {
    if (!selectedItem) return;
    setErrorBanner(null);
    setResultBanner(null);
    setIsProcessing(true);
    try {
      const res = await verifyLocalPaymentAction({
        paymentId: selectedItem.payment.id,
        decision,
        verificationNotes: notes,
      });

      if (!res.ok) {
        setErrorBanner(res.error ?? "Action impossible.");
        return;
      }

      if (decision === "confirmed") {
        if (res.subscriptionActive) {
          setResultBanner({
            type: "active",
            message:
              "Paiement confirmé et abonnement vérifié actif dans Supabase.",
          });
        } else {
          setResultBanner({
            type: "warning",
            message: `Paiement confirmé, mais l'abonnement lu dans Supabase indique le statut : ${
              res.subscriptionStatus ?? "inconnu"
            }.`,
          });
        }
      } else {
        setResultBanner({
          type: "rejected",
          message: "Paiement rejeté avec motif enregistré.",
        });
      }

      setNotes("");
      setSignedUrl(null);
      router.refresh();
    } finally {
      setIsProcessing(false);
    }
  };

  const proofIsPdf =
    selectedItem?.payment.proof_storage_path?.toLowerCase().endsWith(".pdf") ??
    false;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-brand-forest p-6 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10">
            <ShieldCheck className="h-6 w-6 text-brand-orange-amber" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
              Vérification des paiements d’abonnements (
              {ROLE_LABELS_FR[verifier.role]})
            </p>
            <h1 className="text-xl font-bold">{verifier.full_name}</h1>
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
            { id: "pending_verification", label: "À vérifier" },
            { id: "confirmed", label: "Confirmés" },
            { id: "rejected", label: "Rejetés" },
            { id: "failed", label: "Échoués" },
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

      {resultBanner && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
            resultBanner.type === "active"
              ? "border-emerald-200 bg-brand-emerald-soft/50 text-brand-forest"
              : resultBanner.type === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-950"
                : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {resultBanner.type === "active" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
          ) : resultBanner.type === "warning" ? (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
          ) : (
            <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
          )}
          <span className="font-medium">{resultBanner.message}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Liste */}
        <section className="space-y-3 lg:col-span-5">
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
              Aucun paiement dans cette catégorie.
            </div>
          ) : (
            filteredItems.map(({ payment, merchant, plan }) => {
              const badge = PAYMENT_STATUS_BADGE[payment.status];
              const isSelected = selectedId === payment.id;
              return (
                <button
                  key={payment.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(payment.id);
                    setSignedUrl(null);
                    setErrorBanner(null);
                    setNotes("");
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
                        {merchant?.full_name ?? "Commerçant"}
                      </p>
                      <p className="text-xs text-slate-600">
                        {plan?.name ?? payment.plan_code} •{" "}
                        {formatFcfa(payment.amount_xaf)} •{" "}
                        {PROVIDER_LABELS[payment.provider]}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Réf. {payment.external_reference ?? "—"} •{" "}
                    {formatNdjamenaDate(payment.created_at)}
                  </p>
                </button>
              );
            })
          )}
        </section>

        {/* Détail */}
        <section className="lg:col-span-7">
          {!selectedItem ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              Sélectionnez un paiement à gauche pour consulter le justificatif
              privé et statuer.
            </div>
          ) : (
            <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedItem.merchant?.full_name ?? "Commerçant"}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {selectedItem.merchant?.email} •{" "}
                    {selectedItem.merchant?.phone}
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    PAYMENT_STATUS_BADGE[selectedItem.payment.status].classes
                  }`}
                >
                  {PAYMENT_STATUS_BADGE[selectedItem.payment.status].label}
                </span>
              </div>

              <div className="grid gap-3 rounded-2xl bg-brand-surface p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-500">Forfait & montant</p>
                  <p className="font-semibold text-brand-forest">
                    {selectedItem.plan?.name ?? selectedItem.payment.plan_code}{" "}
                    — {formatFcfa(selectedItem.payment.amount_xaf)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Canal & référence</p>
                  <p className="font-medium text-slate-900">
                    {PROVIDER_LABELS[selectedItem.payment.provider]} (
                    {selectedItem.payment.external_reference ?? "—"})
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">
                    Statut KYC du commerçant
                  </p>
                  <p className="font-medium text-slate-900">
                    {selectedItem.merchant?.account_status ?? "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">
                    État actuel de l’abonnement en base
                  </p>
                  <p className="font-semibold text-slate-900">
                    {selectedItem.subscription?.status ?? "—"}
                  </p>
                </div>
              </div>

              {/* Justificatif privé payment-proofs */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Justificatif privé (<code>payment-proofs</code>)
                  </p>
                  {selectedItem.payment.proof_storage_path && (
                    <button
                      type="button"
                      disabled={loadingProof}
                      onClick={() => handleLoadProof(selectedItem.payment.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-brand-forest px-3.5 py-2 text-xs font-semibold text-brand-forest hover:bg-brand-emerald-soft/40 disabled:opacity-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {loadingProof
                        ? "Chargement..."
                        : "Afficher le justificatif (lien 5 min)"}
                    </button>
                  )}
                </div>

                {signedUrl ? (
                  <div className="rounded-2xl border border-slate-200 p-3">
                    {proofIsPdf ? (
                      <a
                        href={signedUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-forest underline"
                      >
                        <FileSearch className="h-4 w-4" />
                        Ouvrir le justificatif PDF privé
                      </a>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={signedUrl}
                        alt="Justificatif de paiement"
                        className="max-h-96 w-full rounded-xl object-contain"
                      />
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    {selectedItem.payment.proof_storage_path
                      ? "Cliquez sur « Afficher le justificatif » pour générer une URL signée privée."
                      : "Aucun justificatif déposé pour ce paiement."}
                  </p>
                )}
              </div>

              {errorBanner && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {errorBanner}
                </p>
              )}

              {/* Décision sur paiement local en attente */}
              {selectedItem.payment.status === "pending_verification" &&
              selectedItem.payment.provider !== "stripe" ? (
                <div className="space-y-4 border-t border-slate-100 pt-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Note ou motif (obligatoire en cas de rejet)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ex. Référence introuvable ou montant reçu différent..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
                    />
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleVerify("confirmed")}
                      className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forest-dark disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Confirmer le paiement
                    </button>

                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleVerify("rejected")}
                      className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-50 px-5 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      Rejeter avec motif
                    </button>
                  </div>
                </div>
              ) : (
                selectedItem.payment.verification_notes && (
                  <div className="rounded-2xl border border-slate-200 bg-brand-surface p-3.5 text-xs text-slate-700">
                    <strong>Note de vérification :</strong>{" "}
                    {selectedItem.payment.verification_notes}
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
