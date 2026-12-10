"use server";

import { revalidatePath } from "next/cache";
import {
  getWorkspaceContext,
  hasAdminPermission,
  requireWorkspaceAccess,
} from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  decidePayoutSchema,
  directionCreatePayoutSchema,
  publishAccountingRuleSchema,
  resolveDisputeSchema,
  reverseLedgerTransactionSchema,
} from "@/schemas/accounting";
import {
  MAX_PAYMENT_PROOF_BYTES,
  PAYMENT_PROOF_ALLOWED_MIME_TYPES,
} from "@/schemas/subscription";
import type { PaymentProvider } from "@/types/database.types";

async function verifyUploadedPayoutReceipt(storagePath: string): Promise<{
  ok: true;
} | { ok: false; error: string }> {
  const lastSlash = storagePath.lastIndexOf("/");
  if (lastSlash <= 0 || lastSlash === storagePath.length - 1) {
    return { ok: false, error: "Chemin de reçu invalide." };
  }

  const folder = storagePath.slice(0, lastSlash);
  const fileName = storagePath.slice(lastSlash + 1);

  const supabase = await createSupabaseServerClient();
  const { data: files, error } = await supabase.storage
    .from("payment-proofs")
    .list(folder, { search: fileName });

  if (error) {
    return {
      ok: false,
      error: `Impossible de vérifier le reçu dans payment-proofs : ${error.message}`,
    };
  }

  const entry = files?.find((f) => f.name === fileName);
  if (!entry) {
    return {
      ok: false,
      error: "Le reçu n'a pas été trouvé dans le bucket privé payment-proofs.",
    };
  }

  const meta = (entry.metadata ?? {}) as {
    mimetype?: unknown;
    size?: unknown;
  };

  if (
    typeof meta.mimetype === "string" &&
    !(PAYMENT_PROOF_ALLOWED_MIME_TYPES as readonly string[]).includes(
      meta.mimetype
    )
  ) {
    return {
      ok: false,
      error: "Format de reçu non autorisé (JPEG, PNG, WebP ou PDF).",
    };
  }

  if (typeof meta.size === "number" && meta.size > MAX_PAYMENT_PROOF_BYTES) {
    return { ok: false, error: "Le reçu dépasse la limite de 10 Mo." };
  }

  return { ok: true };
}

export async function publishAccountingRuleAction(input: {
  ruleName: string;
  confirmationFeeTotalXaf: number;
  closerShareXaf: number;
  warehouseShareXaf: number;
  platformConfirmationShareXaf: number;
  failedDeliveryCourierPct?: number | null;
  maxCourierCashHoldingXaf?: number | null;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
}): Promise<{ ok: boolean; ruleId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error: "Accès strictement réservé à la Direction approuvée.",
    };
  }

  const parsed = publishAccountingRuleSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Paramètres de règle invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("publish_accounting_rule", {
    p_rule_name: parsed.data.ruleName,
    p_confirmation_fee_total_xaf: parsed.data.confirmationFeeTotalXaf,
    p_closer_share_xaf: parsed.data.closerShareXaf,
    p_warehouse_share_xaf: parsed.data.warehouseShareXaf,
    p_platform_confirmation_share_xaf:
      parsed.data.platformConfirmationShareXaf,
    p_failed_delivery_courier_pct:
      parsed.data.failedDeliveryCourierPct ?? null,
    p_max_courier_cash_holding_xaf:
      parsed.data.maxCourierCashHoldingXaf ?? null,
    p_effective_from: parsed.data.effectiveFrom || null,
    p_effective_until: parsed.data.effectiveUntil || null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/direction");
  revalidatePath("/direction/comptabilite");
  revalidatePath("/admin/caisse");
  revalidatePath("/livreur");

  return { ok: true, ruleId: (data as string | null) ?? undefined };
}

export async function accrueCourierFeesAction(
  courierId?: string | null
): Promise<{ ok: boolean; accruedCount?: number; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error: "Accès strictement réservé à la Direction approuvée.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("accrue_courier_delivery_fees", {
    p_courier_id: courierId ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/direction/comptabilite");
  revalidatePath("/admin/caisse");
  revalidatePath("/livreur");

  return { ok: true, accruedCount: Number(data ?? 0) };
}

export async function createDirectionCourierPayoutAction(input: {
  courierId: string;
  amountXaf: number;
  paymentMethod: PaymentProvider;
}): Promise<{ ok: boolean; payoutId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error: "Accès strictement réservé à la Direction approuvée.",
    };
  }

  const parsed = directionCreatePayoutSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Paramètres de reversement invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc(
    "create_direction_courier_payout",
    {
      p_courier_id: parsed.data.courierId,
      p_amount_xaf: parsed.data.amountXaf,
      p_payment_method: parsed.data.paymentMethod,
    }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/direction/comptabilite");
  revalidatePath("/admin/caisse");
  revalidatePath("/livreur");

  return { ok: true, payoutId: (data as string | null) ?? undefined };
}

export async function decideCourierPayoutAction(input: {
  payoutId: string;
  decision: "approve" | "mark_paid" | "reject";
  externalReference?: string;
  proofStoragePath?: string | null;
  rejectionReason?: string;
}): Promise<{ ok: boolean; status?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error: "Accès strictement réservé à la Direction approuvée.",
    };
  }

  const parsed = decidePayoutSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Décision invalide.",
    };
  }

  if (parsed.data.proofStoragePath) {
    const check = await verifyUploadedPayoutReceipt(
      parsed.data.proofStoragePath
    );
    if (!check.ok) {
      return { ok: false, error: check.error };
    }
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("decide_courier_payout", {
    p_payout_id: parsed.data.payoutId,
    p_decision: parsed.data.decision,
    p_external_reference: parsed.data.externalReference ?? null,
    p_proof_storage_path: parsed.data.proofStoragePath ?? null,
    p_rejection_reason: parsed.data.rejectionReason ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const res = (data as { status?: string } | null) ?? {};

  revalidatePath("/direction/comptabilite");
  revalidatePath("/admin/caisse");
  revalidatePath("/livreur");

  return { ok: true, status: res.status };
}

export async function getPayoutReceiptSignedUrlAction(
  payoutId: string
): Promise<{ ok: boolean; signedUrl?: string; error?: string }> {
  const ctxResult = await getWorkspaceContext();
  if (!ctxResult.configured) {
    return { ok: false, error: "Configuration Supabase manquante." };
  }

  const ctx = ctxResult.context;
  if (!ctx || ctx.profile.account_status !== "approved") {
    return { ok: false, error: "Authentification approuvée requise." };
  }

  const isDirection = ctx.profile.role === "direction";
  const canCash = hasAdminPermission(ctx, "can_reconcile_cash");
  const isCourier = ctx.profile.role === "courier";

  if (!isDirection && !canCash && !isCourier) {
    return { ok: false, error: "Accès non autorisé à ce reçu." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: payout, error: fetchError } = await supabase
    .from("payouts")
    .select("id, beneficiary_id, proof_storage_path")
    .eq("id", payoutId)
    .maybeSingle();

  if (fetchError || !payout || !payout.proof_storage_path) {
    return { ok: false, error: "Aucun reçu privé associé à ce reversement." };
  }

  if (!isDirection && !canCash && payout.beneficiary_id !== ctx.userId) {
    return { ok: false, error: "Accès limité à vos propres reversements." };
  }

  const { data: signed, error: signError } = await supabase.storage
    .from("payment-proofs")
    .createSignedUrl(payout.proof_storage_path, 300);

  if (signError || !signed?.signedUrl) {
    return {
      ok: false,
      error: "Impossible de générer le lien privé vers ce reçu.",
    };
  }

  return { ok: true, signedUrl: signed.signedUrl };
}

export async function resolveCashDisputeAction(input: {
  disputeId: string;
  resolutionNote: string;
}): Promise<{ ok: boolean; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error: "Seule la Direction approuvée peut résoudre un litige de caisse.",
    };
  }

  const parsed = resolveDisputeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Note de résolution invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("resolve_cash_dispute", {
    p_dispute_id: parsed.data.disputeId,
    p_resolution_note: parsed.data.resolutionNote,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/direction/comptabilite");
  revalidatePath("/admin/caisse");
  return { ok: true };
}

export async function reverseLedgerTransactionAction(input: {
  transactionId: string;
  reason: string;
}): Promise<{ ok: boolean; reversalTransactionId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error: "Seule la Direction approuvée peut exécuter une contre-écriture.",
    };
  }

  const parsed = reverseLedgerTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Motif de contre-écriture invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("reverse_accounting_entry", {
    p_transaction_id: parsed.data.transactionId,
    p_reason: parsed.data.reason,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/direction/comptabilite");
  revalidatePath("/admin/caisse");
  revalidatePath("/livreur");

  return {
    ok: true,
    reversalTransactionId: (data as string | null) ?? undefined,
  };
}
