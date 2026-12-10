"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { verifyImportedOrderSchema } from "@/schemas/integrations";

export async function verifyImportedOrderAction(input: {
  orderId: string;
  customerName: string;
  customerPhone: string;
  zoneId: string;
  deliveryLandmark: string;
  codAmountXaf: number;
  verificationNote?: string;
  fallbackItemLabel?: string;
  fallbackItemQuantity?: number | null;
  fallbackItemUnitPriceXaf?: number | null;
  itemPrices?: Array<{
    id: string;
    unit_price_xaf: number;
  }>;
}): Promise<{ ok: boolean; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAnyAdminPermission: ["can_dispatch", "can_manage_warehouse"],
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error:
        "Accès réservé à la Direction ou à un Administrateur habilité (dispatch ou entrepôt).",
    };
  }

  const parsed = verifyImportedOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Données de vérification invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc(
    "admin_verify_and_update_imported_order",
    {
      p_order_id: parsed.data.orderId,
      p_customer_name: parsed.data.customerName,
      p_customer_phone: parsed.data.customerPhone,
      p_zone_id: parsed.data.zoneId,
      p_delivery_landmark: parsed.data.deliveryLandmark,
      p_cod_amount_xaf: parsed.data.codAmountXaf,
      p_verification_note: parsed.data.verificationNote || null,
      p_fallback_item_label: parsed.data.fallbackItemLabel || null,
      p_fallback_item_quantity: parsed.data.fallbackItemQuantity ?? null,
      p_fallback_item_unit_price_xaf:
        parsed.data.fallbackItemUnitPriceXaf ?? null,
      p_item_prices: parsed.data.itemPrices,
    }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/commandes-a-verifier");
  revalidatePath("/admin/dispatch");
  revalidatePath("/admin/dispatch-livreurs");
  revalidatePath("/admin/entrepot");
  revalidatePath("/admin");
  revalidatePath("/commercant/commandes");
  revalidatePath("/commercant");
  revalidatePath("/closer");

  return { ok: true };
}
