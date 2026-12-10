"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import {
  applyDocumentLanguage,
  LANGUAGE_STORAGE_KEY,
  type AppLanguage,
} from "@/lib/i18n/translations";

export type { AppLanguage };

const LANGUAGES: Array<{
  code: AppLanguage;
  shortLabel: string;
  label: string;
}> = [
  { code: "fr", shortLabel: "FR", label: "Français" },
  { code: "en", shortLabel: "EN", label: "English" },
  { code: "ar", shortLabel: "AR", label: "العربية" },
];

interface LanguageSwitcherProps {
  variant?: "dark" | "light";
  compact?: boolean;
}

export function LanguageSwitcher({
  variant = "dark",
  compact = false,
}: LanguageSwitcherProps) {
  const [lang, setLang] = useState<AppLanguage>("fr");
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(
        LANGUAGE_STORAGE_KEY
      ) as AppLanguage | null;
      if (saved === "fr" || saved === "en" || saved === "ar") {
        setLang(saved);
        applyDocumentLanguage(saved);
      }
    } catch {
      // Ignore storage access restrictions
    }

    const onSync = (event: Event) => {
      const detail = (event as CustomEvent<AppLanguage>).detail;
      if (detail === "fr" || detail === "en" || detail === "ar") {
        setLang(detail);
      }
    };
    window.addEventListener("livret-lang-change", onSync);
    return () => window.removeEventListener("livret-lang-change", onSync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const handleSelect = (nextLang: AppLanguage) => {
    setLang(nextLang);
    setOpen(false);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLang);
      applyDocumentLanguage(nextLang);
      window.dispatchEvent(
        new CustomEvent<AppLanguage>("livret-lang-change", { detail: nextLang })
      );
    } catch {
      // Ignore storage errors
    }
  };

  const current = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];

  const buttonClasses =
    variant === "dark"
      ? "border border-white/20 bg-white/5 text-slate-100 hover:bg-white/15"
      : "border border-slate-200 bg-slate-50 text-[#0B1B36] hover:bg-slate-100";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Changer la langue"
        title="Changer la langue"
        className={`inline-flex items-center gap-1 rounded-full font-semibold transition ${
          compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs"
        } ${buttonClasses}`}
      >
        <Globe className="h-3.5 w-3.5 shrink-0" />
        <span>{current.shortLabel}</span>
        <ChevronDown className="h-3 w-3 opacity-80" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Choisir une langue"
          className="absolute right-0 z-50 mt-1.5 w-36 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1 text-slate-800 shadow-xl"
        >
          {LANGUAGES.map((item) => {
            const active = item.code === lang;
            return (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => handleSelect(item.code)}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold transition ${
                  active
                    ? "bg-[#FFF3CC] text-[#071124]"
                    : "hover:bg-slate-100"
                }`}
              >
                <span>
                  {item.label}{" "}
                  <span className="text-[10px] text-slate-500">
                    ({item.shortLabel})
                  </span>
                </span>
                {active && <Check className="h-3.5 w-3.5 text-[#1D63DC]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
