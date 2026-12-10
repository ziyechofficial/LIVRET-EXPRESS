"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, UserPlus, X } from "lucide-react";
import { LanguageSwitcher } from "@/components/ui/language-switcher";
import { HOME_TRANSLATIONS, useAppLanguage } from "@/lib/i18n/translations";

type HomeSectionKey = "home" | "tarifs" | "a-propos";

interface LandingNavbarProps {
  activeHref?: "/" | "/aide" | "/suivi";
}

export function LandingNavbar({ activeHref = "/" }: LandingNavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<HomeSectionKey>("home");
  const lang = useAppLanguage();
  const t = HOME_TRANSLATIONS[lang].nav;

  useEffect(() => {
    if (activeHref !== "/") {
      return;
    }

    const syncFromHash = () => {
      const hash = window.location.hash.replace("#", "");
      if (hash === "tarifs" || hash === "a-propos") {
        setActiveSection(hash);
      } else if (window.scrollY < 180) {
        setActiveSection("home");
      }
    };

    const syncFromScroll = () => {
      if (window.scrollY < 180) {
        setActiveSection("home");
        return;
      }

      const sectionIds: Array<Exclude<HomeSectionKey, "home">> = [
        "a-propos",
        "tarifs",
      ];
      const threshold = 160;
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= threshold) {
            setActiveSection(id);
            return;
          }
        }
      }
      setActiveSection("home");
    };

    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    window.addEventListener("scroll", syncFromScroll, { passive: true });
    return () => {
      window.removeEventListener("hashchange", syncFromHash);
      window.removeEventListener("scroll", syncFromScroll);
    };
  }, [activeHref]);

  const navLinks: Array<{
    href: string;
    label: string;
    active: boolean;
    sectionKey?: HomeSectionKey;
  }> = [
    {
      href: "/",
      label: t.home,
      active: activeHref === "/" && activeSection === "home",
      sectionKey: "home",
    },
    {
      href: "/#tarifs",
      label: t.pricing,
      active: activeHref === "/" && activeSection === "tarifs",
      sectionKey: "tarifs",
    },
    {
      href: "/#a-propos",
      label: t.about,
      active: activeHref === "/" && activeSection === "a-propos",
      sectionKey: "a-propos",
    },
    { href: "/suivi", label: t.tracking, active: activeHref === "/suivi" },
    { href: "/aide", label: t.help, active: activeHref === "/aide" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#071124]/95 text-white backdrop-blur">
      <div className="mx-auto flex h-[60px] max-w-[1320px] items-center justify-between gap-1.5 overflow-x-clip px-2.5 sm:h-[72px] sm:gap-4 sm:px-6 lg:px-8">
        {/* Logo officiel LIVRET EXPRESS intact */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          <Link
            href="/"
            aria-label="LIVRET EXPRESS"
            className="inline-flex items-center rounded-lg py-1 transition hover:opacity-90"
          >
            <Image
              src="/images/logo-livret-express.png"
              alt="LIVRET EXPRESS"
              width={168}
              height={54}
              priority
              className="h-5 w-auto object-contain sm:h-9"
            />
          </Link>
          <span
            aria-hidden="true"
            className="hidden h-6 w-px bg-white/15 xl:block"
          />
        </div>

        {/* Navigation principale desktop */}
        <nav
          aria-label="Navigation principale"
          className="hidden items-center gap-6 lg:flex xl:gap-7"
        >
          {navLinks.map((item) => (
            <Link
              key={item.href + item.label}
              href={item.href}
              onClick={() => {
                if (item.sectionKey) {
                  setActiveSection(item.sectionKey);
                }
              }}
              aria-current={item.active ? "page" : undefined}
              className={`relative py-2 text-[14px] font-medium transition ${
                item.active
                  ? "text-[#F5B700]"
                  : "text-slate-200 hover:text-white"
              }`}
            >
              {item.label}
              {item.active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-0.5 h-[2.5px] rounded-full bg-[#F5B700]"
                />
              )}
            </Link>
          ))}
        </nav>

        {/* Actions droite : Langue, Se connecter, S'inscrire et Menu visibles sans débordement sur mobile ET ordinateur */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2.5">
          <LanguageSwitcher variant="dark" compact />

          <Link
            href="/connexion"
            className="inline-flex min-h-[32px] items-center justify-center whitespace-nowrap rounded-full border border-white/25 bg-white/5 px-2 py-1 text-[10.5px] font-semibold text-white transition hover:bg-white/15 sm:min-h-[40px] sm:px-4 sm:py-2 sm:text-[13.5px]"
          >
            {t.signIn}
          </Link>

          <Link
            href="/inscription"
            className="inline-flex min-h-[32px] items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#F5B700] px-2.5 py-1 text-[10.5px] font-bold text-[#071124] shadow-sm transition hover:bg-[#e0a800] sm:min-h-[40px] sm:gap-1.5 sm:px-5 sm:py-2 sm:text-[13.5px]"
          >
            <UserPlus className="hidden h-4 w-4 sm:inline" />
            <span>{t.signUp}</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? t.closeMenu : t.openMenu}
            aria-expanded={mobileOpen}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/5 text-white transition hover:bg-white/10 sm:h-9 sm:w-9 lg:hidden"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Menu mobile */}
      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#050d1d] px-4 pb-5 pt-3 lg:hidden">
          <nav
            aria-label="Navigation mobile"
            className="flex flex-col space-y-1"
          >
            {navLinks.map((item) => (
              <Link
                key={item.href + item.label}
                href={item.href}
                onClick={() => {
                  if (item.sectionKey) {
                    setActiveSection(item.sectionKey);
                  }
                  setMobileOpen(false);
                }}
                aria-current={item.active ? "page" : undefined}
                className={`rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  item.active
                    ? "bg-white/10 text-[#F5B700]"
                    : "text-slate-100 hover:bg-white/5 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
              <span className="text-xs font-semibold text-slate-200">
                {t.interfaceLanguage}
              </span>
              <LanguageSwitcher variant="dark" />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/connexion"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-white/25 bg-white/5 px-4 text-sm font-semibold text-white"
              >
                {t.signIn}
              </Link>
              <Link
                href="/inscription"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#F5B700] px-4 text-sm font-bold text-[#071124]"
              >
                <UserPlus className="h-4 w-4" />
                {t.signUp}
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
