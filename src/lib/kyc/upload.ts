import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { KycDocKind } from "@/types/database.types";

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

async function computeFileSha256(file: File): Promise<string | null> {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    return null;
  }
  const buffer = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Téléverse une pièce KYC uniquement vers le bucket privé Supabase `kyc-documents`
 * dans le sous-dossier strict `${userId}/${submissionDraftId}/` avec nom unique
 * afin de permettre toute nouvelle tentative sans collision ni écrasement.
 */
export async function uploadPrivateKycDocument(params: {
  userId: string;
  submissionDraftId: string;
  docKind: KycDocKind;
  file: File;
}): Promise<{
  doc_kind: KycDocKind;
  storage_path: string;
  mime_type: string;
  file_sha256: string | null;
}> {
  const supabase = createSupabaseBrowserClient();
  const ext = EXTENSION_BY_MIME[params.file.type] ?? "bin";
  const uniqueSuffix =
    typeof window !== "undefined" && window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const storagePath = `${params.userId}/${params.submissionDraftId}/${params.docKind}-${uniqueSuffix}.${ext}`;
  const sha256 = await computeFileSha256(params.file);

  const { error } = await supabase.storage
    .from("kyc-documents")
    .upload(storagePath, params.file, {
      contentType: params.file.type,
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Échec du téléversement privé (${params.docKind}) : ${error.message}`
    );
  }

  return {
    doc_kind: params.docKind,
    storage_path: storagePath,
    mime_type: params.file.type,
    file_sha256: sha256,
  };
}
