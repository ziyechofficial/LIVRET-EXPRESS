"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BarChart3,
  Boxes,
  Calculator,
  CreditCard,
  FileText,
  Headphones,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Plug,
  PlusCircle,
  Route,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Users,
  Wallet,
  Warehouse,
  X,
} from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { LegalReacceptanceModal } from "@/components/legal/profile-conditions-acceptance";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import {
  getProfileRoleDisplayLabel,
  isMerchantRole,
  isMergedCourierCloser,
} from "@/lib/auth/roles";
import type { WorkspaceContext } from "@/lib/auth/session";
import { HOME_TRANSLATIONS, useAppLanguage } from "@/lib/i18n/translations";
import { OFFICIAL_COMPANY_CONTACTS } from "@/lib/support/contact-config";
import {
  buildRoleNavigation,
  type NavIconKey,
} from "@/lib/navigation/role-nav";

interface AppShellProps {
  context: WorkspaceContext;
  activePath: string;
  children: React.ReactNode;
}

const ICONS: Record<NavIconKey, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  kyc: ShieldCheck,
  payments: CreditCard,
  orders: ShoppingBag,
  create_order: PlusCircle,
  warehouse: Warehouse,
  dispatch: Truck,
  zones: MapPin,
  cash: Wallet,
  accounting: Calculator,
  team: Users,
  legal: FileText,
  stock: Boxes,
  stores: Store,
  integrations: Plug,
  reports: BarChart3,
  calls: Headphones,
  confirmations: Package,
  route: Route,
  wallet: Wallet,
  subscription: CreditCard,
};

/**
 * Coquille applicative responsive inspirée des maquettes LIVRET EXPRESS :
 * - Barre latérale vert forêt fixe sur ordinateur
 * - Barre supérieure compacte + tiroir + barre tactile inférieure sur téléphone
 * - Affiche exclusivement les liens permis au rôle, aux permissions admin et au forfait.
 */
export function AppShell({ context, activePath, children }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const lang = useAppLanguage();
  const shellT = HOME_TRANSLATIONS[lang].shell;
  const isRtl = lang === "ar";
  const { spaceTitle, items, mobileItems } = buildRoleNavigation(context, lang);
  const showRefNote = lang !== "fr" && activePath !== "/livreur";

  const isActiveLink = (href: string) => {
    if (href.includes("#")) return false;
    return activePath === href;
  };

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className="min-h-screen bg-[#F3F5F8] lg:flex">
      {/* Barre latérale fixe PC (Bleu nuit & Or LIVRET EXPRESS) */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between bg-[#071124] text-white lg:flex">
        <div>
          <div className="border-b border-white/10 px-5 py-5">
            <Link
              href="/"
              aria-label="LIVRET EXPRESS — Accueil"
              className="inline-flex items-center py-0.5 transition hover:opacity-90"
            >
              <Image
                src="/images/logo-livret-express.png"
                alt="LIVRET EXPRESS"
                width={156}
                height={50}
                priority
                className="h-9 w-auto object-contain"
              />
            </Link>
            <p className="mt-3 inline-flex w-full items-center justify-center rounded-full bg-[#F5B700] px-3 py-1.5 text-center text-xs font-extrabold text-[#071124] shadow-sm">
              {spaceTitle}
            </p>
          </div>

          <nav aria-label="Menu principal" className="space-y-1 p-3">
            {items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActiveLink(item.href);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm transition ${
                    active
                      ? "bg-[#F5B700] font-bold text-[#071124] shadow-sm"
                      : "font-medium text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badgeText ? (
                    <span className="rounded-full bg-[#16A34A] px-2 py-0.5 text-[9.5px] font-bold text-white">
                      {item.badgeText}
                    </span>
                  ) : !item.readyAtCurrentStage ? (
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {shellT.soonBadge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 p-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs text-slate-200">
            <p className="font-semibold text-[#F5B700]">LIVRET EXPRESS</p>
            <p className="mt-1 text-[11px] text-slate-300">
              {shellT.footerTagline}
            </p>
            <div className="mt-2 space-y-1 text-[10.5px] text-slate-300">
              <p>
                <a
                  href={`tel:${OFFICIAL_COMPANY_CONTACTS.phone}`}
                  className="hover:text-white"
                >
                  Tél / WhatsApp : {OFFICIAL_COMPANY_CONTACTS.phone}
                </a>
              </p>
              <p className="truncate">
                <a
                  href={`mailto:${OFFICIAL_COMPANY_CONTACTS.email}`}
                  className="hover:text-white"
                >
                  {OFFICIAL_COMPANY_CONTACTS.email}
                </a>
              </p>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <Link
                href="/aide"
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white hover:text-[#F5B700]"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#F5B700]" />
                <span>{shellT.helpLink}</span>
              </Link>
              <a
                href={OFFICIAL_COMPANY_CONTACTS.facebookUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-semibold text-[#F5B700] hover:underline"
              >
                Facebook
              </a>
            </div>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/15"
            >
              <LogOut className="h-4 w-4" />
              {shellT.signOut}
            </button>
          </form>
        </div>
      </aside>

      {/* Contenu principal + barre haute */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={shellT.openMenu}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-[#071124] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#1D63DC]">
                  {spaceTitle}
                </p>
                <p className="text-sm font-extrabold text-[#0B1B36]">
                  {context.profile.full_name}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <LanguageSwitcher variant="light" compact />
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#1D63DC]">
                {getProfileRoleDisplayLabel(context.profile, lang)}
              </span>
              {context.plan && (
                <span className="hidden rounded-full bg-[#FFF3CC] px-3 py-1 text-xs font-bold text-[#071124] sm:inline-flex">
                  {context.plan.name}
                </span>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          {showRefNote && (
            <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
              {shellT.partialTranslationNotice}
            </div>
          )}
          {children}
        </main>
        {context.pendingLegalReacceptance && (
          <LegalReacceptanceModal
            pending={context.pendingLegalReacceptance}
            profileChoice={
              isMerchantRole(context.profile.role)
                ? "merchant"
                : isMergedCourierCloser(context.profile)
                  ? "courier_closer"
                  : context.profile.role === "closer"
                    ? "closer"
                    : "courier"
            }
            planChoice={
              context.plan?.code ??
              (context.profile.role === "merchant_pro_max"
                ? "pro_max"
                : context.profile.role === "merchant_pro"
                  ? "pro"
                  : "standard")
            }
          />
        )}
      </div>

      {/* Tiroir mobile */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col justify-between bg-[#071124] p-4 text-white">
            <div>
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <Link
                  href="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center py-0.5"
                >
                  <Image
                    src="/images/logo-livret-express.png"
                    alt="LIVRET EXPRESS"
                    width={136}
                    height={44}
                    className="h-8 w-auto object-contain"
                  />
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={shellT.closeMenu}
                  className="rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <p className="mt-3 rounded-full bg-[#F5B700] px-3 py-1 text-center text-xs font-extrabold text-[#071124]">
                {spaceTitle}
              </p>

              <nav className="mt-4 space-y-1">
                {items.map((item) => {
                  const Icon = ICONS[item.icon];
                  const active = isActiveLink(item.href);
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm transition ${
                        active
                          ? "bg-[#F5B700] font-bold text-[#071124]"
                          : "font-medium text-slate-200 hover:bg-white/10"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-2 pt-4">
              <Link
                href="/aide"
                onClick={() => setMobileMenuOpen(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-[#F5B700]"
              >
                <HelpCircle className="h-4 w-4" />
                {shellT.helpLink}
              </Link>
              <form action={signOutAction}>
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  <LogOut className="h-4 w-4" />
                  {shellT.signOut}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Barre de navigation inférieure fixe sur téléphone */}
      {mobileItems.length > 0 && (
        <nav
          aria-label="Navigation rapide mobile"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white px-2 py-1.5 shadow-lg lg:hidden"
        >
          <div
            className={`grid gap-1 ${
              mobileItems.length === 5 ? "grid-cols-5" : "grid-cols-4"
            }`}
          >
            {mobileItems.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActiveLink(item.href);
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`flex flex-col items-center justify-center rounded-xl py-1.5 text-[11px] font-bold ${
                    active
                      ? "bg-[#FFF3CC] text-[#071124]"
                      : "text-slate-600"
                  }`}
                >
                  <Icon className="mb-0.5 h-4 w-4" />
                  <span className="truncate">{item.shortLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
