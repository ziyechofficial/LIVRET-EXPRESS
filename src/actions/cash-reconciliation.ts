"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { reconcileCourierCashSchema } from "@/schemas/accounting";

export async function reconcileCourierCashAction(input: {
  courierId: string;
  declaredCashXaf: number;
  receivedCashXaf: number;
  notes?: string;
}): Promise<{
  ok: boolean;
  expectedCashXaf?: number;
  receivedCashXaf?: number;
  varianceXaf?: number;
  status?: string;
  error?: string;
}> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_reconcile_cash",
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error:
        "Accès réservé à la Direction ou à un Administrateur habilité (can_reconcile_cash).",
    };
  }

  const parsed = reconcileCourierCashSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Données de réconciliation invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("reconcile_courier_cash", {
    p_courier_id: parsed.data.courierId,
    p_declared_cash_xaf: parsed.data.declaredCashXaf,
    p_received_cash_xaf: parsed.data.receivedCashXaf,
    p_notes: parsed.data.notes ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const res =
    (data as {
      expected_cash_xaf?: number;
      received_cash_xaf?: number;
      variance_xaf?: number;
      status?: string;
    } | null) ?? {};

  revalidatePath("/admin/caisse");
  revalidatePath("/direction/comptabilite");
  revalidatePath("/livreur");

  return {
    ok: true,
    expectedCashXaf: res.expected_cash_xaf,
    receivedCashXaf: res.received_cash_xaf,
    varianceXaf: res.variance_xaf,
    status: res.status,
  };
}
