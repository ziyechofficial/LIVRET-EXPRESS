import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { ImportedOrdersVerificationBoard } from "@/components/admin/imported-orders-verification-board";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Commandes importées à vérifier",
};

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type StoreSummary = Pick<
  Database["public"]["Tables"]["stores"]["Row"],
  "id" | "name" | "city" | "district"
>;

export default async function AdminCommandesAVerifierPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAnyAdminPermission: ["can_dispatch", "can_manage_warehouse"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Commandes importées à vérifier"
        contextText="La vérification des commandes importées depuis Shopify ou YouCan nécessite la configuration Supabase."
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
    { data: pendingRows },
    { data: verifiedRows },
    { data: zoneRows },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select("*")
      .eq("needs_verification", true)
      .in("source", ["shopify", "youcan"])
      .order("created_at", { ascending: true }),
    supabase
      .from("orders")
      .select("*")
      .eq("needs_verification", false)
      .not("verified_at", "is", null)
      .in("source", ["shopify", "youcan"])
      .order("verified_at", { ascending: false })
      .limit(15),
    supabase
      .from("geo_zones")
      .select("*")
      .eq("is_active", true)
      .order("region", { ascending: true })
      .order("city", { ascending: true })
      .order("district", { ascending: true }),
  ]);

  const pendingOrders = (pendingRows as OrderRow[] | null) ?? [];
  const recentlyVerifiedOrders = (verifiedRows as OrderRow[] | null) ?? [];
  const activeZones = (zoneRows as GeoZoneRow[] | null) ?? [];

  const pendingIds = pendingOrders.map((o) => o.id);
  const storeIds = Array.from(
    new Set([
      ...pendingOrders.map((o) => o.store_id),
      ...recentlyVerifiedOrders.map((o) => o.store_id),
    ])
  );

  const [{ data: itemRows }, { data: storeRows }] = await Promise.all([
    pendingIds.length > 0
      ? supabase.from("order_items").select("*").in("order_id", pendingIds)
      : Promise.resolve({ data: [] as OrderItemRow[] }),
    storeIds.length > 0
      ? supabase
          .from("stores")
          .select("id, name, city, district")
          .in("id", storeIds)
      : Promise.resolve({ data: [] as StoreSummary[] }),
  ]);

  return (
    <AppShell context={access.context} activePath="/admin/commandes-a-verifier">
      <ImportedOrdersVerificationBoard
        pendingOrders={pendingOrders}
        recentlyVerifiedOrders={recentlyVerifiedOrders}
        orderItems={(itemRows as OrderItemRow[] | null) ?? []}
        activeZones={activeZones}
        stores={(storeRows as StoreSummary[] | null) ?? []}
      />
    </AppShell>
  );
}
