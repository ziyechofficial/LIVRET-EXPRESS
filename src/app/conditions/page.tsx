"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Crown, Headphones, ShieldCheck, Store, Truck } from "lucide-react";
import { BrandHeader } from "@/components/brand/brand-header";
import { ProfileConditionsAcceptance } from "@/components/legal/profile-conditions-acceptance";
import type { PlanChoice, PublicProfileChoice } from "@/schemas/kyc";

type AcceptancePreviewScenario =
  | { id: "merchant_standard"; label: "Commerçant — Standard (7 500 FCFA)"; profile: "merchant"; plan: "standard" }
  | { id: "merchant_pro"; label: "Commerçant — PRO (12 500 FCFA)"; profile: "merchant"; plan: "pro" }
  | { id: "merchant_pro_max"; label: "Commerçant — PRO MAX (17 500 FCFA)"; profile: "merchant"; plan: "pro_max" }
  | { id: "closer"; label: "Closer (500 FCFA / confirmation)"; profile: "closer"; plan: "standard" }
  | { id: "courier"; label: "Livreur"; profile: "courier"; plan: "standard" };

const SCENARIOS: AcceptancePreviewScenario[] = [
  {
    id: "merchant_standard",
    label: "Commerçant — Standard (7 500 FCFA)",
    profile: "merchant",
    plan: "standard",
  },
  {
    id: "merchant_pro",
    label: "Commerçant — PRO (12 500 FCFA)",
    profile: "merchant",
    plan: "pro",
  },
  {
    id: "merchant_pro_max",
    label: "Commerçant — PRO MAX (17 500 FCFA)",
    profile: "merchant",
    plan: "pro_max",
  },
  {
    id: "closer",
    label: "Closer (500 FCFA / confirmation)",
    profile: "closer",
    plan: "standard",
  },
  {
    id: "courier",
    label: "Livreur",
    profile: "courier",
    plan: "standard",
  },
];

export default function ConditionsAcceptancePreviewPage() {
  const [selectedId, setSelectedId] =
    useState<AcceptancePreviewScenario["id"]>("merchant_standard");
  const [acceptCgu, setAcceptCgu] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);

  const active =
    SCENARIOS.find((s) => s.id === selectedId) ?? SCENARIOS[0];

  const handleSelectScenario = (id: AcceptancePreviewScenario["id"]) => {
    setSelectedId(id);
    setAcceptCgu(false);
    setAcceptPrivacy(false);
  };

  const canContinue = acceptCgu && acceptPrivacy;

  return (
    <div className="min-h-screen bg-[#F3F5F8] text-slate-900">
      <BrandHeader />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {/* Bandeau d'en-tête Bleu Marine / Jaune / Blanc */}
        <section className="rounded-3xl bg-[#071124] p-6 text-white shadow-md sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#F5B700] px-3 py-1 text-xs font-extrabold text-[#071124]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Validation des pages d&apos;acceptation par profil</span>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Conditions Générales d&apos;Utilisation et d&apos;Engagement
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
            Chaque profil (et chaque formule Commerçant) n&apos;affiche que les
            clauses qui le concernent. Sélectionnez un profil ci-dessous pour
            examiner l&apos;écran exact présenté lors de l&apos;inscription.
          </p>

          {/* Sélecteur de profil / formule pour validation visuelle */}
          <div className="mt-5 flex flex-wrap gap-2">
            {SCENARIOS.map((sc) => {
              const isSelected = sc.id === active.id;
              const Icon =
                sc.profile === "closer"
                  ? Headphones
                  : sc.profile === "courier"
                    ? Truck
                    : sc.plan === "pro_max"
                      ? Crown
                      : Store;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleSelectScenario(sc.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                    isSelected
                      ? "bg-[#F5B700] text-[#071124] shadow-sm"
                      : "border border-white/20 bg-white/5 text-white hover:bg-white/15"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{sc.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Bloc d'acceptation spécifique au profil/formule sélectionné */}
        <ProfileConditionsAcceptance
          profileChoice={active.profile as PublicProfileChoice}
          planChoice={active.plan as PlanChoice}
          acceptCgu={acceptCgu}
          acceptPrivacy={acceptPrivacy}
          onToggleCgu={setAcceptCgu}
          onTogglePrivacy={setAcceptPrivacy}
          compact={false}
        />

        {/* Barre de validation de soumission */}
        <section className="flex flex-col items-stretch justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div className="text-xs text-slate-600">
            <p className="font-bold text-[#071124]">
              Contrôle avant soumission :
            </p>
            <p>
              {canContinue
                ? "Les deux consentements obligatoires sont cochés. Le formulaire d'inscription est débloqué (approbation admin requise avant activation)."
                : "La soumission reste bloquée tant que les deux cases obligatoires ne sont pas cochées."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/inscription?profil=${active.profile}${
                active.profile === "merchant" ? `&forfait=${active.plan}` : ""
              }`}
              aria-disabled={!canContinue}
              onClick={(e) => {
                if (!canContinue) e.preventDefault();
              }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-6 text-xs font-extrabold transition ${
                canContinue
                  ? "bg-[#F5B700] text-[#071124] shadow-sm hover:bg-[#ffca28]"
                  : "cursor-not-allowed bg-slate-200 text-slate-500"
              }`}
            >
              <span>Continuer vers l&apos;inscription</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
