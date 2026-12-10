import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { ZonesManagementBoard } from "@/components/admin/zones-management-board";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Zones géographiques",
};

type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];

const TERMINAL_ORDER_STATUSES = new Set([
  "delivered",
  "returned_to_merchant",
  "canceled",
  "refunded",
]);

export default async function AdminZonesPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_manage_zones",
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Zones géographiques"
        contextText="La gestion des zones de livraison nécessite la configuration Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const supabase = await createSupabaseServerClient();

  const [{ data: zoneRows }, { data: orderRows }] = await Promise.all([
    supabase
      .from("geo_zones")
      .select("*")
      .order("region", { ascending: true })
      .order("city", { ascending: true })
      .order("district", { ascending: true }),
    supabase.from("orders").select("zone_id, status"),
  ]);

  const activeOrderCountByZone: Record<string, number> = {};
  for (const row of (orderRows as Array<{ zone_id: string | null; status: string }> | null) ?? []) {
    if (row.zone_id && !TERMINAL_ORDER_STATUSES.has(row.status)) {
      activeOrderCountByZone[row.zone_id] =
        (activeOrderCountByZone[row.zone_id] ?? 0) + 1;
    }
  }

  return (
    <AppShell context={access.context} activePath="/admin/zones">
      <ZonesManagementBoard
        zones={(zoneRows as GeoZoneRow[] | null) ?? []}
        activeOrderCountByZone={activeOrderCountByZone}
      />
    </AppShell>
  );
}
