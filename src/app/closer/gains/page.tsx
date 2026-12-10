import type { Metadata } from "next";
import { CloserGainsView } from "@/components/closer/closer-gains-view";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { loadCloserWorkspaceData } from "@/lib/closer/data";

export const metadata: Metadata = {
  title: "Mes gains — Espace Closer",
};

export default async function CloserGainsPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["closer"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Mes gains — Closer"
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
    <AppShell context={context} activePath="/closer/gains">
      <CloserGainsView data={data} />
    </AppShell>
  );
}
