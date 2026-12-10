import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import {
  DispatchClosersBoard,
  type ApprovedCloserOption,
} from "@/components/admin/dispatch-closers-board";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Dispatch Closers",
};

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type StoreSummary = Pick<
  Database["public"]["Tables"]["stores"]["Row"],
  "id" | "name" | "city" | "district"
>;

export default async function AdminDispatchPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAdminPermission: "can_dispatch",
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Dispatch des commandes Closer"
        contextText="L'attribution manuelle des commandes aux Closers approuvés nécessite la configuration Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const supabase = await createSupabaseServerClient();

  const [{ data: orderRows }, { data: closerRows }, { data: zoneRows }, { count: verificationPendingCount }] =
    await Promise.all([
      supabase
        .from("orders")
        .select("*")
        .eq("confirmation_mode", "closer")
        .eq("needs_verification", false)
        .is("closer_id", null)
        .in("status", ["new", "pending_confirmation"])
        .order("created_at", { ascending: true }),
      supabase
        .from("profiles")
        .select("id, full_name, phone, city, district")
        .or("role.eq.closer,can_close.eq.true")
        .eq("account_status", "approved")
        .order("full_name", { ascending: true }),
      supabase.from("geo_zones").select("*").order("city", { ascending: true }),
      supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("needs_verification", true),
    ]);

  const pendingOrders = (orderRows as OrderRow[] | null) ?? [];
  const closers = (closerRows as ApprovedCloserOption[] | null) ?? [];
  const zones = (zoneRows as GeoZoneRow[] | null) ?? [];

  const orderIds = pendingOrders.map((o) => o.id);
  const storeIds = Array.from(new Set(pendingOrders.map((o) => o.store_id)));

  const [{ data: itemRows }, { data: storeRows }] = await Promise.all([
    orderIds.length > 0
      ? supabase.from("order_items").select("*").in("order_id", orderIds)
      : Promise.resolve({ data: [] as OrderItemRow[] }),
    storeIds.length > 0
      ? supabase
          .from("stores")
          .select("id, name, city, district")
          .in("id", storeIds)
      : Promise.resolve({ data: [] as StoreSummary[] }),
  ]);

  return (
    <AppShell context={access.context} activePath="/admin/dispatch">
      {(verificationPendingCount ?? 0) > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <p>
            <strong>{verificationPendingCount}</strong> commande(s) importée(s)
            nécessite(nt) encore une vérification (zone, téléphone ou montant XAF)
            avant de pouvoir être attribuée(s) à un Closer.
          </p>
          <Link
            href="/admin/commandes-a-verifier"
            className="rounded-xl bg-brand-forest px-3.5 py-2 font-semibold text-white hover:bg-emerald-900"
          >
            Vérifier maintenant
          </Link>
        </div>
      )}
      <DispatchClosersBoard
        pendingOrders={pendingOrders}
        closers={closers}
        orderItems={(itemRows as OrderItemRow[] | null) ?? []}
        zones={zones}
        stores={(storeRows as StoreSummary[] | null) ?? []}
      />
    </AppShell>
  );
}
