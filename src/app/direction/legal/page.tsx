import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { DirectionLegalBoard } from "@/components/direction/direction-legal-board";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Documents légaux — Direction",
};

type LegalDocRow = Database["public"]["Tables"]["legal_documents"]["Row"];

export default async function DirectionLegalPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["direction"],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Documents légaux"
        contextText="La rédaction et la publication des CGU et de la Politique de confidentialité nécessitent Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const supabase = await createSupabaseServerClient();

  const [{ data: docRows }, { data: acceptanceRows }] = await Promise.all([
    supabase
      .from("legal_documents")
      .select("*")
      .order("published_at", { ascending: false }),
    supabase.from("legal_acceptances").select("legal_document_id"),
  ]);

  const acceptanceCounts: Record<string, number> = {};
  for (const row of (acceptanceRows as Array<{ legal_document_id: string }> | null) ?? []) {
    acceptanceCounts[row.legal_document_id] =
      (acceptanceCounts[row.legal_document_id] ?? 0) + 1;
  }

  return (
    <AppShell context={access.context} activePath="/direction/legal">
      <DirectionLegalBoard
        documents={(docRows as LegalDocRow[] | null) ?? []}
        acceptanceCounts={acceptanceCounts}
      />
    </AppShell>
  );
}
