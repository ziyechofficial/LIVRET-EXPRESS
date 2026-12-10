import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { MerchantStoresView } from "@/components/merchant/merchant-stores-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Mes boutiques — Commerçant",
};

type StoreRow = Database["public"]["Tables"]["stores"]["Row"];

const TERMINAL_ORDER_STATUSES = new Set([
  "delivered",
  "returned_to_merchant",
  "canceled",
  "refunded",
]);

export default async function CommercantBoutiquesPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Mes boutiques"
        contextText="La gestion de vos boutiques nécessite la configuration Supabase."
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

  const [{ data: storeRows }, { data: orderRows }] = await Promise.all([
    supabase
      .from("stores")
      .select("*")
      .eq("merchant_id", context.userId)
      .order("created_at", { ascending: true }),
    supabase
      .from("orders")
      .select("store_id, status")
      .eq("merchant_id", context.userId),
  ]);

  const activeOrdersCountByStore: Record<string, number> = {};
  for (const row of (orderRows as Array<{ store_id: string; status: string }> | null) ?? []) {
    if (!TERMINAL_ORDER_STATUSES.has(row.status)) {
      activeOrdersCountByStore[row.store_id] =
        (activeOrdersCountByStore[row.store_id] ?? 0) + 1;
    }
  }

  return (
    <AppShell context={context} activePath="/commercant/boutiques">
      <MerchantStoresView
        subscriptionActive={context.subscription?.status === "active"}
        planName={context.plan?.name ?? context.subscription?.plan_code ?? ""}
        maxStores={context.plan?.max_stores ?? null}
        stores={(storeRows as StoreRow[] | null) ?? []}
        activeOrdersCountByStore={activeOrdersCountByStore}
      />
    </AppShell>
  );
}
