import type { Metadata } from "next";
import { CloserOrdersView } from "@/components/closer/closer-orders-view";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { loadCloserWorkspaceData } from "@/lib/closer/data";

export const metadata: Metadata = {
  title: "Commandes — Espace Closer",
};

export default async function CloserCommandesPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["closer"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Commandes — Closer"
        contextText="Cette page nécessite la configuration Supabase."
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
    <AppShell context={context} activePath="/closer/commandes">
      <CloserOrdersView data={data} />
    </AppShell>
  );
}
