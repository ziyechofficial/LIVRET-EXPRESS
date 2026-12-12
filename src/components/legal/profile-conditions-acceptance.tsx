"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Check,
  FileText,
  Lock,
  ShieldCheck,
  X,
} from "lucide-react";
import type { PendingLegalReacceptance } from "@/lib/auth/session";
import { WORKSPACE_COMMON_TRANSLATIONS } from "@/lib/i18n/app-translations";
import { useAppLanguage } from "@/lib/i18n/translations";
import {
  CHECKBOX_CGU_LABEL,
  CHECKBOX_PRIVACY_LABEL,
  getConditionsForProfile,
  OFFICIAL_CGU_VERSION,
  OFFICIAL_PRIVACY_SECTIONS,
  OFFICIAL_PRIVACY_VERSION,
  type LegalTextSection,
} from "@/lib/kyc/official-cgu";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { PlanChoice, PublicProfileChoice } from "@/schemas/kyc";

interface LegalSectionsRendererProps {
  sections: LegalTextSection[];
}

export function LegalSectionsRenderer({ sections }: LegalSectionsRendererProps) {
  return (
    <div className="space-y-4 text-xs leading-relaxed text-slate-700 sm:text-sm">
      {sections.map((section) => (
        <section
          key={section.id}
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <h4 className="text-sm font-extrabold text-[#071124] sm:text-base">
            {section.heading}
          </h4>

          {section.paragraphs?.map((p) => (
            <p key={p} className="mt-2 text-slate-700">
              {p}
            </p>
          ))}

          {section.numberedItems && (
            <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 text-slate-700">
              {section.numberedItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ol>
          )}

          {section.bullets && (
            <ul className="mt-2.5 space-y-1.5 text-slate-700">
              {section.bullets.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#F5B700] text-[#071124]">
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}

          {section.highlight && (
            <div className="mt-3 rounded-xl border border-[#F5B700]/60 bg-[#FFF3CC]/70 px-3.5 py-2.5 text-xs font-bold text-[#071124]">
              {section.highlight}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

interface FullLegalReaderModalProps {
  mode: "cgu" | "privacy" | null;
  profileChoice: PublicProfileChoice;
  planChoice?: PlanChoice | "all_merchant_plans";
  cguVersion?: string;
  privacyVersion?: string;
  onClose: () => void;
}

export function FullLegalReaderModal({
  mode,
  profileChoice,
  planChoice = "standard",
  cguVersion = OFFICIAL_CGU_VERSION,
  privacyVersion = OFFICIAL_PRIVACY_VERSION,
  onClose,
}: FullLegalReaderModalProps) {
  const lang = useAppLanguage();
  const legalT = WORKSPACE_COMMON_TRANSLATIONS[lang].legal;
  if (!mode) return null;

  const scoped = getConditionsForProfile(profileChoice, planChoice);
  const title = mode === "cgu" ? scoped.scopeTitle : legalT.privacyTitle;
  const version = mode === "cgu" ? cguVersion : privacyVersion;
  const sections =
    mode === "cgu" ? scoped.sections : OFFICIAL_PRIVACY_SECTIONS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-reader-title"
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071124]/70 p-3 backdrop-blur-sm sm:p-5"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-[#F8FAFC] shadow-2xl">
        {/* Entête Bleu Marine + Jaune */}
        <div className="flex items-start justify-between gap-4 bg-[#071124] px-5 py-4 text-white sm:px-6">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#F5B700] px-2.5 py-0.5 text-[10px] font-extrabold text-[#071124]">
                {mode === "cgu" ? scoped.scopeBadge : legalT.privacyTitle}
              </span>
              <span className="rounded-full border border-white/25 px-2 py-0.5 text-[10px] font-semibold text-slate-200">
                v{version}
              </span>
            </div>
            <h3
              id="legal-reader-title"
              className="mt-1.5 text-base font-extrabold sm:text-lg"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={legalT.closeBtn}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Corps scrollable */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {lang !== "fr" && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
              <p className="font-bold">{legalT.nonFrenchNoticeTitle}</p>
              <p className="mt-1">{legalT.nonFrenchNoticeBody}</p>
            </div>
          )}
          <div dir="ltr">
            <LegalSectionsRenderer sections={sections} />
          </div>
        </div>

        {/* Pied */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3.5 sm:px-6">
          <p className="text-[11px] text-slate-500">
            LIVRET EXPRESS — Tchad • FCFA (XAF)
          </p>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] items-center justify-center rounded-full bg-[#071124] px-5 text-xs font-bold text-[#F5B700] hover:bg-[#0c1d3d]"
          >
            {legalT.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ProfileConditionsAcceptanceProps {
  profileChoice: PublicProfileChoice;
  planChoice?: PlanChoice | "all_merchant_plans";
  cguVersion?: string;
  privacyVersion?: string;
  acceptCgu: boolean;
  acceptPrivacy: boolean;
  onToggleCgu: (checked: boolean) => void;
  onTogglePrivacy: (checked: boolean) => void;
  compact?: boolean;
}

export function ProfileConditionsAcceptance({
  profileChoice,
  planChoice = "standard",
  cguVersion = OFFICIAL_CGU_VERSION,
  privacyVersion = OFFICIAL_PRIVACY_VERSION,
  acceptCgu,
  acceptPrivacy,
  onToggleCgu,
  onTogglePrivacy,
  compact = true,
}: ProfileConditionsAcceptanceProps) {
  const lang = useAppLanguage();
  const legalT = WORKSPACE_COMMON_TRANSLATIONS[lang].legal;
  const [readerMode, setReaderMode] = useState<"cgu" | "privacy" | null>(null);
  const [inlineExpanded, setInlineExpanded] = useState(false);

  const scoped = getConditionsForProfile(profileChoice, planChoice);

  return (
    <>
      <div
        dir={lang === "ar" ? "rtl" : "ltr"}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        {/* En-tête compact Bleu Marine & Jaune */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#071124] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5B700] text-[#071124]">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <p className="text-xs font-extrabold sm:text-sm">
                {scoped.scopeTitle}
              </p>
              <p className="text-[11px] text-slate-300">
                {scoped.scopeBadge} • v{cguVersion}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setReaderMode("cgu")}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B700] px-3 py-1.5 text-[11px] font-extrabold text-[#071124] shadow-sm transition hover:bg-[#ffca28]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{legalT.readFullBtn}</span>
          </button>
        </div>

        {lang !== "fr" && (
          <div className="border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-[11px] text-amber-950">
            <strong>{legalT.nonFrenchNoticeTitle} :</strong>{" "}
            {legalT.nonFrenchNoticeBody}
          </div>
        )}

        {/* Liste des rubriques : masquée en mode compact (uniquement sur clic) */}
        {!compact && (
          <div className="space-y-3 border-b border-slate-200 bg-[#F8FAFC] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#071124]">
                Clauses applicables à votre profil uniquement (
                {scoped.sections.length} rubriques)
              </p>
              <button
                type="button"
                onClick={() => setInlineExpanded((v) => !v)}
                className="text-xs font-bold text-[#071124] underline hover:text-[#1D63DC]"
              >
                {inlineExpanded
                  ? "Réduire l'aperçu détaillé"
                  : "Afficher toutes les clauses ici"}
              </button>
            </div>

            {inlineExpanded ? (
              <LegalSectionsRenderer sections={scoped.sections} />
            ) : (
              <ul className="space-y-1.5 text-xs text-slate-700">
                {scoped.sections.map((sec) => (
                  <li
                    key={sec.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                  >
                    <span className="font-semibold text-[#071124]">
                      {sec.heading}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReaderMode("cgu")}
                      className="shrink-0 text-[11px] font-bold text-[#071124] underline"
                    >
                      Lire
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-start gap-2 rounded-xl bg-[#071124] px-3.5 py-2.5 text-[11px] text-white">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F5B700]" />
              <span>
                La soumission de votre inscription ne constitue pas une
                activation automatique : votre compte reste soumis à vérification
                et approbation administrative.
              </span>
            </div>
          </div>
        )}

        {/* 2 cases obligatoires compactes */}
        <div className="space-y-2.5 bg-white p-3.5 sm:p-4">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-800 transition hover:border-[#F5B700]">
            <input
              type="checkbox"
              checked={acceptCgu}
              onChange={(e) => onToggleCgu(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#F5B700]"
            />
            <span className="flex-1 leading-snug">
              <span className="font-semibold text-[#071124]">
                {CHECKBOX_CGU_LABEL}
              </span>{" "}
              <span className="text-red-600">*</span>{" "}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setReaderMode("cgu");
                }}
                className="ml-1 font-bold text-[#071124] underline"
              >
                (Lire)
              </button>
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-800 transition hover:border-[#F5B700]">
            <input
              type="checkbox"
              checked={acceptPrivacy}
              onChange={(e) => onTogglePrivacy(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#F5B700]"
            />
            <span className="flex-1 leading-snug">
              <span className="font-semibold text-[#071124]">
                {CHECKBOX_PRIVACY_LABEL}
              </span>{" "}
              <span className="text-red-600">*</span>{" "}
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setReaderMode("privacy");
                }}
                className="ml-1 font-bold text-[#071124] underline"
              >
                (Lire)
              </button>
            </span>
          </label>

          <p className="flex items-center gap-1.5 px-1 text-[11px] text-slate-500">
            <Lock className="h-3 w-3 shrink-0 text-[#071124]" />
            <span>
              Validation manuelle requise avant l&apos;activation de votre compte.
            </span>
          </p>

          {(!acceptCgu || !acceptPrivacy) && (
            <p className="flex items-center gap-1.5 px-1 text-[11px] font-semibold text-amber-800">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                Les deux cases obligatoires doivent être cochées pour continuer.
              </span>
            </p>
          )}
        </div>
      </div>

      <FullLegalReaderModal
        mode={readerMode}
        profileChoice={profileChoice}
        planChoice={planChoice}
        cguVersion={cguVersion}
        privacyVersion={privacyVersion}
        onClose={() => setReaderMode(null)}
      />
    </>
  );
}

interface LegalReacceptanceModalProps {
  pending: PendingLegalReacceptance;
  profileChoice: PublicProfileChoice;
  planChoice?: PlanChoice;
}

export function LegalReacceptanceModal({
  pending,
  profileChoice,
  planChoice = "standard",
}: LegalReacceptanceModalProps) {
  const router = useRouter();
  const lang = useAppLanguage();
  const legalT = WORKSPACE_COMMON_TRANSLATIONS[lang].legal;
  const [acceptCgu, setAcceptCgu] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (!acceptCgu || !acceptPrivacy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.rpc("accept_current_legal_documents", {
        p_cgu_document_id: pending.cguId,
        p_privacy_document_id: pending.privacyId,
        p_profile_choice: profileChoice,
        p_intended_plan_code:
          profileChoice === "merchant" ? planChoice : null,
      });
      if (error) {
        throw new Error(error.message);
      }
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer votre acceptation."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071124]/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-[#F3F5F8] p-5 shadow-2xl sm:p-6">
        <div className="mb-4 rounded-2xl bg-[#071124] p-4 text-white">
          <p className="text-xs font-extrabold uppercase tracking-wide text-[#F5B700]">
            {legalT.reacceptanceTitle}
          </p>
          <p className="mt-1 text-xs text-slate-200">
            {legalT.reacceptanceBody(pending.cguVersion)}
          </p>
        </div>

        <ProfileConditionsAcceptance
          profileChoice={profileChoice}
          planChoice={planChoice}
          cguVersion={pending.cguVersion}
          privacyVersion={pending.privacyVersion}
          acceptCgu={acceptCgu}
          acceptPrivacy={acceptPrivacy}
          onToggleCgu={setAcceptCgu}
          onTogglePrivacy={setAcceptPrivacy}
        />

        {errorMsg && (
          <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {errorMsg}
          </p>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            disabled={!acceptCgu || !acceptPrivacy || busy}
            onClick={handleConfirm}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#F5B700] px-6 text-xs font-extrabold text-[#071124] shadow-sm hover:bg-[#ffca28] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check className="h-4 w-4 stroke-[3]" />
            <span>{busy ? legalT.savingBtn : legalT.confirmBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
