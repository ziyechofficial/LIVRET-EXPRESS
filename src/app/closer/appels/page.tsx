import type { Metadata } from "next";
import { CloserQueueView } from "@/components/closer/closer-queue-view";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { loadCloserWorkspaceData } from "@/lib/closer/data";

export const metadata: Metadata = {
  title: "Appels à traiter — Closer",
};

export default async function CloserAppelsPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["closer"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Appels à traiter — Closer"
        contextText="La file de confirmation Closer nécessite Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const { context } = access;
  const resolvedSearchParams = await searchParams;
  const data = await loadCloserWorkspaceData({
    userId: context.userId,
    fullName: context.profile.full_name,
    role: context.profile.role,
    canDeliver: context.profile.can_deliver,
    canClose: context.profile.can_close,
  });

  return (
    <AppShell context={context} activePath="/closer/appels">
      <CloserQueueView
        orders={data.orders}
        orderItems={data.orderItems}
        zones={data.zones}
        activeAccountingRule={data.activeAccountingRule}
        initialOrderId={resolvedSearchParams.order}
      />
    </AppShell>
  );
}
