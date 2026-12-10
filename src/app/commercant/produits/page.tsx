import type { Metadata } from "next";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import { MerchantProductsView } from "@/components/merchant/merchant-products-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Produits & Stocks — Commerçant",
};

type StoreRow = Database["public"]["Tables"]["stores"]["Row"];
type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type StoreStockRow =
  Database["public"]["Tables"]["merchant_store_stocks"]["Row"];
type WarehouseRow = Database["public"]["Tables"]["warehouses"]["Row"];
type InventoryItemRow = Database["public"]["Tables"]["inventory_items"]["Row"];
type InventoryMovementRow =
  Database["public"]["Tables"]["inventory_movements"]["Row"];

export default async function CommercantProduitsPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Produits & Stocks"
        contextText="La gestion de votre catalogue produits nécessite la configuration Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const { context } = access;
  const allowsInventory = Boolean(context.plan?.allows_inventory);
  const planName = context.plan?.name ?? context.subscription?.plan_code ?? "";

  let stores: StoreRow[] = [];
  let products: ProductRow[] = [];
  let storeStocks: StoreStockRow[] = [];
  let warehouses: WarehouseRow[] = [];
  let warehouseInventory: InventoryItemRow[] = [];
  let warehouseMovements: InventoryMovementRow[] = [];

  if (allowsInventory) {
    const supabase = await createSupabaseServerClient();

    const [
      { data: storeRows },
      { data: productRows },
      { data: stockRows },
      { data: warehouseRows },
      { data: invRows },
      { data: movementRows },
    ] = await Promise.all([
      supabase
        .from("stores")
        .select("*")
        .eq("merchant_id", context.userId)
        .order("created_at", { ascending: true }),
      supabase
        .from("products")
        .select("*")
        .eq("merchant_id", context.userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("merchant_store_stocks")
        .select("*")
        .eq("merchant_id", context.userId),
      supabase.from("warehouses").select("*").eq("is_active", true),
      supabase.from("inventory_items").select("*"),
      supabase
        .from("inventory_movements")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    stores = (storeRows as StoreRow[] | null) ?? [];
    products = (productRows as ProductRow[] | null) ?? [];
    storeStocks = (stockRows as StoreStockRow[] | null) ?? [];
    warehouses = (warehouseRows as WarehouseRow[] | null) ?? [];
    warehouseInventory = (invRows as InventoryItemRow[] | null) ?? [];
    warehouseMovements = (movementRows as InventoryMovementRow[] | null) ?? [];
  }

  return (
    <AppShell context={context} activePath="/commercant/produits">
      <MerchantProductsView
        subscriptionActive={context.subscription?.status === "active"}
        allowsInventory={allowsInventory}
        planName={planName}
        stores={stores}
        products={products}
        storeStocks={storeStocks}
        warehouses={warehouses}
        warehouseInventory={warehouseInventory}
        warehouseMovements={warehouseMovements}
      />
    </AppShell>
  );
}
