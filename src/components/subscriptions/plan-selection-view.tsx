"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { selectOrResumeSubscriptionAction } from "@/actions/subscription";
import { formatFcfa } from "@/lib/formatters";
import { WORKSPACE_COMMON_TRANSLATIONS } from "@/lib/i18n/app-translations";
import { useAppLanguage } from "@/lib/i18n/translations";
import type { PlanChoice } from "@/schemas/kyc";
import type { Database } from "@/types/database.types";

type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];
type PaymentRow = Database["public"]["Tables"]["subscription_payments"]["Row"];

interface PlanSelectionViewProps {
  plans: PlanRow[];
  currentSubscription: SubscriptionRow | null;
  latestPayment: PaymentRow | null;
  defaultPlanCode: PlanChoice;
}

function getPlanHighlights(plan: PlanRow): string[] {
  const storesLabel =
    plan.max_stores === null
      ? "Boutiques illimitées"
      : `${plan.max_stores} boutique${plan.max_stores > 1 ? "s" : ""} maximum`;

  const notifLabel =
    plan.notifications_level === "final_only"
      ? "Notifications finales uniquement (Livré / Retour)"
      : "Notifications de tous les mouvements des colis";

  const features = [storesLabel, notifLabel];

  if (plan.code === "standard") {
    features.push(
      "Saisie manuelle des commandes",
      "Confirmation par vous ou par un Closer",
      "Rapports quotidiens et historique financier"
    );
  }

  if (plan.allows_integrations) {
    features.push("Intégrations Shopify & YouCan (import automatique)");
  }

  if (plan.allows_inventory && !plan.allows_multi_warehouse) {
    features.push("Suivi détaillé des commandes et des stocks");
  }

  if (plan.allows_multi_warehouse || plan.allows_packaging) {
    features.push(
      "Gestion avancée des stocks, multi-entrepôts et emballages",
      "Ventes et rapports de gestion avancés"
    );
  }

  features.push("Photos des livreurs strictement privées (non visibles)");
  return features;
}

export function PlanSelectionView({
  plans,
  currentSubscription,
  latestPayment,
  defaultPlanCode,
}: PlanSelectionViewProps) {
  const router = useRouter();
  const lang = useAppLanguage();
  const subT = WORKSPACE_COMMON_TRANSLATIONS[lang].subscriptions;
  const isRtl = lang === "ar";
  const [selectedPlan, setSelectedPlan] = useState<PlanChoice>(
    currentSubscription?.plan_code ?? defaultPlanCode
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasPendingInitial =
    currentSubscription?.status === "pending_initial_payment";
  const hasActiveOrGrace =
    currentSubscription?.status === "active" ||
    currentSubscription?.status === "grace_period";

  const activePendingPlan = hasPendingInitial
    ? plans.find((p) => p.code === currentSubscription.plan_code) ?? null
    : null;

  const handleConfirm = async (planCode: PlanChoice) => {
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const result = await selectOrResumeSubscriptionAction(planCode);
      if (!result.ok) {
        if (result.redirectTo) {
          router.push(result.redirectTo);
          return;
        }
        setErrorMessage(result.error ?? "Impossible de préparer l'abonnement.");
        return;
      }

      router.push(result.redirectTo ?? "/abonnement/paiement");
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="space-y-6">
      <div className="rounded-3xl bg-brand-forest p-6 text-white shadow-sm sm:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-100">
          <ShieldCheck className="h-4 w-4 text-emerald-300" />
          KYC ✓
        </div>
        <h1 className="mt-3 text-2xl font-bold sm:text-3xl">
          {subT.selectTitle}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-emerald-100/90">
          {subT.selectSubtitle}
        </p>
      </div>

      {/* Bandeau reprise d'abonnement existant en attente de paiement */}
      {hasPendingInitial && currentSubscription && (
        <section className="rounded-3xl border-2 border-brand-orange bg-brand-orange-soft/45 p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-6 w-6 shrink-0 text-brand-orange" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Abonnement en attente de paiement
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  Vous avez déjà sélectionné la formule{" "}
                  <strong>
                    {activePendingPlan?.name ?? currentSubscription.plan_code}
                  </strong>{" "}
                  (
                  {activePendingPlan
                    ? `${formatFcfa(activePendingPlan.monthly_price_xaf)} / mois`
                    : ""}
                  ). Reprenez cet abonnement sans créer de doublon.
                </p>
                {latestPayment?.status === "pending_verification" && (
                  <p className="mt-1.5 text-xs font-semibold text-brand-forest">
                    Un justificatif de paiement est déjà en cours de
                    vérification.
                  </p>
                )}
              </div>
            </div>

            <Link
              href="/abonnement/paiement"
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forest-dark"
            >
              {subT.resumePaymentBtn}
              <ArrowRight className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} />
            </Link>
          </div>
        </section>
      )}

      {/* Bandeau abonnement déjà actif */}
      {hasActiveOrGrace && currentSubscription && (
        <section className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-forest">
                Abonnement actuel :{" "}
                {currentSubscription.status === "active"
                  ? "Actif"
                  : "Délai de grâce"}
              </p>
              <p className="mt-1 text-base font-bold text-slate-900">
                Formule{" "}
                {plans.find((p) => p.code === currentSubscription.plan_code)
                  ?.name ?? currentSubscription.plan_code}
              </p>
            </div>
            <Link
              href="/abonnement/paiement"
              className="inline-flex items-center gap-2 rounded-xl border border-brand-forest px-4 py-2 text-sm font-semibold text-brand-forest hover:bg-brand-emerald-soft/40"
            >
              Voir mes paiements / renouveler
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      )}

      {/* Cartes des 3 formules depuis subscription_plans */}
      {plans.length === 0 ? (
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
          Aucun forfait actif trouvé dans <code>subscription_plans</code>.
          Vérifiez que les migrations et les données initiales ont été appliquées
          sur Supabase.
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          {plans.map((plan) => {
            const isSelected = selectedPlan === plan.code;
            const isPro = plan.code === "pro";
            const isProMax = plan.code === "pro_max";
            const highlights = getPlanHighlights(plan);
            const isLockedPendingOther =
              hasPendingInitial && currentSubscription?.plan_code !== plan.code;

            return (
              <div
                key={plan.code}
                className={`flex flex-col justify-between rounded-3xl border-2 bg-white p-6 shadow-sm transition ${
                  isSelected
                    ? "border-brand-forest ring-2 ring-brand-emerald/20"
                    : "border-slate-200"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-bold text-slate-900">
                      {plan.name}
                    </h2>
                    {isPro && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-orange px-2.5 py-1 text-[11px] font-bold text-white">
                        <Sparkles className="h-3 w-3" />
                        Populaire
                      </span>
                    )}
                    {isProMax && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-emerald-soft px-2.5 py-1 text-[11px] font-bold text-brand-forest">
                        <Crown className="h-3 w-3" />
                        Complet
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold text-brand-forest" dir="ltr">
                      {formatFcfa(plan.monthly_price_xaf)}
                    </span>
                    <span className="text-sm text-slate-500">{subT.perMonth}</span>
                  </div>

                  <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                    {highlights.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-emerald" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-4">
                  {hasPendingInitial ? (
                    currentSubscription?.plan_code === plan.code ? (
                      <Link
                        href="/abonnement/paiement"
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-forest px-4 py-3 text-sm font-semibold text-white hover:bg-brand-forest-dark"
                      >
                        {subT.resumePaymentBtn}
                        <ArrowRight className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled={isLockedPendingOther}
                        className="flex min-h-[48px] w-full cursor-not-allowed items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-xs font-semibold text-slate-500"
                      >
                        Un autre abonnement est déjà en attente
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        setSelectedPlan(plan.code);
                        void handleConfirm(plan.code);
                      }}
                      className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition disabled:opacity-50 ${
                        isPro
                          ? "bg-brand-orange text-white hover:bg-amber-600"
                          : "bg-brand-forest text-white hover:bg-brand-forest-dark"
                      }`}
                    >
                      {isSubmitting && isSelected
                        ? "..."
                        : `${subT.confirmPlanBtn} — ${plan.name}`}
                      <ArrowRight className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {errorMessage && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
