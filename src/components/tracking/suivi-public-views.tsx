"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  HelpCircle,
  MapPin,
  Package,
  PackageSearch,
  SearchX,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { LandingNavbar } from "@/components/home/landing-navbar";
import { TrackingSearchForm } from "@/components/tracking/tracking-search-form";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { formatNdjamenaDate } from "@/lib/formatters";
import {
  ORDER_STATUS_LABELS_BY_LANG,
  WORKSPACE_COMMON_TRANSLATIONS,
} from "@/lib/i18n/app-translations";
import { useAppLanguage } from "@/lib/i18n/translations";
import type { OrderStatus } from "@/types/database.types";

export interface PublicTrackingEvent {
  status: OrderStatus;
  created_at: string;
}

export interface PublicTrackingPayload {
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

export function SuiviIndexPublicView({
  supabaseConfigured,
}: {
  supabaseConfigured: boolean;
}) {
  const lang = useAppLanguage();
  const t = WORKSPACE_COMMON_TRANSLATIONS[lang].suivi;
  const isRtl = lang === "ar";

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-[#F5F7FB]">
      <LandingNavbar activeHref="/suivi" />

      <section className="border-b border-white/10 bg-[#071124] px-4 py-10 text-white sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#F5B700]/35 bg-white/10 px-3.5 py-1 text-xs font-semibold text-slate-100">
            <ShieldCheck className="h-3.5 w-3.5 text-[#F5B700]" />
            {t.badge}
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {t.titlePrefix}{" "}
            <span className="text-[#F5B700]">LIVRET EXPRESS</span>
          </h1>
          <p className="mx-auto mt-2.5 max-w-xl text-sm text-slate-300">
            {t.subtitle}
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {!supabaseConfigured && <SupabaseNotice />}

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#071124]/5 text-[#071124]">
            <PackageSearch className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-[#071124]">
            {t.cardTitle}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            {t.expectedFormat}{" "}
            <code
              dir="ltr"
              className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-[#071124]"
            >
              LE-XXXX-XXXX-XXXX
            </code>
          </p>

          <div className="mt-6">
            <TrackingSearchForm buttonVariant="gold" />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <HelpCircle className="h-3.5 w-3.5 text-[#071124]" />
              {t.lostCode}
            </span>
            <Link
              href="/aide"
              className="inline-flex items-center gap-1 font-semibold text-[#071124] hover:text-[#D99B00]"
            >
              {t.openHelp}
              <ArrowRight className={`h-3.5 w-3.5 ${isRtl ? "rotate-180" : ""}`} />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

export function SuiviCodePublicView({
  supabaseConfigured,
  normalizedCode,
  tracking,
  hasError,
}: {
  supabaseConfigured: boolean;
  normalizedCode: string;
  tracking: PublicTrackingPayload;
  hasError: boolean;
}) {
  const lang = useAppLanguage();
  const t = WORKSPACE_COMMON_TRANSLATIONS[lang].suivi;
  const statusLabels = ORDER_STATUS_LABELS_BY_LANG[lang];
  const isRtl = lang === "ar";

  if (!supabaseConfigured) {
    return (
      <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-[#F4F7F5]">
        <LandingNavbar activeHref="/suivi" />
        <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
          <SupabaseNotice />
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-700">
              <strong dir="ltr">{normalizedCode}</strong>
            </p>
            <div className="mt-4">
              <TrackingSearchForm initialCode={normalizedCode} />
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (hasError || !tracking.found || !tracking.status) {
    return (
      <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-[#F4F7F5]">
        <LandingNavbar activeHref="/suivi" />
        <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
          <section className="rounded-3xl border border-orange-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-orange-soft text-brand-orange">
                <SearchX className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {t.notFoundTitle}
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">
                  {t.notFoundBody(normalizedCode)} {t.retrySearch}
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
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-[#F4F7F5]">
      <LandingNavbar activeHref="/suivi" />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6">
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
                  {t.trackingCodeLabel} •{" "}
                  <span dir="ltr">{tracking.tracking_code}</span>
                </p>
                <h1 className="mt-1 text-2xl font-bold text-slate-900">
                  {statusLabels[tracking.status]}
                </h1>
              </div>
            </div>

            {tracking.updated_at && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-surface px-3 py-1 text-xs font-medium text-slate-600" dir="ltr">
                <Clock className="h-3.5 w-3.5" />
                {formatNdjamenaDate(tracking.updated_at)}
              </span>
            )}
          </div>

          {progressStep > 0 && (
            <div className="mt-6">
              <div className="grid grid-cols-4 gap-2">
                {t.steps.map((stepLabel, idx) => {
                  const stepNum = idx + 1;
                  return (
                    <div key={stepNum} className="space-y-1.5">
                      <div
                        className={`h-2 rounded-full ${
                          stepNum <= progressStep
                            ? isDelivered
                              ? "bg-brand-emerald"
                              : "bg-brand-orange"
                            : "bg-slate-200"
                        }`}
                      />
                      <p
                        className={`text-[11px] font-semibold ${
                          stepNum <= progressStep
                            ? "text-slate-800"
                            : "text-slate-400"
                        }`}
                      >
                        {stepLabel}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tracking.destination && (
            <div className="mt-5 flex items-center gap-2.5 rounded-2xl bg-brand-surface px-4 py-3 text-sm text-slate-700">
              <MapPin className="h-4 w-4 shrink-0 text-brand-forest" />
              <span>
                {t.destinationLabel}{" "}
                <strong>
                  {tracking.destination.city} — {tracking.destination.district}
                </strong>{" "}
                ({tracking.destination.region})
              </span>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-brand-forest" />
            <h2 className="text-base font-bold text-slate-900">
              {t.timelineTitle}
            </h2>
          </div>

          {events.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600" dir="ltr">
              {tracking.created_at
                ? formatNdjamenaDate(tracking.created_at)
                : "—"}
            </p>
          ) : (
            <ol className="mt-4 space-y-3 border-s-2 border-brand-emerald/30 ps-4">
              {events.map((evt, index) => (
                <li
                  key={`${evt.status}-${evt.created_at}-${index}`}
                  className="relative"
                >
                  <span className="absolute -start-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand-forest" />
                  <p className="text-sm font-semibold text-slate-900">
                    {statusLabels[evt.status] ?? evt.status}
                  </p>
                  <p className="text-xs text-slate-500" dir="ltr">
                    {formatNdjamenaDate(evt.created_at)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <TrackingSearchForm />
          <p className="mt-3 text-xs text-slate-500">
            <Link href="/" className="font-semibold text-brand-forest underline">
              LIVRET EXPRESS
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
