"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { verifyLocalPaymentSchema } from "@/schemas/subscription";
import type { Database, SubscriptionStatus } from "@/types/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type PaymentRow = Database["public"]["Tables"]["subscription_payments"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];

async function requirePaymentVerifier() {
  if (!isSupabaseConfigured()) {
    throw new Error("Configuration Supabase manquante.");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Authentification requise.");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  const verifier = profile as ProfileRow | null;
  if (!verifier || verifier.account_status !== "approved") {
    throw new Error("Votre compte n'est pas actif.");
  }

  if (verifier.role === "direction") {
    return { supabase, verifier };
  }

  if (verifier.role === "admin") {
    const { data: perms } = await supabase
      .from("admin_permissions")
      .select("can_verify_local_payments")
      .eq("admin_id", verifier.id)
      .maybeSingle();

    if (perms?.can_verify_local_payments) {
      return { supabase, verifier };
    }
  }

  throw new Error(
    "Permission insuffisante : accès réservé à la Direction ou aux Administrateurs habilités (can_verify_local_payments)."
  );
}

export async function getPaymentProofSignedUrlAction(
  paymentId: string
): Promise<{ ok: boolean; signedUrl?: string; error?: string }> {
  try {
    const { supabase } = await requirePaymentVerifier();

    const { data: payment, error: fetchError } = await supabase
      .from("subscription_payments")
      .select("id, proof_storage_path")
      .eq("id", paymentId)
      .maybeSingle();

    if (fetchError || !payment) {
      return { ok: false, error: "Paiement introuvable." };
    }

    if (!payment.proof_storage_path) {
      return {
        ok: false,
        error: "Aucun justificatif n'est associé à ce paiement.",
      };
    }

    const { data: signed, error: signError } = await supabase.storage
      .from("payment-proofs")
      .createSignedUrl(payment.proof_storage_path, 300);

    if (signError || !signed?.signedUrl) {
      return {
        ok: false,
        error: "Impossible de générer le lien privé vers le justificatif.",
      };
    }

    return { ok: true, signedUrl: signed.signedUrl };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erreur lors de l'accès au justificatif.",
    };
  }
}

/**
 * Confirme ou rejette un paiement local en attente.
 * Ne modifie JAMAIS `subscriptions` directement : l'activation est effectuée
 * côté base par le déclencheur SQL après confirmation du paiement, puis l'état
 * réel de `subscriptions` est relu depuis Supabase.
 */
export async function verifyLocalPaymentAction(input: {
  paymentId: string;
  decision: "confirmed" | "rejected";
  verificationNotes?: string;
}): Promise<{
  ok: boolean;
  decision?: "confirmed" | "rejected";
  subscriptionActive?: boolean;
  subscriptionStatus?: SubscriptionStatus | null;
  error?: string;
}> {
  try {
    const parsed = verifyLocalPaymentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Données invalides.",
      };
    }

    const { supabase, verifier } = await requirePaymentVerifier();

    const { data: paymentData, error: fetchError } = await supabase
      .from("subscription_payments")
      .select("*")
      .eq("id", parsed.data.paymentId)
      .maybeSingle();

    const payment = paymentData as PaymentRow | null;
    if (fetchError || !payment) {
      return { ok: false, error: "Paiement introuvable." };
    }

    if (payment.provider === "stripe") {
      return {
        ok: false,
        error:
          "Un paiement Stripe ne peut pas être validé manuellement ici.",
      };
    }

    if (payment.status !== "pending_verification") {
      return { ok: false, error: "Ce paiement a déjà été traité." };
    }

    if (payment.merchant_id === verifier.id) {
      return {
        ok: false,
        error: "Vous ne pouvez pas vérifier votre propre paiement.",
      };
    }

    const nowIso = new Date().toISOString();

    const { error: updateError } = await supabase
      .from("subscription_payments")
      .update({
        status: parsed.data.decision,
        verified_by: verifier.id,
        verified_at: nowIso,
        verification_notes: parsed.data.verificationNotes?.trim() || null,
      })
      .eq("id", payment.id);

    if (updateError) {
      return { ok: false, error: updateError.message };
    }

    // Relit l'état réel de l'abonnement dans Supabase après exécution du déclencheur SQL
    const { data: refreshedSubData, error: subReadError } = await supabase
      .from("subscriptions")
      .select("id, status, activated_payment_id, activation_source")
      .eq("id", payment.subscription_id)
      .maybeSingle();

    if (subReadError) {
      return {
        ok: false,
        error: `Paiement mis à jour, mais lecture de l'abonnement impossible : ${subReadError.message}`,
      };
    }

    const refreshedSub = refreshedSubData as Pick<
      SubscriptionRow,
      "id" | "status" | "activated_payment_id" | "activation_source"
    > | null;

    revalidatePath("/admin/paiements");
    revalidatePath("/abonnement/paiement");
    revalidatePath("/abonnement/selection");
    revalidatePath("/statut-compte");

    return {
      ok: true,
      decision: parsed.data.decision,
      subscriptionStatus: refreshedSub?.status ?? null,
      subscriptionActive: refreshedSub?.status === "active",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erreur lors de la vérification du paiement.",
    };
  }
}
