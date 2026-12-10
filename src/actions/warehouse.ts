"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  warehouseIncidentSchema,
  warehouseOrderTransitionSchema,
  warehouseStockReceiptSchema,
} from "@/schemas/orders";
import type { WarehouseIncidentType } from "@/types/database.types";

async function requireWarehouseAdmin() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_manage_warehouse",
  });

  if (access.state !== "authorized") {
    throw new Error(
      "Permission insuffisante : accès réservé à la Direction ou à un Administrateur habilité (can_manage_warehouse)."
    );
  }

  return access.context;
}

export async function warehouseStockReceiptAction(input: {
  productId: string;
  warehouseId: string;
  quantity: number;
  notes?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    await requireWarehouseAdmin();

    const parsed = warehouseStockReceiptSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Données de réception invalides.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("warehouse_record_stock_receipt", {
      p_product_id: parsed.data.productId,
      p_warehouse_id: parsed.data.warehouseId,
      p_quantity: parsed.data.quantity,
      p_notes: parsed.data.notes ?? null,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/admin/entrepot");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erreur de réception stock.",
    };
  }
}

export async function warehouseTransitionOrderAction(input: {
  orderId: string;
  action:
    | "start_preparing"
    | "mark_ready"
    | "handover_to_courier"
    | "receive_return"
    | "return_to_merchant";
  warehouseId?: string | null;
  packagingTypeId?: string | null;
  restockOnReturn?: boolean;
  note?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    await requireWarehouseAdmin();

    const parsed = warehouseOrderTransitionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Opération invalide.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("warehouse_transition_order", {
      p_order_id: parsed.data.orderId,
      p_action: parsed.data.action,
      p_warehouse_id: parsed.data.warehouseId ?? null,
      p_packaging_type_id: parsed.data.packagingTypeId ?? null,
      p_restock_on_return: parsed.data.restockOnReturn ?? false,
      p_note: parsed.data.note ?? null,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/admin/entrepot");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Erreur opération entrepôt.",
    };
  }
}

export async function warehouseReportIncidentAction(input: {
  warehouseId: string;
  incidentType: WarehouseIncidentType;
  quantity: number;
  description: string;
  orderId?: string | null;
  productId?: string | null;
  deductDamagedStock?: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    await requireWarehouseAdmin();

    const parsed = warehouseIncidentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Incident invalide.",
      };
    }

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.rpc("warehouse_report_incident", {
      p_warehouse_id: parsed.data.warehouseId,
      p_incident_type: parsed.data.incidentType,
      p_quantity: parsed.data.quantity,
      p_description: parsed.data.description,
      p_order_id: parsed.data.orderId ?? null,
      p_product_id: parsed.data.productId ?? null,
      p_deduct_damaged_stock: parsed.data.deductDamagedStock ?? false,
    });

    if (error) {
      return { ok: false, error: error.message };
    }

    revalidatePath("/admin/entrepot");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Erreur signalement incident.",
    };
  }
}
