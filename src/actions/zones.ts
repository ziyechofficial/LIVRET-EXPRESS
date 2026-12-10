"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createGeoZoneSchema, toggleGeoZoneSchema } from "@/schemas/governance";

export async function createGeoZoneAction(input: {
  region: string;
  city: string;
  district: string;
}): Promise<{ ok: boolean; zoneId?: string; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_manage_zones",
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error:
        "Accès réservé à la Direction ou à un Administrateur habilité (can_manage_zones).",
    };
  }

  const parsed = createGeoZoneSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Informations de zone invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("create_geo_zone", {
    p_region: parsed.data.region,
    p_city: parsed.data.city,
    p_district: parsed.data.district,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/zones");
  revalidatePath("/admin");
  revalidatePath("/direction");
  revalidatePath("/commercant/commandes");
  revalidatePath("/inscription");

  return { ok: true, zoneId: (data as string | null) ?? undefined };
}

export async function toggleGeoZoneAction(input: {
  zoneId: string;
  isActive: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_manage_zones",
  });

  if (access.state !== "authorized") {
    return {
      ok: false,
      error:
        "Accès réservé à la Direction ou à un Administrateur habilité (can_manage_zones).",
    };
  }

  const parsed = toggleGeoZoneSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Paramètre de zone invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_geo_zone_active", {
    p_zone_id: parsed.data.zoneId,
    p_is_active: parsed.data.isActive,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/zones");
  revalidatePath("/admin");
  revalidatePath("/direction");
  revalidatePath("/commercant/commandes");
  revalidatePath("/inscription");

  return { ok: true };
}
