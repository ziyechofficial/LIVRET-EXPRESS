import type { Metadata } from "next";
import {
  KycReviewBoard,
  type ApplicationWithDetails,
} from "@/components/admin/kyc-review-board";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Vérification des dossiers KYC",
};

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type ApplicationRow = Database["public"]["Tables"]["partner_applications"]["Row"];
type KycDocRow = Database["public"]["Tables"]["kyc_documents"]["Row"];
type LegalAcceptanceRow = Database["public"]["Tables"]["legal_acceptances"]["Row"];

export default async function AdminKycPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_review_kyc",
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Vérification des dossiers KYC"
        contextText="La consultation et la validation des dossiers KYC par l'Administrateur ou la Direction nécessitent la connexion à Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const { context } = access;
  const supabase = await createSupabaseServerClient();

  const { data: applications } = await supabase
    .from("partner_applications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  const appRows = (applications as ApplicationRow[] | null) ?? [];
  const userIds = Array.from(new Set(appRows.map((a) => a.user_id)));
  const appIds = appRows.map((a) => a.id);

  const [{ data: applicants }, { data: docs }, { data: acceptances }] =
    userIds.length > 0
      ? await Promise.all([
          supabase.from("profiles").select("*").in("id", userIds),
          supabase
            .from("kyc_documents")
            .select("*")
            .in("application_id", appIds),
          supabase
            .from("legal_acceptances")
            .select("*")
            .in("user_id", userIds),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }];

  const profileMap = new Map(
    ((applicants as ProfileRow[] | null) ?? []).map((p) => [p.id, p])
  );
  const docsList = (docs as KycDocRow[] | null) ?? [];
  const acceptancesList = (acceptances as LegalAcceptanceRow[] | null) ?? [];

  const items: ApplicationWithDetails[] = appRows.map((app) => ({
    application: app,
    applicant: profileMap.get(app.user_id) ?? null,
    kycDocs: docsList.filter((d) => d.application_id === app.id),
    legalAcceptances: acceptancesList.filter((a) => a.user_id === app.user_id),
  }));

  return (
    <AppShell context={context} activePath="/admin/kyc">
      <KycReviewBoard reviewer={context.profile} items={items} />
    </AppShell>
  );
}
