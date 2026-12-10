"use server";

import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import type { PublicProfileChoice } from "@/schemas/kyc";

const registerPartnerSchema = z.object({
  profileChoice: z.enum(["merchant", "closer", "courier", "courier_closer"]),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(32),
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
});

/**
 * Crée un compte partenaire public (`merchant` | `closer` | `courier` | `courier_closer`) via
 * l'API Admin Supabase lorsque `SUPABASE_SERVICE_ROLE_KEY` est configurée,
 * afin de permettre la soumission immédiate du dossier d'inscription sans
 * bloquer le candidat sur un lien e-mail, tout en conservant l'approbation
 * administrative obligatoire avant toute activation de compte.
 */
export async function registerPartnerAccountAction(input: {
  profileChoice: PublicProfileChoice;
  fullName: string;
  phone: string;
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  serviceUnconfigured?: boolean;
  alreadyExists?: boolean;
  error?: string;
}> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return { ok: false, serviceUnconfigured: true };
  }

  const parsed = registerPartnerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Informations d'inscription invalides.",
    };
  }

  try {
    const adminClient = createSupabaseServiceClient();
    const { data, error } = await adminClient.auth.admin.createUser({
      email: parsed.data.email.toLowerCase(),
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.fullName,
        phone: parsed.data.phone,
        profile_choice: parsed.data.profileChoice,
      },
    });

    if (error) {
      if (/already\s*(registered|exists|been\s*registered)/i.test(error.message)) {
        return { ok: false, alreadyExists: true };
      }
      return {
        ok: false,
        error: "Impossible de préparer le compte d'inscription.",
      };
    }

    if (!data.user) {
      return { ok: false, error: "Création du compte non finalisée." };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Erreur temporaire lors de la préparation du compte.",
    };
  }
}
