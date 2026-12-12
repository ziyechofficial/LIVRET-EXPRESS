"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { BrandHeader } from "@/components/brand/brand-header";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { getDefaultWorkspacePath } from "@/lib/auth/roles";
import type { WorkspaceContext } from "@/lib/auth/session";
import { AUTH_TRANSLATIONS } from "@/lib/i18n/app-translations";
import { useAppLanguage } from "@/lib/i18n/translations";

export function WorkspaceUnconfiguredView({
  title,
  contextText,
}: {
  title: string;
  contextText: string;
}) {
  const lang = useAppLanguage();
  return (
    <div className="min-h-screen bg-brand-surface" dir={lang === "ar" ? "rtl" : "ltr"}>
      <BrandHeader />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <SupabaseNotice context={contextText} />
      </main>
    </div>
  );
}

export function WorkspaceForbiddenView({
  context,
  reason,
}: {
  context: WorkspaceContext;
  reason: string;
}) {
  const lang = useAppLanguage();
  const t = AUTH_TRANSLATIONS[lang];
  const defaultPath = getDefaultWorkspacePath(context);

  return (
    <div className="min-h-screen bg-brand-surface" dir={lang === "ar" ? "rtl" : "ltr"}>
      <BrandHeader />
      <main className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-red-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-red-600" />
          <h1 className="mt-3 text-xl font-bold text-slate-900">
            {t.accessDeniedTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{reason}</p>
          <Link
            href={defaultPath}
            className="mt-5 inline-flex rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forest-dark"
          >
            {t.backToMyWorkspace}
          </Link>
        </div>
      </main>
    </div>
  );
}
