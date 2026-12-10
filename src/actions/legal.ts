"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { legalDocumentFormSchema } from "@/schemas/governance";
import type { LegalDocType } from "@/types/database.types";

export async function saveLegalDraftAction(input: {
  docType: LegalDocType;
  version: string;
  title: string;
  contentMarkdown: string;
  draftId?: string | null;
}): Promise<{ ok: boolean; draftId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error: "Accès strictement réservé à la Direction approuvée.",
    };
  }

  const parsed = legalDocumentFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Contenu de brouillon légal invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("direction_save_legal_draft", {
    p_doc_type: parsed.data.docType,
    p_version: parsed.data.version,
    p_title: parsed.data.title,
    p_content_markdown: parsed.data.contentMarkdown,
    p_draft_id: parsed.data.draftId ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/direction/legal");
  revalidatePath("/direction");

  return { ok: true, draftId: (data as string | null) ?? undefined };
}

export async function publishLegalDocumentAction(input: {
  docType: LegalDocType;
  version: string;
  title: string;
  contentMarkdown: string;
  draftId?: string | null;
}): Promise<{ ok: boolean; documentId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error: "Accès strictement réservé à la Direction approuvée.",
    };
  }

  const parsed = legalDocumentFormSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Document légal invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc(
    "direction_publish_legal_document",
    {
      p_doc_type: parsed.data.docType,
      p_version: parsed.data.version,
      p_title: parsed.data.title,
      p_content_markdown: parsed.data.contentMarkdown,
      p_draft_id: parsed.data.draftId ?? null,
    }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/direction/legal");
  revalidatePath("/direction");
  revalidatePath("/inscription");

  return { ok: true, documentId: (data as string | null) ?? undefined };
}
