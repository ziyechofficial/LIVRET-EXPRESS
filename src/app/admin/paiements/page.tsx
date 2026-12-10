import type { Metadata } from "next";
import {
  PaymentVerificationBoard,
  type PaymentReviewItem,
} from "@/components/admin/payment-verification-board";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Vérification des paiements d'abonnements",
};

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];
type PaymentRow = Database["public"]["Tables"]["subscription_payments"]["Row"];
type SubscriptionRow = Database["public"]["Tables"]["subscriptions"]["Row"];
type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];

export default async function AdminPaiementsPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_verify_local_payments",
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Vérification des paiements d'abonnements"
        contextText="La vérification des paiements locaux d'abonnement par la Direction ou un Administrateur habilité nécessite Supabase."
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

  const [{ data: paymentRows }, { data: planRows }] = await Promise.all([
    supabase
      .from("subscription_payments")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("subscription_plans").select("*"),
  ]);

  const payments = (paymentRows as PaymentRow[] | null) ?? [];
  const plans = (planRows as PlanRow[] | null) ?? [];

  const merchantIds = Array.from(new Set(payments.map((p) => p.merchant_id)));
  const subIds = Array.from(new Set(payments.map((p) => p.subscription_id)));

  const [{ data: merchantRows }, { data: subRows }] =
    payments.length > 0
      ? await Promise.all([
          supabase.from("profiles").select("*").in("id", merchantIds),
          supabase.from("subscriptions").select("*").in("id", subIds),
        ])
      : [{ data: [] }, { data: [] }];

  const merchantMap = new Map(
    ((merchantRows as ProfileRow[] | null) ?? []).map((m) => [m.id, m])
  );
  const subMap = new Map(
    ((subRows as SubscriptionRow[] | null) ?? []).map((s) => [s.id, s])
  );
  const planMap = new Map(plans.map((p) => [p.code, p]));

  const items: PaymentReviewItem[] = payments.map((payment) => ({
    payment,
    merchant: merchantMap.get(payment.merchant_id) ?? null,
    subscription: subMap.get(payment.subscription_id) ?? null,
    plan: planMap.get(payment.plan_code) ?? null,
  }));

  return (
    <AppShell context={context} activePath="/admin/paiements">
      <PaymentVerificationBoard verifier={context.profile} items={items} />
    </AppShell>
  );
}
