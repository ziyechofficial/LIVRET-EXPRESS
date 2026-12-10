import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LandingNavbar } from "@/components/home/landing-navbar";
import { RegistrationWizard } from "@/components/onboarding/registration-wizard";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { getLocalPaymentMethodsInfo } from "@/lib/payments/local-instructions";
import { isStripeConfigured, isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PlanChoice, PublicProfileChoice } from "@/schemas/kyc";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Inscription partenaire",
};

type LegalDocRow = Database["public"]["Tables"]["legal_documents"]["Row"];
type GeoZoneRow = Pick<
  Database["public"]["Tables"]["geo_zones"]["Row"],
  "id" | "region" | "city" | "district" | "is_active"
>;
type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];

function resolveInitialProfileChoice(raw: unknown): PublicProfileChoice {
  if (raw === "courier_closer") {
    return "courier_closer";
  }
  if (
    raw === "closer" ||
    raw === "courier" ||
    raw === "merchant" ||
    raw === "merchant_standard" ||
    raw === "merchant_pro" ||
    raw === "merchant_pro_max"
  ) {
    if (raw === "closer") return "closer";
    if (raw === "courier") return "courier";
    return "merchant";
  }
  return "merchant";
}

function resolveInitialPlanChoice(raw: unknown): PlanChoice {
  if (raw === "pro" || raw === "pro_max" || raw === "standard") {
    return raw;
  }
  return "standard";
}

export default async function InscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ profil?: string; forfait?: string; mode?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const isCumulMode = resolvedSearchParams.mode === "cumul";
  const initialProfileParam: PublicProfileChoice | null =
    resolvedSearchParams.profil === "merchant" ||
    resolvedSearchParams.profil === "closer" ||
    resolvedSearchParams.profil === "courier" ||
    resolvedSearchParams.profil === "courier_closer"
      ? resolvedSearchParams.profil
      : isCumulMode
        ? "courier_closer"
        : null;
  const initialPlanParam = resolveInitialPlanChoice(
    resolvedSearchParams.forfait
  );
  const supabaseConfigured = isSupabaseConfigured();

  let cguDoc: LegalDocRow | null = null;
  let privacyDoc: LegalDocRow | null = null;
  let geoZones: GeoZoneRow[] = [];
  let plans: PlanRow[] = [];
  let existingUser: {
    id: string;
    email: string;
    fullName: string;
    phone: string;
    profileChoice: PublicProfileChoice;
  } | null = null;

  if (supabaseConfigured) {
    const supabase = await createSupabaseServerClient();

    const [
      { data: legalRows },
      { data: zoneRows },
      { data: planRows },
      { data: userData },
    ] = await Promise.all([
      supabase.from("legal_documents").select("*").eq("is_current", true),
      supabase
        .from("geo_zones")
        .select("id, region, city, district, is_active")
        .eq("is_active", true)
        .order("city", { ascending: true }),
      supabase
        .from("subscription_plans")
        .select("*")
        .eq("is_active", true)
        .order("monthly_price_xaf", { ascending: true }),
      supabase.auth.getUser(),
    ]);

    cguDoc = (legalRows as LegalDocRow[] | null)?.find(
      (doc) => doc.doc_type === "cgu"
    ) ?? null;
    privacyDoc = (legalRows as LegalDocRow[] | null)?.find(
      (doc) => doc.doc_type === "privacy_policy"
    ) ?? null;
    geoZones = (zoneRows as GeoZoneRow[] | null) ?? [];
    plans = (planRows as PlanRow[] | null) ?? [];

    if (userData.user?.id) {
      const [{ data: profileData }, { data: existingApps }] = await Promise.all([
        supabase
          .from("profiles")
          .select(
            "role, can_close, can_deliver, full_name, phone, email, account_status"
          )
          .eq("id", userData.user.id)
          .maybeSingle(),
        supabase
          .from("partner_applications")
          .select("id, status")
          .eq("user_id", userData.user.id)
          .order("created_at", { ascending: false })
          .limit(5),
      ]);

      const profile = profileData as {
        role: string;
        can_close: boolean;
        can_deliver: boolean;
        full_name: string | null;
        phone: string | null;
        email: string | null;
        account_status: string;
      } | null;

      if (profile?.role === "direction" || profile?.role === "admin") {
        redirect("/admin/kyc");
      }

      const apps =
        (existingApps as Array<{ id: string; status: string }> | null) ?? [];
      const hasAnyApp = apps.length > 0;
      const hasPendingApp = apps.some((a) => a.status === "pending_review");

      const canAddComplementaryRole =
        Boolean(profile) &&
        !hasPendingApp &&
        (profile?.role === "courier" || profile?.role === "closer") &&
        !(
          (profile?.role === "courier" || profile?.can_deliver) &&
          (profile?.role === "closer" || profile?.can_close)
        ) &&
        (isCumulMode ||
          initialProfileParam === "courier_closer" ||
          (profile?.role === "courier" && initialProfileParam === "closer") ||
          (profile?.role === "closer" && initialProfileParam === "courier"));

      if (hasAnyApp && !canAddComplementaryRole) {
        redirect("/statut-compte");
      }

      const meta = (userData.user.user_metadata ?? {}) as Record<
        string,
        unknown
      >;
      const suggestedChoice: PublicProfileChoice = canAddComplementaryRole
        ? profile?.role === "courier"
          ? "closer"
          : "courier"
        : resolveInitialProfileChoice(profile?.role ?? meta.profile_choice);

      existingUser = {
        id: userData.user.id,
        email: profile?.email ?? userData.user.email ?? "",
        fullName:
          profile?.full_name ??
          (typeof meta.full_name === "string" ? meta.full_name : ""),
        phone:
          profile?.phone ??
          (typeof meta.phone === "string" ? meta.phone : ""),
        profileChoice: suggestedChoice,
      };
    }
  }

  const localPaymentMethods = getLocalPaymentMethodsInfo();
  const stripeConfigured = isStripeConfigured();

  return (
    <div className="min-h-screen bg-[#F3F5F8]">
      <LandingNavbar />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        {!supabaseConfigured && (
          <SupabaseNotice context="Le parcours complet peut être inspecté visuellement, mais la création de compte, le dépôt privé des pièces KYC et l'enregistrement des consentements nécessitent Supabase." />
        )}

        <RegistrationWizard
          supabaseConfigured={supabaseConfigured}
          cguDoc={cguDoc}
          privacyDoc={privacyDoc}
          geoZones={geoZones}
          plans={plans}
          localPaymentMethods={localPaymentMethods}
          stripeConfigured={stripeConfigured}
          existingUser={existingUser}
          initialProfile={initialProfileParam}
          initialPlan={initialPlanParam}
        />
      </main>
    </div>
  );
}
