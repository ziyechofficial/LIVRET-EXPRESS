import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BrandHeader } from "@/components/brand/brand-header";
import { SubscriptionPaymentView } from "@/components/subscriptions/subscription-payment-view";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { getLocalPaymentMethodsInfo } from "@/lib/payments/local-instructions";
import { isStripeConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Paiement d'abonnement",
};

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];
type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];
type PaymentRow = Database["public"]["Tables"]["subscription_payments"]["Row"];

function isMerchantRole(role: ProfileRow["role"]): boolean {
  return (
    role === "merchant_standard" ||
    role === "merchant_pro" ||
    role === "merchant_pro_max"
  );
}

export default async function AbonnementPaiementPage({
  searchParams,
}: {
  searchParams: Promise<{ forfait?: string }>;
}) {
  const supabaseConfigured = isSupabaseConfigured();

  if (!supabaseConfigured) {
    return (
      <div className="min-h-screen bg-brand-surface">
        <BrandHeader currentPath="/abonnement/paiement" />
        <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
          <SupabaseNotice context="Le paiement d'abonnement et le dépôt privé du justificatif dans payment-proofs nécessitent une connexion Supabase active." />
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

  const { data: subRows } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("merchant_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1);

  const subscription = (subRows?.[0] as SubscriptionRow | undefined) ?? null;
  if (!subscription) {
    redirect("/abonnement/selection");
  }

  const resolvedParams = await searchParams;
  const requestedPlanCode =
    subscription.status === "pending_initial_payment"
      ? subscription.plan_code
      : resolvedParams.forfait &&
          (resolvedParams.forfait === "standard" ||
            resolvedParams.forfait === "pro" ||
            resolvedParams.forfait === "pro_max")
        ? resolvedParams.forfait
        : subscription.plan_code;

  const [{ data: planRows }, { data: paymentRows }] = await Promise.all([
    supabase
      .from("subscription_plans")
      .select("*")
      .eq("code", requestedPlanCode)
      .eq("is_active", true)
      .limit(1),
    supabase
      .from("subscription_payments")
      .select("*")
      .eq("subscription_id", subscription.id)
      .order("created_at", { ascending: false }),
  ]);

  const targetPlan = (planRows?.[0] as PlanRow | undefined) ?? null;
  if (!targetPlan) {
    redirect("/abonnement/selection");
  }

  const payments = (paymentRows as PaymentRow[] | null) ?? [];

  return (
    <div className="min-h-screen bg-brand-surface">
      <BrandHeader currentPath="/abonnement/paiement" />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <SubscriptionPaymentView
          merchantId={user.id}
          subscription={subscription}
          targetPlan={targetPlan}
          payments={payments}
          localMethods={getLocalPaymentMethodsInfo()}
          stripeConfigured={isStripeConfigured()}
        />
      </main>
    </div>
  );
}
