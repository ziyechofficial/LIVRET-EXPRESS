import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, HelpCircle, PackageSearch, ShieldCheck } from "lucide-react";
import { LandingNavbar } from "@/components/home/landing-navbar";
import { TrackingSearchForm } from "@/components/tracking/tracking-search-form";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Suivi public d'un colis",
};

export default function SuiviIndexPage() {
  const supabaseConfigured = isSupabaseConfigured();

  return (
    <div className="min-h-screen bg-[#F5F7FB]">
      <LandingNavbar activeHref="/suivi" />

      <section className="border-b border-white/10 bg-[#071124] px-4 py-10 text-white sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#F5B700]/35 bg-white/10 px-3.5 py-1 text-xs font-semibold text-slate-100">
            <ShieldCheck className="h-3.5 w-3.5 text-[#F5B700]" />
            Suivi public sécurisé sans connexion
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Suivre un colis <span className="text-[#F5B700]">LIVRET EXPRESS</span>
          </h1>
          <p className="mx-auto mt-2.5 max-w-xl text-sm text-slate-300">
            Consultez en temps réel l’avancement de votre livraison grâce à votre
            code unique, sans exposer de données personnelles.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {!supabaseConfigured && (
          <SupabaseNotice context="La recherche en temps réel d'un colis nécessite la connexion Supabase." />
        )}

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#071124]/5 text-[#071124]">
            <PackageSearch className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-[#071124]">
            Entrez votre numéro de suivi
          </h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Format attendu :{" "}
            <code className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-[#071124]">
              LE-XXXX-XXXX-XXXX
            </code>
          </p>

          <div className="mt-6">
            <TrackingSearchForm buttonVariant="gold" />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <HelpCircle className="h-3.5 w-3.5 text-[#071124]" />
              Vous ne retrouvez pas votre code ?
            </span>
            <Link
              href="/aide"
              className="inline-flex items-center gap-1 font-semibold text-[#071124] hover:text-[#D99B00]"
            >
              Consulter Aide &amp; FAQ
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
