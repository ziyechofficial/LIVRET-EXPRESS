"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { kycDecisionSchema } from "@/schemas/kyc";
import type { Database, KycDocKind } from "@/types/database.types";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

async function requireKycReviewer() {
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

  const reviewer = profile as ProfileRow | null;
  if (!reviewer || reviewer.account_status !== "approved") {
    throw new Error("Votre compte n'est pas actif.");
  }

  if (reviewer.role === "direction") {
    return { supabase, reviewer };
  }

  if (reviewer.role === "admin") {
    const { data: perms } = await supabase
      .from("admin_permissions")
      .select("can_review_kyc")
      .eq("admin_id", reviewer.id)
      .maybeSingle();

    if (perms?.can_review_kyc) {
      return { supabase, reviewer };
    }
  }

  throw new Error(
    "Permission insuffisante : accès réservé à la Direction ou aux Administrateurs habilités KYC."
  );
}

export async function getKycSignedUrlsAction(applicationId: string): Promise<{
  ok: boolean;
  urls?: Partial<Record<KycDocKind, string>>;
  error?: string;
}> {
  try {
    const { supabase } = await requireKycReviewer();

    const { data: docs, error: docsError } = await supabase
      .from("kyc_documents")
      .select("doc_kind, storage_path")
      .eq("application_id", applicationId);

    if (docsError) {
      return { ok: false, error: docsError.message };
    }

    const urls: Partial<Record<KycDocKind, string>> = {};
    for (const doc of docs ?? []) {
      const { data: signed, error: signError } = await supabase.storage
        .from("kyc-documents")
        .createSignedUrl(doc.storage_path, 300);

      if (signError || !signed?.signedUrl) {
        return {
          ok: false,
          error: `Impossible de générer le lien privé pour ${doc.doc_kind}.`,
        };
      }

      urls[doc.doc_kind] = signed.signedUrl;
    }

    return { ok: true, urls };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erreur lors de l'accès aux pièces KYC.",
    };
  }
}

/**
 * Exécute la décision KYC de manière atomique via le RPC PostgreSQL `review_kyc_application`.
 * L'identité réelle de l'examinateur est vérifiée côté base via `auth.uid()` sans jamais
 * faire confiance à un identifiant envoyé par le navigateur.
 */
export async function reviewKycApplicationAction(input: {
  applicationId: string;
  decision: "approved" | "rejected";
  rejectionReason?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const parsed = kycDecisionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Données invalides.",
      };
    }

    const { supabase } = await requireKycReviewer();

    const { error: rpcError } = await supabase.rpc("review_kyc_application", {
      p_application_id: parsed.data.applicationId,
      p_decision: parsed.data.decision,
      p_rejection_reason:
        parsed.data.decision === "rejected"
          ? parsed.data.rejectionReason ?? null
          : null,
    });

    if (rpcError) {
      return { ok: false, error: rpcError.message };
    }

    revalidatePath("/admin/kyc");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement de la décision KYC.",
    };
  }
}
