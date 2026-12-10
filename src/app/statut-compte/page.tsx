import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BrandHeader } from "@/components/brand/brand-header";
import { AccountStatusView } from "@/components/onboarding/account-status-view";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Statut de votre dossier",
};

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type ApplicationRow = Database["public"]["Tables"]["partner_applications"]["Row"];
type KycDocRow = Database["public"]["Tables"]["kyc_documents"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];

export default async function StatutComptePage() {
  const supabaseConfigured = isSupabaseConfigured();

  if (!supabaseConfigured) {
    return (
      <div className="min-h-screen bg-brand-surface">
        <BrandHeader currentPath="/statut-compte" />
        <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
          <SupabaseNotice context="L'affichage réel de l'état de votre dossier d'inscription (en attente, refusé ou approuvé) nécessite la connexion à la base de données." />
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-700 shadow-sm">
            <p className="font-semibold text-slate-900">
              Aucun état factice n’est affiché tant que la base de données n’est
              pas reliée.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/inscription"
                className="rounded-xl bg-brand-forest px-4 py-2 font-semibold text-white"
              >
                Voir le formulaire d’inscription
              </Link>
              <Link
                href="/connexion"
                className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700"
              >
                Voir la connexion
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <div className="min-h-screen bg-brand-surface">
        <BrandHeader currentPath="/statut-compte" />
        <main className="mx-auto max-w-xl px-4 py-10 sm:px-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
            <h1 className="text-xl font-bold text-slate-900">
              Connexion requise
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Connectez-vous pour consulter l’état de validation de votre dossier
              d&apos;inscription.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/connexion"
                className="rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white"
              >
                Se connecter
              </Link>
              <Link
                href="/inscription"
                className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700"
              >
                Créer un dossier
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const [{ data: profile }, { data: applications }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("partner_applications")
      .select("*")
      .eq("user_id", user.id)
      .order("submission_number", { ascending: false })
      .limit(1),
  ]);

  const latestApplication: ApplicationRow | null = applications?.[0] ?? null;

  if (!latestApplication) {
    if (
      profile?.role === "direction" ||
      profile?.role === "admin"
    ) {
      redirect("/admin/kyc");
    }
    redirect("/inscription");
  }

  let kycDocs: KycDocRow[] = [];
  const [{ data: docs }, { data: subRows }] = await Promise.all([
    supabase
      .from("kyc_documents")
      .select("*")
      .eq("application_id", latestApplication.id)
      .order("uploaded_at", { ascending: true }),
    supabase
      .from("subscriptions")
      .select("*")
      .eq("merchant_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  kycDocs = docs ?? [];
  const currentSubscription: SubscriptionRow | null =
    (subRows?.[0] as SubscriptionRow | undefined) ?? null;

  return (
    <div className="min-h-screen bg-brand-surface">
      <BrandHeader currentPath="/statut-compte" />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <AccountStatusView
          profile={(profile as ProfileRow | null) ?? null}
          latestApplication={latestApplication}
          kycDocs={kycDocs}
          currentSubscription={currentSubscription}
          userEmail={user.email ?? ""}
        />
      </main>
    </div>
  );
}
