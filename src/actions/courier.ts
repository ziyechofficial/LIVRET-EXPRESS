"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  courierUpdateStepSchema,
  DELIVERY_PROOF_ALLOWED_MIME_TYPES,
  MAX_DELIVERY_PROOF_BYTES,
  proposeCourierFeeSchema,
  recordDeliveryProofSchema,
} from "@/schemas/deliveries";
import { courierPayoutRequestSchema } from "@/schemas/accounting";
import type {
  CollectionMethod,
  OrderStatus,
  PaymentProvider,
  ProofType,
} from "@/types/database.types";

async function verifyUploadedPrivateProofObject(params: {
  courierId: string;
  deliveryId: string;
  storagePath: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const expectedPrefix = `${params.courierId}/${params.deliveryId}/`;
  if (!params.storagePath.startsWith(expectedPrefix)) {
    return {
      ok: false,
      error: "Le chemin de preuve doit rester isolé dans votre dossier privé.",
    };
  }

  const fileName = params.storagePath.slice(expectedPrefix.length);
  if (!fileName || fileName.includes("/")) {
    return { ok: false, error: "Nom de fichier de preuve invalide." };
  }

  const folder = `${params.courierId}/${params.deliveryId}`;
  const supabase = await createSupabaseServerClient();
  const { data: files, error } = await supabase.storage
    .from("delivery-proofs")
    .list(folder, { search: fileName });

  if (error) {
    return {
      ok: false,
      error: `Impossible de vérifier le fichier dans delivery-proofs : ${error.message}`,
    };
  }

  const entry = files?.find((f) => f.name === fileName);
  if (!entry) {
    return {
      ok: false,
      error: "La photo n'a pas été trouvée dans le bucket privé delivery-proofs.",
    };
  }

  const meta = (entry.metadata ?? {}) as {
    mimetype?: unknown;
    size?: unknown;
  };

  if (
    typeof meta.mimetype === "string" &&
    !(DELIVERY_PROOF_ALLOWED_MIME_TYPES as readonly string[]).includes(
      meta.mimetype
    )
  ) {
    return {
      ok: false,
      error:
        "Format de preuve non autorisé (JPEG, PNG ou WebP uniquement).",
    };
  }

  if (typeof meta.size === "number" && meta.size > MAX_DELIVERY_PROOF_BYTES) {
    return {
      ok: false,
      error: "La preuve dépasse la taille maximale de 10 Mo.",
    };
  }

  return { ok: true };
}

export async function proposeCourierFeeAction(input: {
  deliveryId: string;
  proposedFeeXaf: number;
  note?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["courier"],
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès réservé à un Livreur approuvé." };
  }

  const parsed = proposeCourierFeeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Proposition tarifaire invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("courier_propose_delivery_fee", {
    p_delivery_id: parsed.data.deliveryId,
    p_proposed_fee_xaf: parsed.data.proposedFeeXaf,
    p_note: parsed.data.note ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/livreur");
  revalidatePath("/admin/dispatch-livreurs");
  return { ok: true };
}

export async function recordCourierProofAction(input: {
  deliveryId: string;
  proofType: ProofType;
  storagePath: string;
}): Promise<{ ok: boolean; proofId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["courier"],
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès réservé à un Livreur approuvé." };
  }

  const parsed = recordDeliveryProofSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Données de preuve invalides.",
    };
  }

  const check = await verifyUploadedPrivateProofObject({
    courierId: access.context.userId,
    deliveryId: parsed.data.deliveryId,
    storagePath: parsed.data.storagePath,
  });

  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("courier_record_delivery_proof", {
    p_delivery_id: parsed.data.deliveryId,
    p_proof_type: parsed.data.proofType,
    p_storage_path: parsed.data.storagePath,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/livreur");
  revalidatePath("/admin/dispatch-livreurs");
  return { ok: true, proofId: (data as string | null) ?? undefined };
}

export async function courierUpdateDeliveryStepAction(input: {
  deliveryId: string;
  targetStatus: Extract<
    OrderStatus,
    | "picked_up"
    | "in_transit"
    | "delivered"
    | "delivery_failed"
    | "returned_to_warehouse"
  >;
  note?: string;
  failedReason?: string;
  collectionMethod?: CollectionMethod | null;
  cashCollectedXaf?: number | null;
  proofStoragePath?: string | null;
}): Promise<{
  ok: boolean;
  hasAccountingRule?: boolean;
  hasCashCap?: boolean;
  hasFailedDeliveryPct?: boolean;
  error?: string;
}> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["courier"],
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès réservé à un Livreur approuvé." };
  }

  const parsed = courierUpdateStepSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Action de livraison invalide.",
    };
  }

  if (parsed.data.proofStoragePath) {
    const check = await verifyUploadedPrivateProofObject({
      courierId: access.context.userId,
      deliveryId: parsed.data.deliveryId,
      storagePath: parsed.data.proofStoragePath,
    });
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("courier_update_delivery_step", {
    p_delivery_id: parsed.data.deliveryId,
    p_target_status: parsed.data.targetStatus,
    p_note: parsed.data.note ?? null,
    p_failed_reason: parsed.data.failedReason ?? null,
    p_collection_method: parsed.data.collectionMethod ?? null,
    p_cash_collected_xaf: parsed.data.cashCollectedXaf ?? null,
    p_proof_storage_path: parsed.data.proofStoragePath ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const result =
    (data as {
      has_accounting_rule?: boolean;
      has_cash_cap?: boolean;
      has_failed_delivery_pct?: boolean;
    } | null) ?? {};

  revalidatePath("/livreur");
  revalidatePath("/admin/dispatch-livreurs");
  revalidatePath("/admin/entrepot");
  revalidatePath("/commercant/commandes");

  return {
    ok: true,
    hasAccountingRule: Boolean(result.has_accounting_rule),
    hasCashCap: Boolean(result.has_cash_cap),
    hasFailedDeliveryPct: Boolean(result.has_failed_delivery_pct),
  };
}

export async function requestCourierPayoutAction(input: {
  amountXaf: number;
  paymentMethod: PaymentProvider;
}): Promise<{ ok: boolean; payoutId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["courier"],
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès réservé à un Livreur approuvé." };
  }

  const parsed = courierPayoutRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Demande de reversement invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("request_courier_payout", {
    p_amount_xaf: parsed.data.amountXaf,
    p_payment_method: parsed.data.paymentMethod,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/livreur");
  revalidatePath("/direction/comptabilite");
  revalidatePath("/admin/caisse");

  return { ok: true, payoutId: (data as string | null) ?? undefined };
}
