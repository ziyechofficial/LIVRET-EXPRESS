import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  DELIVERY_PROOF_ALLOWED_MIME_TYPES,
  MAX_DELIVERY_PROOF_BYTES,
} from "@/schemas/deliveries";
import type { ProofType as DbProofType } from "@/types/database.types";

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Téléverse une preuve photographique de livraison exclusivement vers le bucket
 * privé `delivery-proofs` dans le dossier isolé `${courierId}/${deliveryId}/`.
 * Ne stocke jamais la photo en stockage public ni dans localStorage / sessionStorage.
 */
export async function uploadPrivateDeliveryProof(params: {
  courierId: string;
  deliveryId: string;
  proofType: DbProofType;
  file: File;
}): Promise<string> {
  if (
    !(DELIVERY_PROOF_ALLOWED_MIME_TYPES as readonly string[]).includes(
      params.file.type
    )
  ) {
    throw new Error(
      "Format non autorisé pour une preuve photo (JPEG, PNG ou WebP uniquement)."
    );
  }

  if (params.file.size > MAX_DELIVERY_PROOF_BYTES) {
    throw new Error("La photo dépasse la taille maximale de 10 Mo.");
  }

  const supabase = createSupabaseBrowserClient();
  const ext = EXTENSION_BY_MIME[params.file.type] ?? "jpg";
  const uniqueSuffix =
    typeof window !== "undefined" && window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const storagePath = `${params.courierId}/${params.deliveryId}/${params.proofType}-${uniqueSuffix}.${ext}`;

  const { error } = await supabase.storage
    .from("delivery-proofs")
    .upload(storagePath, params.file, {
      contentType: params.file.type,
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Échec du téléversement dans le bucket privé delivery-proofs : ${error.message}`
    );
  }

  return storagePath;
}
