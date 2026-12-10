import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { MerchantDashboardView } from "@/components/merchant/merchant-dashboard-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Tableau de bord Commerçant",
};

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type StoreRow = Database["public"]["Tables"]["stores"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type StoreStockRow =
  Database["public"]["Tables"]["merchant_store_stocks"]["Row"];
type InventoryItemRow = Database["public"]["Tables"]["inventory_items"]["Row"];
type NotificationRow = Database["public"]["Tables"]["notifications"]["Row"];
type StoreIntegrationRow =
  Database["public"]["Tables"]["store_integrations"]["Row"];

export default async function CommercantPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Espace Commerçant"
        contextText="L'espace Commerçant nécessite la configuration Supabase, la validation KYC et la confirmation d'abonnement."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const { context } = access;
  const sub = context.subscription!;
  const plan = context.plan;

  const allowsInventory = Boolean(plan?.allows_inventory);
  const allowsIntegrations = Boolean(plan?.allows_integrations);
  const allowsMultiWarehouse = Boolean(
    plan?.allows_multi_warehouse || plan?.allows_packaging
  );

  const supabase = await createSupabaseServerClient();

  const [
    { data: orderRows },
    { data: storeRows },
    { data: zoneRows },
    { data: productRows },
    { data: storeStockRows },
    { data: inventoryRows },
    { data: notifRows },
    { data: integrationRows },
    { count: warehousesCount },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select("*")
      .eq("merchant_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("stores")
      .select("*")
      .eq("merchant_id", context.userId)
      .eq("is_active", true)
      .order("created_at", { ascending: true }),
    supabase.from("geo_zones").select("*"),
    allowsInventory
      ? supabase
          .from("products")
          .select("*")
          .eq("merchant_id", context.userId)
          .eq("is_active", true)
          .order("name", { ascending: true })
          .limit(100)
      : Promise.resolve({ data: [] as ProductRow[] }),
    allowsInventory
      ? supabase
          .from("merchant_store_stocks")
          .select("*")
          .eq("merchant_id", context.userId)
      : Promise.resolve({ data: [] as StoreStockRow[] }),
    allowsInventory
      ? supabase.from("inventory_items").select("*")
      : Promise.resolve({ data: [] as InventoryItemRow[] }),
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(10),
    allowsIntegrations
      ? supabase
          .from("store_integrations")
          .select("*")
          .eq("merchant_id", context.userId)
      : Promise.resolve({ data: [] as StoreIntegrationRow[] }),
    allowsMultiWarehouse || allowsInventory
      ? supabase
          .from("warehouses")
          .select("id", { count: "exact", head: true })
          .eq("is_active", true)
      : Promise.resolve({ count: 0 }),
  ]);

  const orders = (orderRows as OrderRow[] | null) ?? [];
  const stores = (storeRows as StoreRow[] | null) ?? [];
  const zones = (zoneRows as GeoZoneRow[] | null) ?? [];
  const products = (productRows as ProductRow[] | null) ?? [];
  const storeStocks = (storeStockRows as StoreStockRow[] | null) ?? [];
  const inventoryItems = (inventoryRows as InventoryItemRow[] | null) ?? [];
  const notifications = (notifRows as NotificationRow[] | null) ?? [];
  const integrations = (integrationRows as StoreIntegrationRow[] | null) ?? [];

  const storeStockByProduct = new Map(
    storeStocks.map((s) => [s.product_id, s.quantity])
  );
  const stockByProduct = new Map<string, number>();
  for (const inv of inventoryItems) {
    stockByProduct.set(
      inv.product_id,
      (stockByProduct.get(inv.product_id) ?? 0) + inv.quantity_available
    );
  }
  const allProductStockRows = products.map((p) => ({
    product: p,
    storeQty: storeStockByProduct.get(p.id) ?? 0,
    warehouseAvailable: stockByProduct.get(p.id) ?? 0,
  }));
  const productStockRows = allProductStockRows.slice(0, 5);
  const totalStockUnits = allProductStockRows.reduce(
    (sum, r) => sum + r.storeQty + r.warehouseAvailable,
    0
  );
  const outOfStockCount = allProductStockRows.filter(
    (r) => r.storeQty + r.warehouseAvailable <= 0
  ).length;
  const lowStockAlertCount = allProductStockRows.filter((r) => {
    const qty = r.storeQty + r.warehouseAvailable;
    return qty > 0 && qty <= 5;
  }).length;

  return (
    <AppShell context={context} activePath="/commercant">
      <MerchantDashboardView
        merchantName={context.profile.full_name}
        subscription={sub}
        plan={plan}
        orders={orders}
        stores={stores}
        zones={zones}
        notifications={notifications}
        integrations={integrations}
        productStockRows={productStockRows}
        stockSummary={{
          totalUnits: totalStockUnits,
          outOfStockCount,
          lowStockAlertCount,
          activeWarehousesCount: warehousesCount ?? 0,
        }}
        allowsInventory={allowsInventory}
        allowsIntegrations={allowsIntegrations}
        allowsMultiWarehouse={allowsMultiWarehouse}
      />
    </AppShell>
  );
}
