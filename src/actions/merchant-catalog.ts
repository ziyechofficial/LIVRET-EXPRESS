"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  updateMerchantStoreSchema,
  upsertMerchantProductSchema,
} from "@/schemas/merchant-catalog";
import { createStoreSchema } from "@/schemas/orders";

export async function createMerchantStoreFromManagerAction(input: {
  name: string;
  category?: string;
  city: string;
  district: string;
  landmark: string;
  phone: string;
}): Promise<{ ok: boolean; storeId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès commerçant approuvé requis." };
  }

  const { context } = access;
  if (context.subscription?.status !== "active") {
    return {
      ok: false,
      error:
        "Un abonnement actif est requis pour créer une boutique.",
    };
  }

  const parsed = createStoreSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Informations de boutique invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();

  const maxStores = context.plan?.max_stores ?? null;
  if (maxStores !== null) {
    const { count } = await supabase
      .from("stores")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", context.userId)
      .eq("is_active", true);

    if ((count ?? 0) >= maxStores) {
      return {
        ok: false,
        error: `Limite de boutiques atteinte pour votre forfait (${maxStores} maximum).`,
      };
    }
  }

  const { data, error } = await supabase.rpc("merchant_create_store", {
    p_name: parsed.data.name,
    p_category: parsed.data.category || null,
    p_city: parsed.data.city,
    p_district: parsed.data.district,
    p_landmark: parsed.data.landmark,
    p_phone: parsed.data.phone,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/commercant");
  revalidatePath("/commercant/boutiques");
  revalidatePath("/commercant/produits");
  revalidatePath("/commercant/commandes");

  return { ok: true, storeId: (data as string | null) ?? undefined };
}

export async function updateMerchantStoreAction(input: {
  storeId: string;
  name: string;
  category?: string;
  city: string;
  district: string;
  landmark: string;
  phone: string;
  isActive: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès commerçant approuvé requis." };
  }

  const { context } = access;
  if (context.subscription?.status !== "active") {
    return {
      ok: false,
      error:
        "Un abonnement actif est requis pour modifier une boutique.",
    };
  }

  const parsed = updateMerchantStoreSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Données de boutique invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();

  if (parsed.data.isActive && context.plan?.max_stores !== null && context.plan?.max_stores !== undefined) {
    const { count } = await supabase
      .from("stores")
      .select("id", { count: "exact", head: true })
      .eq("merchant_id", context.userId)
      .eq("is_active", true)
      .neq("id", parsed.data.storeId);

    if ((count ?? 0) >= context.plan.max_stores) {
      return {
        ok: false,
        error: `Limite de boutiques atteinte pour votre forfait (${context.plan.max_stores} maximum).`,
      };
    }
  }

  const { error } = await supabase.rpc("merchant_update_store", {
    p_store_id: parsed.data.storeId,
    p_name: parsed.data.name,
    p_category: parsed.data.category || null,
    p_city: parsed.data.city,
    p_district: parsed.data.district,
    p_landmark: parsed.data.landmark,
    p_phone: parsed.data.phone,
    p_is_active: parsed.data.isActive,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/commercant");
  revalidatePath("/commercant/boutiques");
  revalidatePath("/commercant/produits");
  revalidatePath("/commercant/commandes");

  return { ok: true };
}

export async function upsertMerchantProductAction(input: {
  productId?: string | null;
  storeId: string;
  name: string;
  sku?: string;
  unitPriceXaf: number;
  storeStockQuantity: number;
  isActive: boolean;
}): Promise<{ ok: boolean; productId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state !== "authorized") {
    return { ok: false, error: "Accès commerçant approuvé requis." };
  }

  const { context } = access;
  if (context.subscription?.status !== "active") {
    return {
      ok: false,
      error:
        "Un abonnement actif est requis pour gérer votre catalogue de produits.",
    };
  }

  if (!context.plan?.allows_inventory) {
    return {
      ok: false,
      error:
        "Le catalogue produits et le suivi de stock sont réservés aux forfaits PRO et PRO MAX.",
    };
  }

  const parsed = upsertMerchantProductSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Informations produit invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("merchant_upsert_product", {
    p_store_id: parsed.data.storeId,
    p_name: parsed.data.name,
    p_sku: parsed.data.sku || null,
    p_unit_price_xaf: parsed.data.unitPriceXaf,
    p_store_stock_quantity: parsed.data.storeStockQuantity,
    p_is_active: parsed.data.isActive,
    p_product_id: parsed.data.productId ?? null,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/commercant");
  revalidatePath("/commercant/produits");
  revalidatePath("/commercant/commandes");

  return { ok: true, productId: (data as string | null) ?? undefined };
}
