import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { MerchantOrdersView } from "@/components/merchant/merchant-orders-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Mes commandes — Commerçant",
};

type StoreRow = Database["public"]["Tables"]["stores"]["Row"];
type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type AccountingRuleRow = Database["public"]["Tables"]["accounting_rules"]["Row"];

export default async function CommercantCommandesPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Mes commandes"
        contextText="La création et le suivi des commandes nécessitent Supabase."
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
  const allowsInventory = Boolean(context.plan?.allows_inventory);

  const [
    { data: storeRows },
    { data: productRows },
    { data: zoneRows },
    { data: orderRows },
    { data: ruleRows },
    { data: appRows },
  ] = await Promise.all([
    supabase
      .from("stores")
      .select("*")
      .eq("merchant_id", context.userId)
      .eq("is_active", true)
      .order("created_at", { ascending: true }),
    allowsInventory
      ? supabase
          .from("products")
          .select("*")
          .eq("merchant_id", context.userId)
          .eq("is_active", true)
          .order("name", { ascending: true })
      : Promise.resolve({ data: [] as ProductRow[] }),
    supabase
      .from("geo_zones")
      .select("*")
      .eq("is_active", true)
      .order("city", { ascending: true }),
    supabase
      .from("orders")
      .select("*")
      .eq("merchant_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("accounting_rules")
      .select("*")
      .lte("effective_from", new Date().toISOString())
      .order("effective_from", { ascending: false })
      .limit(5),
    supabase
      .from("partner_applications")
      .select(
        "business_name, business_category, business_city, business_district, business_landmark"
      )
      .eq("user_id", context.userId)
      .eq("status", "approved")
      .order("submission_number", { ascending: false })
      .limit(1),
  ]);

  const orders = (orderRows as OrderRow[] | null) ?? [];
  const orderIds = orders.map((o) => o.id);
  const { data: itemRows } =
    orderIds.length > 0
      ? await supabase
          .from("order_items")
          .select("*")
          .in("order_id", orderIds)
      : { data: [] as OrderItemRow[] };

  const nowMs = Date.now();
  const activeRule =
    ((ruleRows as AccountingRuleRow[] | null) ?? []).find(
      (r) =>
        new Date(r.effective_from).getTime() <= nowMs &&
        (!r.effective_until || new Date(r.effective_until).getTime() > nowMs)
    ) ?? null;

  const approvedApp = appRows?.[0];

  return (
    <AppShell context={context} activePath="/commercant/commandes">
      <MerchantOrdersView
        subscriptionActive={context.subscription?.status === "active"}
        maxStores={context.plan?.max_stores ?? 1}
        allowsInventory={allowsInventory}
        stores={(storeRows as StoreRow[] | null) ?? []}
        products={(productRows as ProductRow[] | null) ?? []}
        zones={(zoneRows as GeoZoneRow[] | null) ?? []}
        orders={orders}
        orderItems={(itemRows as OrderItemRow[] | null) ?? []}
        activeAccountingRule={activeRule}
        storePrefill={{
          name: approvedApp?.business_name ?? "",
          category: approvedApp?.business_category ?? "",
          city: approvedApp?.business_city ?? context.profile.city ?? "N'Djamena",
          district:
            approvedApp?.business_district ?? context.profile.district ?? "",
          landmark: approvedApp?.business_landmark ?? "",
          phone: context.profile.phone,
        }}
      />
    </AppShell>
  );
}
