"use server";

import { revalidatePath } from "next/cache";
import {
  getWorkspaceContext,
  hasAdminPermission,
  requireWorkspaceAccess,
} from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  assignCourierOrderSchema,
  decideCourierFeeSchema,
} from "@/schemas/deliveries";
import { assignCloserOrderSchema } from "@/schemas/orders";

export async function assignOrderToCloserAction(input: {
  orderId: string;
  closerId: string;
}): Promise<{ ok: boolean; trackingCode?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_dispatch",
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error:
        "Accès réservé à la Direction ou à un Administrateur habilité (can_dispatch).",
    };
  }

  const parsed = assignCloserOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Données d'attribution invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("assign_order_to_closer", {
    p_order_id: parsed.data.orderId,
    p_closer_id: parsed.data.closerId,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const result = (data as { tracking_code?: string } | null) ?? {};

  revalidatePath("/admin/dispatch");
  revalidatePath("/admin");
  revalidatePath("/direction");
  revalidatePath("/closer");
  revalidatePath("/closer/appels");

  return {
    ok: true,
    trackingCode: result.tracking_code,
  };
}

export async function assignOrderToCourierAction(input: {
  orderId: string;
  courierId: string;
}): Promise<{
  ok: boolean;
  deliveryId?: string;
  trackingCode?: string;
  error?: string;
}> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_dispatch",
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error:
        "Accès réservé à la Direction ou à un Administrateur habilité (can_dispatch).",
    };
  }

  const parsed = assignCourierOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Données d'affectation invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("assign_order_to_courier", {
    p_order_id: parsed.data.orderId,
    p_courier_id: parsed.data.courierId,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const result =
    (data as { delivery_id?: string; tracking_code?: string } | null) ?? {};

  revalidatePath("/admin/dispatch-livreurs");
  revalidatePath("/admin/entrepot");
  revalidatePath("/admin");
  revalidatePath("/direction");
  revalidatePath("/livreur");

  return {
    ok: true,
    deliveryId: result.delivery_id,
    trackingCode: result.tracking_code,
  };
}

export async function decideCourierFeeAction(input: {
  deliveryId: string;
  decision: "approve" | "reject";
  approvedFeeXaf?: number | null;
  note?: string;
}): Promise<{
  ok: boolean;
  feeStatus?: string;
  approvedFeeXaf?: number | null;
  error?: string;
}> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_approve_courier_fees",
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error:
        "Accès réservé à la Direction ou à un Administrateur habilité (can_approve_courier_fees).",
    };
  }

  const parsed = decideCourierFeeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Décision tarifaire invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("decide_courier_delivery_fee", {
    p_delivery_id: parsed.data.deliveryId,
    p_decision: parsed.data.decision,
    p_approved_fee_xaf: parsed.data.approvedFeeXaf ?? null,
    p_note: parsed.data.note ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const result =
    (data as { fee_status?: string; approved_fee_xaf?: number | null } | null) ??
    {};

  revalidatePath("/admin/dispatch-livreurs");
  revalidatePath("/admin/entrepot");
  revalidatePath("/livreur");

  return {
    ok: true,
    feeStatus: result.fee_status,
    approvedFeeXaf: result.approved_fee_xaf ?? null,
  };
}

export async function getDeliveryProofSignedUrlAction(
  proofId: string
): Promise<{ ok: boolean; signedUrl?: string; error?: string }> {
  const ctxResult = await getWorkspaceContext();
  if (!ctxResult.configured) {
    return { ok: false, error: "Configuration Supabase manquante." };
  }

  const ctx = ctxResult.context;
  if (!ctx || ctx.profile.account_status !== "approved") {
    return { ok: false, error: "Authentification approuvée requise." };
  }

  const canViewAllProofs = hasAdminPermission(ctx, "can_view_delivery_proofs");
  const isCourier = ctx.profile.role === "courier";

  if (!canViewAllProofs && !isCourier) {
    return {
      ok: false,
      error:
        "Accès refusé : les preuves photo sont strictement interdites aux commerçants et réservées aux personnes autorisées.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: proof, error: fetchError } = await supabase
    .from("delivery_proofs")
    .select("id, storage_path, uploaded_by")
    .eq("id", proofId)
    .maybeSingle();

  if (fetchError || !proof) {
    return {
      ok: false,
      error: "Preuve photographique introuvable ou accès non autorisé.",
    };
  }

  if (!canViewAllProofs && proof.uploaded_by !== ctx.userId) {
    return {
      ok: false,
      error: "Vous ne pouvez consulter que vos propres preuves déposées.",
    };
  }

  const { data: signed, error: signError } = await supabase.storage
    .from("delivery-proofs")
    .createSignedUrl(proof.storage_path, 300);

  if (signError || !signed?.signedUrl) {
    return {
      ok: false,
      error:
        "Impossible de générer le lien privé temporaire vers cette preuve.",
    };
  }

  return { ok: true, signedUrl: signed.signedUrl };
}
