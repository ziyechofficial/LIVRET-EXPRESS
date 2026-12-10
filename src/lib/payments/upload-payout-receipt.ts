import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  MAX_PAYMENT_PROOF_BYTES,
  PAYMENT_PROOF_ALLOWED_MIME_TYPES,
} from "@/schemas/subscription";

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * Téléverse un reçu de reversement uniquement vers le bucket privé
 * `payment-proofs` dans le dossier `${beneficiaryId}/payout-${payoutId}/`.
 */
export async function uploadPrivatePayoutReceipt(params: {
  beneficiaryId: string;
  payoutId: string;
  file: File;
}): Promise<string> {
  if (
    !(PAYMENT_PROOF_ALLOWED_MIME_TYPES as readonly string[]).includes(
      params.file.type
    )
  ) {
    throw new Error(
      "Format non autorisé pour le reçu (JPEG, PNG, WebP ou PDF uniquement)."
    );
  }

  if (params.file.size > MAX_PAYMENT_PROOF_BYTES) {
    throw new Error("Le reçu dépasse la limite maximale de 10 Mo.");
  }

  const supabase = createSupabaseBrowserClient();
  const ext = EXTENSION_BY_MIME[params.file.type] ?? "bin";
  const uniqueSuffix =
    typeof window !== "undefined" && window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const storagePath = `${params.beneficiaryId}/payout-${params.payoutId}/receipt-${uniqueSuffix}.${ext}`;

  const { error } = await supabase.storage
    .from("payment-proofs")
    .upload(storagePath, params.file, {
      contentType: params.file.type,
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Échec du téléversement du reçu dans payment-proofs : ${error.message}`
    );
  }

  return storagePath;
}
