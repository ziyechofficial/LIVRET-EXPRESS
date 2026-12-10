"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crown,
  Eye,
  Flag,
  Headphones,
  HelpCircle,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Play,
  Rocket,
  ShieldCheck,
  ShoppingCart,
  Store,
  Target,
  Truck,
  UserPlus,
  Users,
} from "lucide-react";
import { LandingNavbar } from "@/components/home/landing-navbar";
import { TrackingSearchForm } from "@/components/tracking/tracking-search-form";
import { HOME_TRANSLATIONS, useAppLanguage } from "@/lib/i18n/translations";
import { getOfficialSupportContacts } from "@/lib/support/contact-config";

export interface PublicPlanDisplay {
  code: string;
  name: string;
  monthlyPriceXaf: number;
  maxStores: number | null;
  allowsIntegrations: boolean;
  allowsInventory: boolean;
  allowsMultiWarehouse: boolean;
  allowsPackaging: boolean;
  notificationsLevel: string;
}

interface HomeLandingViewProps {
  plans: PublicPlanDisplay[];
}

function formatPlanPrice(value: number): string {
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function getPlanBullets(
  plan: PublicPlanDisplay,
  lang: ReturnType<typeof useAppLanguage>
): string[] {
  const t = HOME_TRANSLATIONS[lang].pricing;
  const allNotifs = plan.notificationsLevel === "all_movements";

  if (plan.code === "standard") {
    return [
      plan.maxStores === 1
        ? t.standardFeatures.oneStore
        : t.standardFeatures.upToStores(plan.maxStores ?? 1),
      t.standardFeatures.manualOrders,
      t.standardFeatures.confirmation,
      allNotifs ? t.standardFeatures.allNotif : t.standardFeatures.finalNotif,
    ];
  }

  if (plan.code === "pro") {
    return [
      plan.maxStores === null
        ? t.proFeatures.unlimitedStores
        : t.proFeatures.upToStores(plan.maxStores),
      plan.allowsIntegrations
        ? t.proFeatures.integrations
        : t.proFeatures.manualOrders,
      t.proFeatures.detailedTracking,
      plan.allowsInventory
        ? t.proFeatures.stockMgmt
        : t.proFeatures.shipTracking,
      allNotifs ? t.proFeatures.allNotif : t.proFeatures.finalNotif,
    ];
  }

  return [
    plan.maxStores === null
      ? t.proMaxFeatures.unlimitedStores
      : t.proMaxFeatures.upToStores(plan.maxStores),
    plan.allowsInventory
      ? t.proMaxFeatures.advancedStock
      : t.proFeatures.stockMgmt,
    plan.allowsMultiWarehouse
      ? t.proMaxFeatures.warehouses
      : t.proMaxFeatures.warehouseTracking,
    plan.allowsPackaging
      ? t.proMaxFeatures.packaging
      : t.proMaxFeatures.standardPrep,
    t.proMaxFeatures.advancedReports,
    t.proMaxFeatures.teamAccess,
  ];
}

export function HomeLandingView({ plans }: HomeLandingViewProps) {
  const lang = useAppLanguage();
  const t = HOME_TRANSLATIONS[lang];
  const isRtl = lang === "ar";
  const contacts = getOfficialSupportContacts();
  const whatsappDigits = (contacts.whatsapp ?? "").replace(/[^\d]/g, "");

  const [testimonialsOpen, setTestimonialsOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(false);

  const featureIcons = [
    Rocket,
    ShieldCheck,
    Layers,
    Store,
    BarChart3,
    MapPin,
  ];

  const stepIcons = [UserPlus, Store, Package, Truck];

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen bg-[#F5F7FB] text-[#0B1B36]"
    >
      <LandingNavbar activeHref="/" />

      {/* 1. HERO BLEU MARINE + JAUNE OR + PHOTO COURIER & CAMION */}
      <section className="relative overflow-hidden bg-[#071124] text-white">
        {/* Image plein cadre sur desktop : dégradé gauche uniquement pour laisser le livreur et le camion parfaitement visibles */}
        <div className="pointer-events-none absolute inset-0 hidden lg:block">
          <Image
            src="/images/hero-livret-express.jpg"
            alt="Livreur LIVRET EXPRESS tenant un colis devant le camion de transport à N'Djamena"
            fill
            priority
            sizes="100vw"
            className="object-cover object-[76%_center]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#071124] via-[#071124]/88 via-[44%] to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#071124]/85 to-transparent" />
        </div>

        <div className="relative mx-auto max-w-[1320px] px-4 pb-16 pt-7 sm:px-6 sm:pb-24 sm:pt-12 lg:px-8 lg:py-20">
          <div className="grid items-center gap-7 lg:grid-cols-12">
            {/* Colonne texte gauche */}
            <div className="space-y-5 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#F5B700]/35 bg-[#0E203F]/90 px-3.5 py-1.5 text-xs font-semibold text-slate-100 shadow-sm">
                <span>{t.hero.badge}</span>
                <span
                  aria-label="Tchad"
                  className="inline-flex h-3.5 w-5 overflow-hidden rounded-[2px] border border-white/25"
                >
                  <span className="h-full w-1/3 bg-[#002664]" />
                  <span className="h-full w-1/3 bg-[#FECB00]" />
                  <span className="h-full w-1/3 bg-[#C60C30]" />
                </span>
              </div>

              <h1 className="text-[2.35rem] font-black leading-[1.03] tracking-tight sm:text-[3.35rem] lg:text-[3.75rem]">
                <span className="text-white">LIVRET </span>
                <span className="text-[#F5B700]">EXPRESS</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-200 sm:text-lg">
                {t.hero.subtitle}
              </p>

              <ul className="space-y-2 pt-0.5 text-sm font-medium text-slate-100 sm:text-[15px]">
                {t.hero.highlights.map((bullet) => (
                  <li key={bullet} className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#F5B700]" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
                <Link
                  href="/inscription"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#F5B700] px-7 py-3 text-sm font-extrabold text-[#071124] shadow-[0_10px_28px_rgba(245,183,0,0.30)] transition hover:bg-[#e0a800] sm:text-base"
                >
                  <span>{t.hero.createAccount}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <Link
                  href="/#comment-ca-marche"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-white/35 bg-[#0B1B36]/80 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/15 sm:text-base"
                >
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/60">
                    <Play className="h-2.5 w-2.5 fill-current" />
                  </span>
                  <span>{t.hero.discoverPlatform}</span>
                </Link>
              </div>
            </div>

            {/* Visuel clair sur mobile / tablette (< lg) : montre nettement le livreur et le camion sans chevauchement */}
            <div className="lg:col-span-6 lg:hidden">
              <div className="relative h-56 w-full overflow-hidden rounded-2xl border border-white/15 shadow-2xl sm:h-72">
                <Image
                  src="/images/hero-livret-express.jpg"
                  alt="Livreur LIVRET EXPRESS tenant un colis devant le camion de transport"
                  fill
                  priority
                  sizes="100vw"
                  className="object-cover object-[74%_center]"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. BARRE FLOTTANTE DES 6 AVANTAGES */}
      <section aria-label="Avantages principaux" className="relative z-20 -mt-9 px-4 sm:-mt-11 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1260px] rounded-2xl border border-slate-200/90 bg-white px-5 py-6 shadow-[0_16px_44px_rgba(7,17,36,0.10)] sm:px-8 sm:py-7">
          <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {t.features.map((item, idx) => {
              const Icon = featureIcons[idx] ?? ShieldCheck;
              return (
                <div key={item.title} className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#071124]/5 text-[#071124]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-bold text-[#071124]">
                      {item.title}
                    </h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. FORMULES ET TARIFS */}
      <section id="tarifs" className="mx-auto max-w-[1260px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-xl">
            <h2 className="text-2xl font-black tracking-tight text-[#071124] sm:text-[2rem]">
              {t.pricing.titlePrefix}
              <span className="text-[#D99B00]">{t.pricing.titleHighlight}</span>
              {t.pricing.titleSuffix}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <p className="max-w-sm text-sm leading-relaxed text-slate-600">
              {t.pricing.subtitle}
            </p>
            <svg
              aria-hidden="true"
              viewBox="0 0 64 42"
              className="hidden h-9 w-14 shrink-0 text-[#F5B700] md:block"
              fill="none"
            >
              <path
                d="M4 34C22 36 44 26 56 8M56 8L46 10M56 8L55 18"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        <div className="mt-7 space-y-4">
          {plans.map((plan) => {
            const isProMax = plan.code === "pro_max";
            const isPro = plan.code === "pro";
            const bullets = getPlanBullets(plan, lang);

            const cardStyle = isProMax
              ? "border-[#F5B700]/70 bg-gradient-to-r from-[#FFFDF2] via-[#FFF9DC] to-[#FFFDF4] shadow-sm"
              : isPro
                ? "border-blue-200 bg-gradient-to-r from-[#F4F9FF] via-[#EBF4FF] to-[#F6FAFF] shadow-sm"
                : "border-slate-200 bg-white shadow-sm";

            const iconWrap = isProMax
              ? "bg-[#071124] text-[#F5B700]"
              : isPro
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-[#071124]";

            const checkColor = isProMax
              ? "text-[#D99B00]"
              : isPro
                ? "text-blue-600"
                : "text-emerald-600";

            const ctaStyle = isProMax
              ? "bg-[#F5B700] text-[#071124] hover:bg-[#e0a800]"
              : isPro
                ? "bg-blue-600 text-white hover:bg-blue-700"
                : "bg-[#071124] text-white hover:bg-[#102347]";

            return (
              <div
                key={plan.code}
                className={`relative rounded-2xl border p-5 transition sm:px-7 sm:py-6 ${cardStyle}`}
              >
                {isProMax && (
                  <span className="absolute right-5 top-4 inline-flex items-center rounded-full bg-[#F5B700] px-3 py-0.5 text-[11px] font-extrabold text-[#071124] shadow-sm">
                    {t.pricing.mostComplete}
                  </span>
                )}

                <div className="grid items-center gap-5 md:grid-cols-12">
                  {/* Nom & Prix */}
                  <div className="md:col-span-4">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconWrap}`}
                      >
                        {plan.code === "standard" ? (
                          <ShoppingCart className="h-5 w-5" />
                        ) : (
                          <Crown className="h-5 w-5" />
                        )}
                      </span>
                      <h3 className="text-xl font-black text-[#071124]">
                        {plan.name}
                      </h3>
                    </div>

                    <div className="mt-3 flex flex-wrap items-baseline gap-1.5">
                      <span className="rounded-md bg-[#F5B700]/25 px-2.5 py-0.5 text-2xl font-black text-[#071124] sm:text-[1.75rem]">
                        {formatPlanPrice(plan.monthlyPriceXaf)} FCFA
                      </span>
                      <span className="text-sm font-medium text-slate-600">
                        {t.pricing.perMonth}
                      </span>
                    </div>
                  </div>

                  {/* Liste des points inclus */}
                  <ul className="grid gap-x-6 gap-y-2 text-sm text-[#0B1B36] sm:grid-cols-2 md:col-span-6">
                    {bullets.map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <CheckCircle2
                          className={`mt-0.5 h-4 w-4 shrink-0 ${checkColor}`}
                        />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>

                  {/* Action */}
                  <div className="flex md:col-span-2 md:justify-end">
                    <Link
                      href={`/inscription?plan=${plan.code}`}
                      className={`inline-flex min-h-[42px] w-full items-center justify-center rounded-full px-5 py-2 text-xs font-extrabold transition md:w-auto ${ctaStyle}`}
                    >
                      {t.pricing.choosePlan}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. COMMENT ÇA MARCHE ? (Bandeau Bleu Marine) */}
      <section id="comment-ca-marche" className="mx-auto max-w-[1260px] px-4 pb-10 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl bg-[#071124] px-6 py-8 text-white shadow-lg sm:px-10 sm:py-10">
          <h2 className="text-center text-2xl font-black tracking-tight sm:text-left sm:text-[1.85rem]">
            {t.howItWorks.titlePrefix}
            <span className="text-[#F5B700]">{t.howItWorks.titleHighlight}</span>
          </h2>

          <div className="mt-7 grid gap-4 md:grid-cols-4 md:gap-3">
            {t.howItWorks.steps.map((step, index) => {
              const Icon = stepIcons[index] ?? Truck;
              const isLast = index === t.howItWorks.steps.length - 1;
              return (
                <div
                  key={step.title}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 md:border-none md:bg-transparent md:p-0">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/10 text-white">
                      <Icon className="h-5 w-5" />
                      <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#F5B700] text-[11px] font-black text-[#071124]">
                        {index + 1}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-snug text-white">
                        {step.title}
                      </p>
                      <p className="text-xs leading-snug text-slate-300">
                        {step.subtitle}
                      </p>
                    </div>
                  </div>

                  {!isLast && (
                    <ChevronRight
                      aria-hidden="true"
                      className="hidden h-5 w-5 shrink-0 text-slate-500 md:block"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. À PROPOS DE LIVRET EXPRESS */}
      <section id="a-propos" className="mx-auto max-w-[1260px] px-4 pb-10 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          <div className="grid items-center gap-6 lg:grid-cols-12">
            {/* Image camion & monument Place de la Nation */}
            <div className="lg:col-span-5">
              <div className="relative h-56 w-full overflow-hidden rounded-2xl bg-[#071124] sm:h-64">
                <Image
                  src="/images/hero-livret-express.jpg"
                  alt="Camion jaune LIVRET EXPRESS et Place de la Nation à N'Djamena"
                  fill
                  sizes="(max-width: 1024px) 100vw, 420px"
                  className="object-cover object-[88%_center]"
                />
              </div>
            </div>

            {/* Texte À propos + Mission / Vision / Objectifs */}
            <div className="space-y-5 lg:col-span-7">
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#071124]">
                  {t.about.titlePrefix}
                  <span className="text-[#D99B00]">{t.about.titleHighlight}</span>
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                  {t.about.description}
                </p>
              </div>

              <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D99B00]">
                    <Target className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-xs font-extrabold text-[#071124] sm:text-sm">
                      {t.about.missionTitle}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {t.about.missionDesc}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D99B00]">
                    <Eye className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-xs font-extrabold text-[#071124] sm:text-sm">
                      {t.about.visionTitle}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {t.about.visionDesc}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[#D99B00]">
                    <Flag className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-xs font-extrabold text-[#071124] sm:text-sm">
                      {t.about.objectivesTitle}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {t.about.objectivesDesc}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. ZONES DE COUVERTURE + TÉMOIGNAGES & FAQ */}
      <section className="mx-auto max-w-[1260px] space-y-6 px-4 pb-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-5 shadow-sm lg:flex-row lg:items-center lg:px-7">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#071124]/5 text-[#071124]">
              <MapPin className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-black text-[#071124]">
                {t.coverage.title}
              </h2>
              <p className="text-xs text-slate-600 sm:text-sm">
                {t.coverage.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {t.coverage.cities.map((city) => (
              <span
                key={city.name}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold sm:text-sm ${
                  city.primary
                    ? "border-[#F5B700] bg-[#FEF3C7] text-[#071124]"
                    : "border-slate-200 bg-slate-50 text-[#0B1B36]"
                }`}
              >
                <MapPin className="h-3.5 w-3.5 text-[#D99B00]" />
                {city.name}
              </span>
            ))}
          </div>
        </div>

        {/* Accordéons Témoignages clients & Questions fréquentes (FAQ) */}
        <div className="grid gap-4 md:grid-cols-2">
          {/* Témoignages clients */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setTestimonialsOpen((prev) => !prev)}
              aria-expanded={testimonialsOpen}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#071124]/5 text-[#071124]">
                  <Users className="h-4 w-4" />
                </span>
                <span className="text-sm font-extrabold text-[#071124] sm:text-base">
                  {t.testimonialsFaq.testimonialsTitle}
                </span>
              </span>
              <ChevronDown
                className={`h-5 w-5 text-slate-500 transition-transform ${
                  testimonialsOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {testimonialsOpen && (
              <div className="space-y-3 border-t border-slate-100 px-5 pb-5 pt-3 text-xs text-slate-600 sm:text-sm">
                <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs font-medium text-amber-950">
                  {t.testimonialsFaq.testimonialsEmptyNote}
                </p>
                <div className="space-y-2">
                  {t.testimonialsFaq.testimonialsItems.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                    >
                      <p className="font-bold text-[#071124]">{item.label}</p>
                      <p className="mt-1 text-xs text-slate-600">
                        {item.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Questions fréquentes (FAQ) */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button
              type="button"
              onClick={() => setFaqOpen((prev) => !prev)}
              aria-expanded={faqOpen}
              className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#071124] text-[#F5B700]">
                  <HelpCircle className="h-4 w-4" />
                </span>
                <span className="text-sm font-extrabold text-[#071124] sm:text-base">
                  {t.testimonialsFaq.faqTitle}
                </span>
              </span>
              <ChevronDown
                className={`h-5 w-5 text-slate-500 transition-transform ${
                  faqOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {faqOpen && (
              <div className="space-y-3 border-t border-slate-100 px-5 pb-5 pt-3 text-xs text-slate-600 sm:text-sm">
                {t.testimonialsFaq.faqItems.map((item) => (
                  <div
                    key={item.q}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                  >
                    <p className="font-bold text-[#071124]">{item.q}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {item.a}
                    </p>
                  </div>
                ))}
                <Link
                  href="/aide"
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#071124] underline decoration-[#F5B700] decoration-2 underline-offset-4 hover:text-[#D99B00]"
                >
                  {t.testimonialsFaq.faqMoreLabel}
                </Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 7. BANDEAU BESOIN D'AIDE ? CONTACTEZ-NOUS */}
      <section className="mx-auto max-w-[1260px] px-4 pb-10 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-5 rounded-3xl bg-[#071124] px-6 py-6 text-white shadow-lg md:flex-row md:items-center md:px-9">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#F5B700]">
              <Headphones className="h-6 w-6" />
            </span>
            <div>
              <h2 className="text-lg font-black text-white sm:text-xl">
                {t.needHelp.title}
              </h2>
              <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">
                {t.needHelp.subtitle}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap gap-2.5 md:w-auto md:justify-end">
            {whatsappDigits && (
              <a
                href={`https://wa.me/${whatsappDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500 sm:text-sm"
              >
                <MessageCircle className="h-4 w-4" />
                <span>{t.needHelp.whatsappCta}</span>
              </a>
            )}

            {contacts.email && (
              <a
                href={`mailto:${contacts.email}`}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#071124] shadow-sm transition hover:bg-slate-100 sm:text-sm"
              >
                <Mail className="h-4 w-4 text-[#071124]" />
                <span>{t.needHelp.emailCta}</span>
              </a>
            )}

            <Link
              href="/aide"
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#F5B700] px-4 py-2 text-xs font-extrabold text-[#071124] shadow-sm transition hover:bg-[#e0a800] sm:text-sm"
            >
              <HelpCircle className="h-4 w-4" />
              <span>{t.needHelp.helpPageCta}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 8. SUIVI DE COLIS SANS COMPTE */}
      <section id="suivi-colis" className="mx-auto max-w-[1260px] px-4 pb-12 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl space-y-2">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-xl font-black text-[#071124]">
                  {t.trackingSection.title}
                </h2>
                <Link
                  href="/suivi"
                  className="text-xs font-bold text-[#071124] underline decoration-[#F5B700] decoration-2 underline-offset-4 hover:text-[#D99B00]"
                >
                  {t.trackingSection.openFullPage}
                </Link>
              </div>
              <p className="text-sm text-slate-600">
                {t.trackingSection.descriptionBeforeCode}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#071124]">
                  LE-XXXX-XXXX-XXXX
                </code>
                {t.trackingSection.descriptionAfterCode}
              </p>
            </div>

            <div className="w-full lg:max-w-lg">
              <TrackingSearchForm buttonVariant="gold" />
            </div>
          </div>
        </div>
      </section>

      {/* 9. PIED DE PAGE BLEU MARINE */}
      <footer className="border-t border-slate-200 bg-[#071124] text-slate-300">
        <div className="mx-auto flex max-w-[1260px] flex-col gap-5 px-4 py-8 text-xs sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <Image
              src="/images/logo-livret-express.png"
              alt="LIVRET EXPRESS"
              width={132}
              height={42}
              className="h-8 w-auto object-contain"
            />
            <span className="text-slate-400">{t.footer.tagline}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-medium">
            <Link href="/aide" className="hover:text-[#F5B700]">
              {t.footer.helpLink}
            </Link>
            <Link href="/suivi" className="hover:text-[#F5B700]">
              {t.footer.trackingLink}
            </Link>
            <Link href="/inscription" className="hover:text-[#F5B700]">
              {t.footer.termsLink}
            </Link>
            <Link href="/connexion" className="hover:text-[#F5B700]">
              {t.footer.signInLink}
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            {contacts.phone && (
              <a
                href={`tel:${contacts.phone.replace(/\s+/g, "")}`}
                className="font-semibold text-[#F5B700] hover:underline"
              >
                {contacts.phone}
              </a>
            )}
            {contacts.email && (
              <a
                href={`mailto:${contacts.email}`}
                className="font-semibold text-slate-200 hover:text-[#F5B700]"
              >
                {contacts.email}
              </a>
            )}
            {contacts.facebookUrl && (
              <a
                href={contacts.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 items-center justify-center rounded-full border border-white/20 px-2.5 font-semibold text-white transition hover:border-[#F5B700] hover:text-[#F5B700]"
              >
                Facebook
              </a>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
