import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BrandHeader } from "@/components/brand/brand-header";
import { PlanSelectionView } from "@/components/subscriptions/plan-selection-view";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PlanChoice } from "@/schemas/kyc";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Choix du forfait commerçant",
};

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];
type PaymentRow = Database["public"]["Tables"]["subscription_payments"]["Row"];

function isMerchantRole(role: ProfileRow["role"]): boolean {
  return (
    role === "merchant_standard" ||
    role === "merchant_pro" ||
    role === "merchant_pro_max"
  );
}

export default async function AbonnementSelectionPage() {
  const supabaseConfigured = isSupabaseConfigured();

  if (!supabaseConfigured) {
    return (
      <div className="min-h-screen bg-brand-surface">
        <BrandHeader currentPath="/abonnement/selection" />
        <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
          <SupabaseNotice context="Le choix définitif du forfait nécessite une connexion Supabase active afin de vérifier l'approbation KYC et lire les tarifs officiels dans subscription_plans." />
        </main>
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/connexion");
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const profile = profileData as ProfileRow | null;
  if (!profile) {
    redirect("/inscription");
  }

  if (profile.role === "direction" || profile.role === "admin") {
    redirect("/admin/paiements");
  }

  if (!isMerchantRole(profile.role) || profile.account_status !== "approved") {
    redirect("/statut-compte");
  }

  const [{ data: planRows }, { data: subRows }, { data: appRows }] =
    await Promise.all([
      supabase
        .from("subscription_plans")
        .select("*")
        .eq("is_active", true)
        .order("monthly_price_xaf", { ascending: true }),
      supabase
        .from("subscriptions")
        .select("*")
        .eq("merchant_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1),
      supabase
        .from("partner_applications")
        .select("intended_plan_code")
        .eq("user_id", user.id)
        .eq("status", "approved")
        .order("submission_number", { ascending: false })
        .limit(1),
    ]);

  const plans = (planRows as PlanRow[] | null) ?? [];
  const currentSubscription =
    (subRows?.[0] as SubscriptionRow | undefined) ?? null;

  let latestPayment: PaymentRow | null = null;
  if (currentSubscription) {
    const { data: paymentRows } = await supabase
      .from("subscription_payments")
      .select("*")
      .eq("subscription_id", currentSubscription.id)
      .order("created_at", { ascending: false })
      .limit(1);
    latestPayment = (paymentRows?.[0] as PaymentRow | undefined) ?? null;
  }

  const defaultPlanCode: PlanChoice =
    (appRows?.[0]?.intended_plan_code as PlanChoice | null | undefined) ??
    "standard";

  return (
    <div className="min-h-screen bg-brand-surface">
      <BrandHeader currentPath="/abonnement/selection" />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <PlanSelectionView
          plans={plans}
          currentSubscription={currentSubscription}
          latestPayment={latestPayment}
          defaultPlanCode={defaultPlanCode}
        />
      </main>
    </div>
  );
}
