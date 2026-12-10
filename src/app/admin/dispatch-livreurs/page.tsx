import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import {
  DispatchCouriersBoard,
  type CourierProfileSummary,
} from "@/components/admin/dispatch-couriers-board";
import { hasAdminPermission, requireWorkspaceAccess } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Dispatch Livreurs & Preuves",
};

type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type OrderItemRow = Database["public"]["Tables"]["order_items"]["Row"];
type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];
type DeliveryRow = Database["public"]["Tables"]["deliveries"]["Row"];
type FeeHistoryRow =
  Database["public"]["Tables"]["delivery_fee_history"]["Row"];
type ProofRow = Database["public"]["Tables"]["delivery_proofs"]["Row"];
type StoreSummary = Pick<
  Database["public"]["Tables"]["stores"]["Row"],
  "id" | "name" | "city" | "district"
>;

export default async function AdminDispatchLivreursPage() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["admin", "direction"],
    requiredAnyAdminPermission: [
      "can_dispatch",
      "can_approve_courier_fees",
      "can_view_delivery_proofs",
    ],
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Dispatch Livreurs & Preuves"
        contextText="L'affectation des Livreurs, l'approbation des tarifs et la consultation des preuves privées nécessitent la configuration Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const { context } = access;
  const canDispatch = hasAdminPermission(context, "can_dispatch");
  const canApproveFees = hasAdminPermission(
    context,
    "can_approve_courier_fees"
  );
  const canViewProofs = hasAdminPermission(
    context,
    "can_view_delivery_proofs"
  );

  const supabase = await createSupabaseServerClient();

  const [
    { data: readyOrderRows },
    { data: deliveryRows },
    { data: courierRows },
    { data: zoneRows },
    { data: proofRows },
    { count: verificationPendingCount },
  ] = await Promise.all([
    supabase
      .from("orders")
      .select("*")
      .eq("status", "ready_for_pickup")
      .eq("needs_verification", false)
      .order("created_at", { ascending: true }),
    supabase
      .from("deliveries")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(80),
    supabase
      .from("profiles")
      .select("id, full_name, phone, city, district")
      .or("role.eq.courier,can_deliver.eq.true")
      .eq("account_status", "approved")
      .order("full_name", { ascending: true }),
    supabase.from("geo_zones").select("*").order("city", { ascending: true }),
    canViewProofs
      ? supabase
          .from("delivery_proofs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(60)
      : Promise.resolve({ data: [] as ProofRow[] }),
    canDispatch
      ? supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("needs_verification", true)
      : Promise.resolve({ count: 0 }),
  ]);

  const readyOrders = (readyOrderRows as OrderRow[] | null) ?? [];
  const deliveries = (deliveryRows as DeliveryRow[] | null) ?? [];
  const couriers = (courierRows as CourierProfileSummary[] | null) ?? [];
  const zones = (zoneRows as GeoZoneRow[] | null) ?? [];
  const proofs = (proofRows as ProofRow[] | null) ?? [];

  const assignedOrderIds = new Set(deliveries.map((d) => d.order_id));
  const unassignedReadyOrders = readyOrders.filter(
    (o) => !assignedOrderIds.has(o.id)
  );

  const missionOrderIds = Array.from(
    new Set([
      ...deliveries.map((d) => d.order_id),
      ...proofs.map((p) => p.order_id),
    ])
  );
  const allOrderIds = Array.from(
    new Set([...unassignedReadyOrders.map((o) => o.id), ...missionOrderIds])
  );
  const storeIds = Array.from(
    new Set(unassignedReadyOrders.map((o) => o.store_id))
  );
  const deliveryIds = deliveries.map((d) => d.id);

  const [{ data: missionOrderRows }, { data: itemRows }, { data: storeRows }, { data: historyRows }] =
    await Promise.all([
      missionOrderIds.length > 0
        ? supabase.from("orders").select("*").in("id", missionOrderIds)
        : Promise.resolve({ data: [] as OrderRow[] }),
      allOrderIds.length > 0
        ? supabase.from("order_items").select("*").in("order_id", allOrderIds)
        : Promise.resolve({ data: [] as OrderItemRow[] }),
      storeIds.length > 0
        ? supabase
            .from("stores")
            .select("id, name, city, district")
            .in("id", storeIds)
        : Promise.resolve({ data: [] as StoreSummary[] }),
      deliveryIds.length > 0
        ? supabase
            .from("delivery_fee_history")
            .select("*")
            .in("delivery_id", deliveryIds)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] as FeeHistoryRow[] }),
    ]);

  return (
    <AppShell context={context} activePath="/admin/dispatch-livreurs">
      {canDispatch && (verificationPendingCount ?? 0) > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <p>
            <strong>{verificationPendingCount}</strong> commande(s) importée(s)
            en attente de vérification (zone ou montant) sont retenues hors
            du dispatch Livreur.
          </p>
          <Link
            href="/admin/commandes-a-verifier"
            className="rounded-xl bg-brand-forest px-3.5 py-2 font-semibold text-white hover:bg-emerald-900"
          >
            Ouvrir les commandes à vérifier
          </Link>
        </div>
      )}
      <DispatchCouriersBoard
        canDispatch={canDispatch}
        canApproveFees={canApproveFees}
        canViewProofs={canViewProofs}
        unassignedReadyOrders={unassignedReadyOrders}
        deliveries={deliveries}
        missionOrders={(missionOrderRows as OrderRow[] | null) ?? []}
        couriers={couriers}
        orderItems={(itemRows as OrderItemRow[] | null) ?? []}
        zones={zones}
        stores={(storeRows as StoreSummary[] | null) ?? []}
        feeHistory={(historyRows as FeeHistoryRow[] | null) ?? []}
        proofs={proofs}
      />
    </AppShell>
  );
}
