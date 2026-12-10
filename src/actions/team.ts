"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateAdminPermissionsSchema } from "@/schemas/governance";

export async function updateAdminPermissionsAction(input: {
  adminId: string;
  can_review_kyc: boolean;
  can_manage_warehouse: boolean;
  can_manage_zones: boolean;
  can_dispatch: boolean;
  can_approve_courier_fees: boolean;
  can_verify_local_payments: boolean;
  can_reconcile_cash: boolean;
  can_view_delivery_proofs: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error:
        "Accès strictement réservé à la Direction approuvée.",
    };
  }

  const parsed = updateAdminPermissionsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Permissions Administrateur invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("direction_update_admin_permissions", {
    p_admin_id: parsed.data.adminId,
    p_can_review_kyc: parsed.data.can_review_kyc,
    p_can_manage_warehouse: parsed.data.can_manage_warehouse,
    p_can_manage_zones: parsed.data.can_manage_zones,
    p_can_dispatch: parsed.data.can_dispatch,
    p_can_approve_courier_fees: parsed.data.can_approve_courier_fees,
    p_can_verify_local_payments: parsed.data.can_verify_local_payments,
    p_can_reconcile_cash: parsed.data.can_reconcile_cash,
    p_can_view_delivery_proofs: parsed.data.can_view_delivery_proofs,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/direction/equipe");
  revalidatePath("/direction");
  revalidatePath("/admin");

  return { ok: true };
}
