"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Info,
  RefreshCw,
  Send,
  XCircle,
} from "lucide-react";
import { PaymentProofCapture } from "@/components/subscriptions/payment-proof-capture";
import { formatFcfa, formatNdjamenaDate } from "@/lib/formatters";
import type {
  LocalPaymentMethodInfo,
  LocalPaymentProviderCode,
} from "@/lib/payments/local-instructions";
import { uploadPrivatePaymentProof } from "@/lib/payments/upload-proof";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { localPaymentSubmissionSchema } from "@/schemas/subscription";
import type { Database } from "@/types/database.types";

type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];
type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];
type PaymentRow = Database["public"]["Tables"]["subscription_payments"]["Row"];

interface SubscriptionPaymentViewProps {
  merchantId: string;
  subscription: SubscriptionRow;
  targetPlan: PlanRow;
  payments: PaymentRow[];
  localMethods: LocalPaymentMethodInfo[];
  stripeConfigured: boolean;
}

const PROVIDER_LABELS: Record<PaymentRow["provider"], string> = {
  airtel_money: "Mobile Money — Airtel Money",
  moov_money: "Mobile Money — Moov Money",
  bank_transfer: "Virement bancaire",
  cash_agency: "En espèces (Cash / Agence)",
  stripe: "Carte bancaire (Stripe)",
};

const PAYMENT_STATUS_BADGE: Record<
  PaymentRow["status"],
  { label: string; classes: string }
> = {
  pending_verification: {
    label: "En attente de vérification",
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

export function SubscriptionPaymentView({
  merchantId,
  subscription,
  targetPlan,
  payments,
  localMethods,
  stripeConfigured,
}: SubscriptionPaymentViewProps) {
  const router = useRouter();
  const displayedLocalMethods = localMethods.filter(
    (m) => m.code !== "bank_transfer" || Boolean(m.instructionText)
  );
  const [provider, setProvider] = useState<LocalPaymentProviderCode>(
    displayedLocalMethods[0]?.code ?? "airtel_money"
  );
  const [externalReference, setExternalReference] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const pendingPayment =
    payments.find((p) => p.status === "pending_verification") ?? null;
  const latestPayment = payments[0] ?? null;

  const daysUntilExpiry =
    subscription.current_period_end !== null
      ? Math.ceil(
          (new Date(subscription.current_period_end).getTime() - Date.now()) /
            86400_000
        )
      : null;
  const isRenewalReminderDue =
    daysUntilExpiry !== null && daysUntilExpiry <= 7;

  const selectedMethodInfo =
    localMethods.find((m) => m.code === provider) ?? null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (pendingPayment) {
      setErrorMessage(
        "Un justificatif est déjà en cours de vérification pour cet abonnement."
      );
      return;
    }

    const parsed = localPaymentSubmissionSchema.safeParse({
      subscriptionId: subscription.id,
      planCode: targetPlan.code,
      provider,
      externalReference,
    });

    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Informations de paiement invalides."
      );
      return;
    }

    if (!proofFile) {
      setErrorMessage(
        "Veuillez joindre votre justificatif de paiement (image ou PDF)."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const proofStoragePath = await uploadPrivatePaymentProof({
        merchantId,
        subscriptionId: subscription.id,
        file: proofFile,
      });

      const supabase = createSupabaseBrowserClient();
      const { error: insertError } = await supabase
        .from("subscription_payments")
        .insert({
          subscription_id: subscription.id,
          merchant_id: merchantId,
          plan_code: targetPlan.code,
          amount_xaf: targetPlan.monthly_price_xaf,
          provider: parsed.data.provider,
          external_reference: parsed.data.externalReference,
          proof_storage_path: proofStoragePath,
          status: "pending_verification",
        });

      if (insertError) {
        throw new Error(insertError.message);
      }

      setExternalReference("");
      setProofFile(null);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Impossible d'envoyer le justificatif de paiement."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/abonnement/selection"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-forest hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour aux forfaits
        </Link>

        <button
          type="button"
          onClick={() => router.refresh()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Actualiser l’état
        </button>
      </div>

      {/* Résumé du forfait et de l'état réel en base */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Abonnement commerçant
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              Formule {targetPlan.name} —{" "}
              <span className="text-brand-forest">
                {formatFcfa(targetPlan.monthly_price_xaf)} / mois
              </span>
            </h1>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              subscription.status === "active"
                ? "bg-brand-emerald-soft text-brand-forest"
                : subscription.status === "pending_initial_payment"
                  ? "bg-brand-orange-soft text-amber-900"
                  : "bg-red-100 text-red-800"
            }`}
          >
            {subscription.status === "active" && "Abonnement actif"}
            {subscription.status === "pending_initial_payment" &&
              "En attente de paiement"}
            {subscription.status === "grace_period" && "Délai de grâce"}
            {subscription.status === "past_due_locked" && "Suspendu (impayé)"}
            {subscription.status === "canceled" && "Résilié"}
          </span>
        </div>

        {subscription.status === "active" && (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl border border-emerald-200 bg-brand-emerald-soft/40 p-4 text-sm text-slate-800">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-forest" />
                <div className="space-y-1">
                  <p className="font-semibold text-brand-forest">
                    Votre abonnement est activé dans Supabase
                  </p>
                  {subscription.current_period_start &&
                    subscription.current_period_end && (
                      <p className="text-xs text-slate-700">
                        Période en cours : du{" "}
                        {formatNdjamenaDate(subscription.current_period_start)}{" "}
                        au {formatNdjamenaDate(subscription.current_period_end)}
                        .
                      </p>
                    )}
                  {subscription.activation_source && (
                    <p className="text-xs text-slate-600">
                      Origine d’activation :{" "}
                      {subscription.activation_source ===
                      "local_payment_verified"
                        ? "Paiement local vérifié"
                        : "Confirmation serveur Stripe"}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {isRenewalReminderDue && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                <p className="font-bold">
                  Rappel de renouvellement (échéance dans{" "}
                  {Math.max(0, daysUntilExpiry ?? 0)} jour(s))
                </p>
                <p className="mt-0.5">
                  Vous pouvez soumettre dès maintenant votre justificatif de
                  renouvellement mensuel ci-dessous pour éviter toute
                  interruption de création ou d&apos;import de commandes.
                </p>
              </div>
            )}
          </div>
        )}

        {(subscription.status === "grace_period" ||
          subscription.status === "past_due_locked") && (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
            <p className="font-bold">
              {subscription.status === "grace_period"
                ? "Abonnement en délai de grâce — Renouvellement requis"
                : "Abonnement verrouillé pour impayé — Lecture seule"}
            </p>
            <p className="mt-1">
              Déposez votre justificatif de renouvellement mensuel ci-dessous
              pour réactiver la création de commandes et les imports.
            </p>
          </div>
        )}
      </section>

      {/* Paiement en attente de vérification */}
      {pendingPayment && (
        <section className="rounded-3xl border border-orange-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-6 w-6 shrink-0 text-brand-orange" />
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-slate-900">
                Paiement soumis — en attente de vérification
              </h2>
              <p className="text-sm text-slate-600">
                Votre justificatif ({PROVIDER_LABELS[pendingPayment.provider]},
                référence{" "}
                <strong>{pendingPayment.external_reference ?? "—"}</strong>,
                montant{" "}
                <strong>{formatFcfa(pendingPayment.amount_xaf)}</strong>) a été
                enregistré dans l’espace privé le{" "}
                {formatNdjamenaDate(pendingPayment.created_at)}.
              </p>
              <p className="text-xs text-slate-500">
                Votre abonnement passera automatiquement à l’état{" "}
                <strong>actif</strong> dès confirmation du paiement par
                l’administration ou la Direction.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Alerte dernier paiement rejeté ou échoué */}
      {!pendingPayment &&
        latestPayment &&
        (latestPayment.status === "rejected" ||
          latestPayment.status === "failed") && (
          <section className="rounded-3xl border border-red-200 bg-red-50 p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-red-600" />
              <div>
                <h2 className="text-base font-bold text-red-900">
                  Dernier paiement non validé (
                  {PAYMENT_STATUS_BADGE[latestPayment.status].label})
                </h2>
                <p className="mt-1 text-sm text-red-800">
                  <strong>Motif :</strong>{" "}
                  {latestPayment.verification_notes ??
                    latestPayment.failure_reason ??
                    "Veuillez soumettre un nouveau justificatif valide."}
                </p>
              </div>
            </div>
          </section>
        )}

      {/* Formulaire de paiement local avec justificatif (initialisation, changement ou renouvellement) */}
      {!pendingPayment && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-8"
          >
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Paiement Mobile Money ou en espèces (Cash)
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Sélectionnez Mobile Money ou Espèces (Cash), saisissez votre
                référence et déposez votre reçu vers le stockage privé.
              </p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3">
              {displayedLocalMethods.map((method) => {
                const selected = provider === method.code;
                return (
                  <button
                    key={method.code}
                    type="button"
                    onClick={() => setProvider(method.code)}
                    className={`rounded-2xl border-2 p-3.5 text-left transition ${
                      selected
                        ? "border-brand-forest bg-brand-emerald-soft/35"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900">
                      {method.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {method.instructionText
                        ? "Instructions configurées"
                        : "Instructions réelles à fournir"}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Instructions réelles ou mention explicite qu'elles restent à fournir */}
            {selectedMethodInfo?.instructionText ? (
              <div className="rounded-2xl border border-emerald-200 bg-brand-emerald-soft/35 p-4 text-sm text-slate-800">
                <p className="font-semibold text-brand-forest">
                  Instructions {selectedMethodInfo.label} :
                </p>
                <p className="mt-1 whitespace-pre-wrap">
                  {selectedMethodInfo.instructionText}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
                  <div>
                    <p className="font-semibold">
                      Instructions réelles de paiement à fournir
                    </p>
                    <p className="mt-0.5 text-xs text-amber-900">
                      Aucun numéro Mobile Money, compte bancaire ou guichet
                      officiel n’est encore configuré pour{" "}
                      <strong>{selectedMethodInfo?.label}</strong>. Rapprochez-vous
                      de l’administration LIVRET EXPRESS pour obtenir les
                      coordonnées exactes avant d’effectuer un transfert.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="external-ref"
                className="mb-1.5 block text-sm font-medium text-slate-800"
              >
                Référence de transaction / numéro de reçu *
              </label>
              <input
                id="external-ref"
                type="text"
                required
                value={externalReference}
                onChange={(e) => setExternalReference(e.target.value)}
                placeholder="Ex. Référence affichée sur votre SMS ou bordereau"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-brand-forest"
              />
            </div>

            <PaymentProofCapture file={proofFile} onChange={setProofFile} />

            {errorMessage && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-forest px-6 py-3 text-sm font-semibold text-white transition hover:bg-brand-forest-dark disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {isSubmitting
                ? "Envoi du justificatif..."
                : `Soumettre le justificatif (${formatFcfa(
                    targetPlan.monthly_price_xaf
                  )})`}
            </button>
          </form>

          {/* Carte fournisseur Stripe optionnel (désactivé tant que non configuré) */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2.5">
                <CreditCard className="h-5 w-5 text-slate-500" />
                <h3 className="font-bold text-slate-900">
                  Paiement par carte (Stripe)
                </h3>
              </div>

              {stripeConfigured ? (
                <div className="mt-3 space-y-2 text-xs text-slate-600">
                  <p>
                    Les clés Stripe sont détectées, mais l’activation du
                    connecteur serveur Webhook Stripe sera branchée lors de la
                    mise en service du fournisseur en ligne.
                  </p>
                  <button
                    type="button"
                    disabled
                    className="w-full cursor-not-allowed rounded-xl bg-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600"
                  >
                    Checkout Stripe non encore raccordé
                  </button>
                </div>
              ) : (
                <div className="mt-3 space-y-2.5 text-xs text-slate-600">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                    <Info className="h-3.5 w-3.5" />
                    Désactivé
                  </div>
                  <p>
                    Stripe est un fournisseur optionnel actuellement désactivé
                    car aucun compte ou clé Stripe n’est configuré. Utilisez le
                    paiement local avec justificatif ci-contre.
                  </p>
                  <button
                    type="button"
                    disabled
                    className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-500"
                  >
                    Payer par carte (désactivé)
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Historique des paiements soumis */}
      {payments.length > 0 && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Historique de vos paiements d’abonnement
          </h2>
          <div className="mt-4 space-y-2.5">
            {payments.map((payment) => {
              const badge = PAYMENT_STATUS_BADGE[payment.status];
              return (
                <div
                  key={payment.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-surface px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {PROVIDER_LABELS[payment.provider]} —{" "}
                      {formatFcfa(payment.amount_xaf)}
                    </p>
                    <p className="text-xs text-slate-600">
                      Réf. {payment.external_reference ?? "—"} •{" "}
                      {formatNdjamenaDate(payment.created_at)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${badge.classes}`}
                  >
                    {badge.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
