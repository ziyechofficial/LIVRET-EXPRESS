"use client";

import { AlertTriangle } from "lucide-react";
import { AUTH_TRANSLATIONS } from "@/lib/i18n/app-translations";
import { useAppLanguage } from "@/lib/i18n/translations";

interface SupabaseNoticeProps {
  context?: string;
}

/**
 * Affiche un avertissement clair lorsque le service de données n'est pas encore actif,
 * sans exposer de détails techniques internes aux visiteurs.
 */
export function SupabaseNotice({ context }: SupabaseNoticeProps) {
  const lang = useAppLanguage();
  const t = AUTH_TRANSLATIONS[lang];

  return (
    <div
      role="alert"
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
        <div className="space-y-1">
          <p className="font-semibold">{t.supabaseNoticeTitle}</p>
          <p className="text-amber-900/90">
            {lang === "fr" && context ? `${context} ` : ""}
            {t.supabaseNoticeDefaultBody}
          </p>
        </div>
      </div>
    </div>
  );
}
