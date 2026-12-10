import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * Téléverse un justificatif de paiement local uniquement vers le bucket privé
 * `payment-proofs` dans le dossier strict `${merchantId}/${subscriptionId}/`.
 */
export async function uploadPrivatePaymentProof(params: {
  merchantId: string;
  subscriptionId: string;
  file: File;
}): Promise<string> {
  const supabase = createSupabaseBrowserClient();
  const ext = EXTENSION_BY_MIME[params.file.type] ?? "bin";
  const uniqueSuffix =
    typeof window !== "undefined" && window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const storagePath = `${params.merchantId}/${params.subscriptionId}/payment-${uniqueSuffix}.${ext}`;

  const { error } = await supabase.storage
    .from("payment-proofs")
    .upload(storagePath, params.file, {
      contentType: params.file.type,
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Échec du téléversement du justificatif dans payment-proofs : ${error.message}`
    );
  }

  return storagePath;
}
