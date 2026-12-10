"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { closerOrderActionSchema } from "@/schemas/orders";

export async function closerProcessOrderAction(input: {
  orderId: string;
  action: "confirm" | "postpone" | "unreachable" | "cancel";
  note?: string;
}): Promise<{
  ok: boolean;
  commissionCredited?: boolean;
  hasAccountingRule?: boolean;
  error?: string;
}> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["closer"],
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès réservé à un Closer approuvé." };
  }

  const parsed = closerOrderActionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Action invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("closer_process_order", {
    p_order_id: parsed.data.orderId,
    p_action: parsed.data.action,
    p_note: parsed.data.note ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  const result = (data as {
    commission_credited?: boolean;
    has_accounting_rule?: boolean;
  } | null) ?? {};

  revalidatePath("/closer");
  revalidatePath("/closer/appels");
  revalidatePath("/closer/commandes");
  revalidatePath("/closer/gains");

  return {
    ok: true,
    commissionCredited: Boolean(result.commission_credited),
    hasAccountingRule: Boolean(result.has_accounting_rule),
  };
}
