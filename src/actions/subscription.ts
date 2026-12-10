"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { planSelectionSchema, type PlanChoice } from "@/schemas/kyc";
import type { Database } from "@/types/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];

function isMerchantRole(role: ProfileRow["role"]): boolean {
  return (
    role === "merchant_standard" ||
    role === "merchant_pro" ||
    role === "merchant_pro_max"
  );
}

/**
 * Crée un abonnement en attente de paiement (`pending_initial_payment`) ou reprend
 * l'abonnement existant en attente sans jamais créer de doublon ni activer directement.
 */
export async function selectOrResumeSubscriptionAction(
  planCode: PlanChoice
): Promise<{
  ok: boolean;
  redirectTo?: string;
  reusedExisting?: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      error: "Supabase n'est pas encore configuré (.env.local requis).",
    };
  }

  const parsed = planSelectionSchema.safeParse({ planCode });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Forfait invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Authentification requise." };
  }

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const profile = profileData as ProfileRow | null;
  if (!profile || !isMerchantRole(profile.role)) {
    return {
      ok: false,
      error: "Seul un compte commerçant peut souscrire un abonnement.",
    };
  }

  if (profile.account_status !== "approved") {
    return {
      ok: false,
      redirectTo: "/statut-compte",
      error:
        "Votre dossier KYC doit être approuvé avant de choisir un forfait.",
    };
  }

  const { data: planExists } = await supabase
    .from("subscription_plans")
    .select("code, is_active")
    .eq("code", parsed.data.planCode)
    .eq("is_active", true)
    .maybeSingle();

  if (!planExists) {
    return {
      ok: false,
      error: "Cette formule d'abonnement n'est pas disponible.",
    };
  }

  // Vérifie si un abonnement en cours existe déjà (en attente, actif ou en grâce)
  const { data: currentSubs, error: subQueryError } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("merchant_id", user.id)
    .in("status", ["pending_initial_payment", "active", "grace_period"])
    .order("created_at", { ascending: false })
    .limit(1);

  if (subQueryError) {
    return { ok: false, error: subQueryError.message };
  }

  const existing = (currentSubs?.[0] as SubscriptionRow | undefined) ?? null;

  if (existing) {
    if (existing.status === "pending_initial_payment") {
      return {
        ok: true,
        reusedExisting: true,
        redirectTo: "/abonnement/paiement",
      };
    }

    // Abonnement déjà actif ou en période de grâce : redirection vers paiement pour renouvellement / évolution
    return {
      ok: true,
      reusedExisting: true,
      redirectTo: `/abonnement/paiement?forfait=${parsed.data.planCode}`,
    };
  }

  const { error: insertError } = await supabase.from("subscriptions").insert({
    merchant_id: user.id,
    plan_code: parsed.data.planCode,
    status: "pending_initial_payment",
    payment_channel: "manual_local",
  });

  if (insertError) {
    return { ok: false, error: insertError.message };
  }

  revalidatePath("/abonnement/selection");
  revalidatePath("/abonnement/paiement");

  return {
    ok: true,
    reusedExisting: false,
    redirectTo: "/abonnement/paiement",
  };
}
