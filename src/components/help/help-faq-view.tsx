"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  HelpCircle,
  Mail,
  MessageCircle,
  PackageSearch,
  Phone,
  Search,
  ShieldCheck,
} from "lucide-react";
import { HELP_DICTIONARY, type HelpCategoryId } from "@/lib/help/faq-data";
import { useAppLanguage } from "@/lib/i18n/translations";
import type { OfficialSupportContacts } from "@/lib/support/contact-config";

interface HelpFaqViewProps {
  contacts: OfficialSupportContacts;
}

export function HelpFaqView({ contacts }: HelpFaqViewProps) {
  const lang = useAppLanguage();
  const t = HELP_DICTIONARY[lang];

  const [activeCategory, setActiveCategory] = useState<HelpCategoryId>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({
    "faq-ins-1": true,
  });

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return t.items.filter((item) => {
      const matchCat =
        activeCategory === "all" || item.category === activeCategory;
      if (!matchCat) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.audience.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, searchQuery, t.items]);

  const toggleItem = (id: string) => {
    setOpenItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const whatsappDigits = contacts.whatsapp?.replace(/\D/g, "") ?? "";

  return (
    <div className="space-y-10 pb-14">
      {/* Bannière Hero Bleu Marine / Jaune Or */}
      <section className="relative overflow-hidden bg-[#071124] px-4 py-12 text-white sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1200px] space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#F5B700]/35 bg-[#0E203F] px-3.5 py-1 text-xs font-semibold text-slate-100">
            <HelpCircle className="h-3.5 w-3.5 text-[#F5B700]" />
            <span>{t.heroEyebrow}</span>
          </div>

          <div className="max-w-3xl space-y-3">
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              {t.heroTitle}
            </h1>
            <p className="text-sm leading-relaxed text-slate-200 sm:text-base">
              {t.heroSubtitle}
            </p>
          </div>

          {/* Barre de recherche FAQ */}
          <div className="max-w-2xl">
            <div className="relative">
              <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="w-full rounded-2xl border border-white/20 bg-white py-3.5 pe-4 ps-11 text-sm text-slate-900 shadow-lg placeholder:text-slate-400 focus:border-[#F5B700] focus:outline-none focus:ring-2 focus:ring-[#F5B700]/30"
              />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1200px] space-y-10 px-4 sm:px-6 lg:px-8">
        {/* Séparation explicite du suivi public de colis */}
        <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#071124] text-[#F5B700]">
              <PackageSearch className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[#071124]">
                {t.trackingShortcutTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-700">
                {t.trackingShortcutBody}
              </p>
            </div>
          </div>

          <Link
            href="/suivi"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#F5B700] px-4 py-2.5 text-xs font-extrabold text-[#071124] shadow-sm transition hover:bg-[#e0a800]"
          >
            <span>{t.trackingShortcutCta}</span>
          </Link>
        </section>

        {/* Guides pratiques étape par étape */}
        <section className="space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#071124] text-[#F5B700]">
              <BookOpen className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-xl font-extrabold text-[#071124]">
                {t.guidesTitle}
              </h2>
              <p className="text-xs text-slate-600">{t.guidesSubtitle}</p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {t.guides.map((guide) => (
              <article
                key={guide.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <span className="inline-block rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-[#071124]">
                    {guide.audience}
                  </span>
                  <h3 className="mt-2 text-base font-extrabold text-slate-900">
                    {guide.title}
                  </h3>
                  <ol className="mt-3 space-y-2 text-xs text-slate-700">
                    {guide.steps.map((step, idx) => (
                      <li key={step} className="flex items-start gap-2">
                        <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#F5B700] text-[10px] font-extrabold text-[#071124]">
                          {idx + 1}
                        </span>
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {guide.actionHref && guide.actionLabel && (
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <Link
                      href={guide.actionHref}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#071124] hover:text-[#D99B00] hover:underline"
                    >
                      <span>{guide.actionLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        {/* Questions fréquentes par thème */}
        <section className="space-y-4">
          <div>
            <h2 className="text-xl font-extrabold text-[#071124]">
              {t.faqTitle}
            </h2>
            <p className="text-xs text-slate-600">{t.faqSubtitle}</p>
          </div>

          {/* Filtres par thème */}
          <div className="flex flex-wrap gap-2">
            {t.categories.map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    isActive
                      ? "bg-[#071124] text-[#F5B700] shadow-sm"
                      : "border border-slate-200 bg-white text-slate-700 hover:border-[#071124] hover:text-[#071124]"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Liste des questions */}
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              <p>{t.noResultText}</p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory("all");
                  setSearchQuery("");
                }}
                className="mt-3 rounded-xl bg-[#071124] px-4 py-2 text-xs font-bold text-[#F5B700]"
              >
                {t.resetSearch}
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredItems.map((item) => {
                const isOpen = Boolean(openItems[item.id]);
                return (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => toggleItem(item.id)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-3 px-5 py-4 text-start transition hover:bg-slate-50"
                    >
                      <div className="space-y-1">
                        <span className="inline-block rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-bold text-[#071124]">
                          {item.audience}
                        </span>
                        <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
                          {item.question}
                        </h3>
                      </div>
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                    </button>

                    {isOpen && (
                      <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-sm leading-relaxed text-slate-700">
                        {item.answer}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Support officiel (uniquement si configuré, sinon message honnête) */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#071124] text-white">
              <ShieldCheck className="h-5 w-5 text-[#F5B700]" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {t.supportTitle}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {t.supportSubtitle}
              </p>
            </div>
          </div>

          {contacts.hasAnyContact ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {contacts.phone && (
                <a
                  href={`tel:${contacts.phone}`}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs transition hover:border-[#F5B700]"
                >
                  <Phone className="h-4 w-4 shrink-0 text-[#071124]" />
                  <div>
                    <p className="text-slate-500">{t.supportConfiguredPhone}</p>
                    <p className="font-bold text-slate-900">{contacts.phone}</p>
                  </div>
                </a>
              )}

              {contacts.whatsapp && whatsappDigits && (
                <a
                  href={`https://wa.me/${whatsappDigits}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs transition hover:border-emerald-500"
                >
                  <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-slate-500">
                      {t.supportConfiguredWhatsapp}
                    </p>
                    <p className="font-bold text-slate-900">
                      {contacts.whatsapp}
                    </p>
                  </div>
                </a>
              )}

              {contacts.email && (
                <a
                  href={`mailto:${contacts.email}`}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs transition hover:border-[#F5B700]"
                >
                  <Mail className="h-4 w-4 shrink-0 text-[#D99B00]" />
                  <div>
                    <p className="text-slate-500">{t.supportConfiguredEmail}</p>
                    <p className="font-bold text-slate-900">{contacts.email}</p>
                  </div>
                </a>
              )}

              {contacts.facebookUrl && (
                <a
                  href={contacts.facebookUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs transition hover:border-[#071124]"
                >
                  <ExternalLink className="h-4 w-4 shrink-0 text-[#071124]" />
                  <div className="min-w-0">
                    <p className="text-slate-500">
                      {t.supportConfiguredFacebook}
                    </p>
                    <p className="truncate font-bold text-slate-900">
                      Facebook LIVRET EXPRESS
                    </p>
                  </div>
                </a>
              )}

              {contacts.hours && (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
                  <Clock className="h-4 w-4 shrink-0 text-[#0B4A2E]" />
                  <div>
                    <p className="text-slate-500">{t.supportConfiguredHours}</p>
                    <p className="font-bold text-slate-900">{contacts.hours}</p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
              <p className="font-bold">{t.supportUnconfiguredTitle}</p>
              <p className="mt-1 leading-relaxed">
                {t.supportUnconfiguredBody}
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
