"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { HOME_TRANSLATIONS, useAppLanguage } from "@/lib/i18n/translations";

interface TrackingSearchFormProps {
  initialCode?: string;
  compact?: boolean;
  buttonVariant?: "brand" | "orange" | "gold";
}

export function TrackingSearchForm({
  initialCode = "",
  compact = false,
  buttonVariant = "gold",
}: TrackingSearchFormProps) {
  const router = useRouter();
  const lang = useAppLanguage();
  const t = HOME_TRANSLATIONS[lang].trackingSection;

  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) {
      setError(t.emptyError);
      return;
    }
    router.push(`/suivi/${encodeURIComponent(cleaned)}`);
  };

  const buttonClasses =
    buttonVariant === "gold"
      ? "bg-[#F5B700] text-[#071124] hover:bg-[#e0a800] font-bold"
      : buttonVariant === "orange"
        ? "bg-[#F97316] text-white hover:bg-[#EA580C]"
        : "bg-brand-orange text-white hover:bg-amber-600";

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <div
        className={`flex flex-col gap-2 sm:flex-row ${
          compact ? "max-w-xl" : "w-full"
        }`}
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={t.placeholder}
            aria-label={t.placeholder}
            className="w-full rounded-xl border border-slate-300 bg-white py-3 pe-4 ps-10 text-sm font-semibold uppercase tracking-wide text-slate-900 outline-none focus:border-[#071124] focus:ring-2 focus:ring-[#F5B700]/30"
          />
        </div>
        <button
          type="submit"
          className={`inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition ${buttonClasses}`}
        >
          {t.button}
        </button>
      </div>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </form>
  );
}
