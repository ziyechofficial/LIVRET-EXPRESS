import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { AdminWarehouseView } from "@/components/warehouse/admin-warehouse-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Entrepôt & Stocks (Administrateur)",
};

type WarehouseRow = Database["public"]["Tables"]["warehouses"]["Row"];
type PackagingRow = Database["public"]["Tables"]["packaging_types"]["Row"];
type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type InventoryItemRow = Database["public"]["Tables"]["inventory_items"]["Row"];
type InventoryMovementRow =
  Database["public"]["Tables"]["inventory_movements"]["Row"];
type WarehouseIncidentRow =
  Database["public"]["Tables"]["warehouse_incidents"]["Row"];
type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];

export default async function AdminEntrepotPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_manage_warehouse",
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Entrepôt & Stocks"
        contextText="Les opérations d'entrepôt (gérées par les Administrateurs habilités) nécessitent la configuration Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const supabase = await createSupabaseServerClient();

  const [
    { data: warehouseRows },
    { data: packagingRows },
    { data: productRows },
    { data: inventoryRows },
    { data: movementRows },
    { data: incidentRows },
    { data: orderRows },
    { data: deliveryRows },
    { count: verificationPendingCount },
  ] = await Promise.all([
    supabase
      .from("warehouses")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("packaging_types")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase.from("inventory_items").select("*"),
    supabase
      .from("inventory_movements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("warehouse_incidents")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("orders")
      .select("*")
      .eq("needs_verification", false)
      .in("status", [
        "confirmed",
        "preparing",
        "ready_for_pickup",
        "delivery_failed",
        "returned_to_warehouse",
        "returned_to_merchant",
      ])
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("deliveries").select("*").limit(50),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("needs_verification", true),
  ]);

  return (
    <AppShell context={access.context} activePath="/admin/entrepot">
      {(verificationPendingCount ?? 0) > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <p>
            <strong>{verificationPendingCount}</strong> commande(s) importée(s)
            nécessite(nt) une vérification préalable (zone, coordonnées ou
            montant XAF) avant d’entrer en préparation entrepôt.
          </p>
          <Link
            href="/admin/commandes-a-verifier"
            className="rounded-xl bg-brand-forest px-3.5 py-2 font-semibold text-white hover:bg-emerald-900"
          >
            Vérifier les commandes
          </Link>
        </div>
      )}
      <AdminWarehouseView
        warehouses={(warehouseRows as WarehouseRow[] | null) ?? []}
        packagingTypes={(packagingRows as PackagingRow[] | null) ?? []}
        products={(productRows as ProductRow[] | null) ?? []}
        inventoryItems={(inventoryRows as InventoryItemRow[] | null) ?? []}
        movements={(movementRows as InventoryMovementRow[] | null) ?? []}
        incidents={(incidentRows as WarehouseIncidentRow[] | null) ?? []}
        orders={(orderRows as OrderRow[] | null) ?? []}
        deliveries={(deliveryRows as DeliveryRow[] | null) ?? []}
      />
    </AppShell>
  );
}
