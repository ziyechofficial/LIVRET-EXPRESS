"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, UserPlus, X } from "lucide-react";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { HOME_TRANSLATIONS, useAppLanguage } from "@/lib/i18n/translations";

interface BrandHeaderProps {
  currentPath?:
    | "/"
    | "/suivi"
    | "/aide"
    | "/inscription"
    | "/connexion"
    | "/statut-compte"
    | "/abonnement/selection"
    | "/abonnement/paiement"
    | "/admin/kyc"
    | "/admin/paiements";
}

/**
 * En-tête responsive LIVRET EXPRESS :
 * - Sur téléphone : logo, Se connecter, S'inscrire, langue et menu (Accueil, Suivre un colis, Aide & FAQ dans le menu).
 * - Sur ordinateur : tous les liens principaux sur une barre claire.
 */
export function BrandHeader({ currentPath }: BrandHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const lang = useAppLanguage();
  const t = HOME_TRANSLATIONS[lang];

  const menuLinks = [
    { href: "/", label: t.nav.home },
    { href: "/suivi", label: t.nav.tracking },
    { href: "/aide", label: t.nav.help },
  ] as const;

  return (
    <header
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="border-b border-white/10 bg-[#071124] text-white"
    >
      <div className="mx-auto flex h-[64px] max-w-6xl items-center justify-between gap-2 px-3 sm:h-[70px] sm:gap-4 sm:px-6">
        <Link
          href="/"
          aria-label="LIVRET EXPRESS"
          className="inline-flex shrink-0 items-center rounded-xl py-1 transition hover:opacity-90"
        >
          <Image
            src="/images/logo-livret-express.png"
            alt="LIVRET EXPRESS"
            width={148}
            height={48}
            priority
            className="h-7 w-auto object-contain sm:h-9"
          />
        </Link>

        {/* Liens Accueil / Suivre un colis / Aide & FAQ visibles sur ordinateur */}
        <nav
          aria-label="Navigation principale"
          className="hidden items-center gap-1.5 text-sm lg:flex"
        >
          {menuLinks.map((link) => {
            const isActive = currentPath === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
                  isActive
                    ? "bg-[#F5B700] text-[#071124]"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        {/* Actions directes sur mobile & PC : Se connecter, S'inscrire, Langue + bouton Menu sur mobile */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            href="/connexion"
            className={`inline-flex min-h-[34px] items-center justify-center rounded-full px-2.5 py-1 text-[11px] font-bold transition sm:min-h-[38px] sm:px-4 sm:text-xs ${
              currentPath === "/connexion"
                ? "bg-[#F5B700] text-[#071124]"
                : "border border-white/25 bg-white/5 text-white hover:bg-white/15"
            }`}
          >
            {t.nav.signIn}
          </Link>

          <Link
            href="/inscription"
            className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition sm:min-h-[38px] sm:px-4 sm:text-xs ${
              currentPath === "/inscription"
                ? "bg-[#F5B700] text-[#071124]"
                : "bg-[#F97316] text-white hover:bg-[#EA580C]"
            }`}
          >
            <UserPlus className="hidden h-3.5 w-3.5 sm:inline" />
            <span>{t.nav.signUp}</span>
          </Link>

          <LanguageSwitcher variant="dark" compact />

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            aria-expanded={mobileOpen}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 bg-white/5 text-white transition hover:bg-white/10 lg:hidden"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Menu mobile regroupant Accueil, Suivre un colis et Aide & FAQ */}
      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#050C1B] px-4 py-3 lg:hidden">
          <nav aria-label="Menu mobile" className="flex flex-col space-y-1">
            {menuLinks.map((link) => {
              const isActive = currentPath === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className={`rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    isActive
                      ? "bg-[#F5B700] text-[#071124]"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
