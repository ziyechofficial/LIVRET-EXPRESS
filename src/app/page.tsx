import { redirect } from "next/navigation";
import {
  HomeLandingView,
  type PublicPlanDisplay,
} from "@/components/home/home-landing-view";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

type PlanRow = Database["public"]["Tables"]["subscription_plans"]["Row"];

const DEFAULT_PLANS: PublicPlanDisplay[] = [
  {
    code: "standard",
    name: "Standard",
    monthlyPriceXaf: 7500,
    maxStores: 1,
    allowsIntegrations: false,
    allowsInventory: false,
    allowsMultiWarehouse: false,
    allowsPackaging: false,
    notificationsLevel: "final_only",
  },
  {
    code: "pro",
    name: "PRO",
    monthlyPriceXaf: 12500,
    maxStores: 3,
    allowsIntegrations: true,
    allowsInventory: true,
    allowsMultiWarehouse: false,
    allowsPackaging: false,
    notificationsLevel: "all_movements",
  },
  {
    code: "pro_max",
    name: "PRO MAX",
    monthlyPriceXaf: 17500,
    maxStores: null,
    allowsIntegrations: true,
    allowsInventory: true,
    allowsMultiWarehouse: true,
    allowsPackaging: true,
    notificationsLevel: "all_movements",
  },
];

function firstParam(val: string | string[] | undefined): string | null {
  if (typeof val === "string") return val;
  if (Array.isArray(val) && typeof val[0] === "string") return val[0];
  return null;
}

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  if (resolvedParams) {
    const code = firstParam(resolvedParams.code);
    const tokenHash = firstParam(resolvedParams.token_hash);
    const err = firstParam(resolvedParams.error);
    const errCode = firstParam(resolvedParams.error_code);
    if (code || tokenHash || err || errCode) {
      const qs = new URLSearchParams();
      for (const key of [
        "code",
        "token_hash",
        "type",
        "next",
        "error",
        "error_code",
        "error_description",
      ]) {
        const value = firstParam(resolvedParams[key]);
        if (value) qs.set(key, value);
      }
      redirect(`/auth/callback?${qs.toString()}`);
    }
  }

  let plans: PublicPlanDisplay[] = DEFAULT_PLANS;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase
        .from("subscription_plans")
        .select("*")
        .eq("is_active", true)
        .order("monthly_price_xaf", { ascending: true });

      const rows = (data as PlanRow[] | null) ?? [];
      if (rows.length > 0) {
        plans = rows.map((row) => ({
          code: row.code,
          name: row.name,
          monthlyPriceXaf: row.monthly_price_xaf,
          maxStores: row.max_stores,
          allowsIntegrations: row.allows_integrations,
          allowsInventory: row.allows_inventory,
          allowsMultiWarehouse: row.allows_multi_warehouse,
          allowsPackaging: row.allows_packaging,
          notificationsLevel: row.notifications_level,
        }));
      }
    } catch {
      // Conserve l'affichage des formules de référence en cas d'indisponibilité temporaire
    }
  }

  return <HomeLandingView plans={plans} />;
}
