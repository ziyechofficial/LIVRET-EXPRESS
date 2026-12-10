import type { Metadata } from "next";
import { CloserDashboardView } from "@/components/closer/closer-dashboard-view";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { loadCloserWorkspaceData } from "@/lib/closer/data";

export const metadata: Metadata = {
  title: "Espace Closer",
};

export default async function CloserPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["closer"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Espace Closer"
        contextText="L'espace Closer nécessite la configuration Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const { context } = access;
  const data = await loadCloserWorkspaceData({
    userId: context.userId,
    fullName: context.profile.full_name,
    role: context.profile.role,
    canDeliver: context.profile.can_deliver,
    canClose: context.profile.can_close,
  });

  return (
    <AppShell context={context} activePath="/closer">
      <CloserDashboardView data={data} />
    </AppShell>
  );
}
