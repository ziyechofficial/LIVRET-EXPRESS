"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createManualOrderSchema,
  createStoreSchema,
  merchantOrderDecisionSchema,
} from "@/schemas/orders";

export async function createMerchantStoreAction(input: {
  name: string;
  category?: string;
  city: string;
  district: string;
  landmark: string;
  phone: string;
}): Promise<{ ok: boolean; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès commerçant requis." };
  }

  const { context } = access;
  if (context.subscription?.status !== "active") {
    return {
      ok: false,
      error:
        "Un abonnement actif est requis pour ajouter une boutique.",
    };
  }

  const parsed = createStoreSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Informations de boutique invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("stores").insert({
    merchant_id: context.userId,
    name: parsed.data.name,
    category: parsed.data.category || null,
    city: parsed.data.city,
    district: parsed.data.district,
    landmark: parsed.data.landmark,
    phone: parsed.data.phone,
    is_active: true,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/commercant");
  revalidatePath("/commercant/commandes");
  return { ok: true };
}

export async function createManualOrderAction(input: {
  storeId: string;
  confirmationMode: "merchant" | "closer";
  customerName: string;
  customerPhone: string;
  zoneId: string;
  deliveryLandmark: string;
  codAmountXaf: number;
  items: Array<{
    product_id?: string | null;
    product_label: string;
    quantity: number;
    unit_price_xaf: number;
  }>;
}): Promise<{ ok: boolean; orderId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès commerçant requis." };
  }

  if (access.context.subscription?.status !== "active") {
    return {
      ok: false,
      error:
        "Votre abonnement n'est pas actif : la création de nouvelles commandes est bloquée (historique conservé en lecture seule).",
    };
  }

  const parsed = createManualOrderSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Formulaire de commande invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: orderId, error } = await supabase.rpc(
    "create_merchant_manual_order",
    {
      p_store_id: parsed.data.storeId,
      p_confirmation_mode: parsed.data.confirmationMode,
      p_customer_name: parsed.data.customerName,
      p_customer_phone: parsed.data.customerPhone,
      p_zone_id: parsed.data.zoneId,
      p_delivery_landmark: parsed.data.deliveryLandmark,
      p_cod_amount_xaf: parsed.data.codAmountXaf,
      p_items: parsed.data.items.map((item) => ({
        product_id: item.product_id ?? null,
        product_label: item.product_label,
        quantity: item.quantity,
        unit_price_xaf: item.unit_price_xaf,
      })),
    }
  );

  if (error || !orderId) {
    return {
      ok: false,
      error: error?.message ?? "Impossible de créer la commande.",
    };
  }

  revalidatePath("/commercant");
  revalidatePath("/commercant/commandes");
  return { ok: true, orderId };
}

export async function merchantOrderDecisionAction(input: {
  orderId: string;
  action: "confirm" | "cancel";
  note?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès commerçant requis." };
  }

  const parsed = merchantOrderDecisionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Action invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("merchant_decide_order", {
    p_order_id: parsed.data.orderId,
    p_action: parsed.data.action,
    p_note: parsed.data.note ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/commercant");
  revalidatePath("/commercant/commandes");
  return { ok: true };
}
