import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { DirectionTeamBoard } from "@/components/direction/direction-team-board";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { isSupabaseServiceRoleConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Équipe & Permissions — Direction",
};

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type AdminPermissionsRow =
  Database["public"]["Tables"]["admin_permissions"]["Row"];

export default async function DirectionEquipePage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Équipe & Permissions"
        contextText="La gestion des permissions Administrateur nécessite la configuration Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const supabase = await createSupabaseServerClient();

  const [{ data: internalProfiles }, { data: permissionsRows }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .eq("is_internal_account", true)
        .in("role", ["direction", "admin"])
        .order("full_name", { ascending: true }),
      supabase.from("admin_permissions").select("*"),
    ]);

  const profiles = (internalProfiles as ProfileRow[] | null) ?? [];
  const directionAccounts = profiles.filter((p) => p.role === "direction");
  const adminAccounts = profiles.filter((p) => p.role === "admin");

  return (
    <AppShell context={access.context} activePath="/direction/equipe">
      <DirectionTeamBoard
        directionAccounts={directionAccounts}
        adminAccounts={adminAccounts}
        permissionsList={
          (permissionsRows as AdminPermissionsRow[] | null) ?? []
        }
        serviceRoleConfigured={isSupabaseServiceRoleConfigured()}
      />
    </AppShell>
  );
}
