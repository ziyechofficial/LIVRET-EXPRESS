import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import {
  WorkspaceForbiddenView,
  WorkspaceUnconfiguredView,
} from "@/components/layout/workspace-guard-view";
import {
  MerchantIntegrationsView,
  type SafeStoreIntegrationRow,
  type SafeWebhookEventRow,
} from "@/components/merchant/merchant-integrations-view";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import { getConfiguredAppOrigin } from "@/lib/integrations/crypto";
import {
  isIntegrationsEncryptionConfigured,
  isShopifyConfigured,
  isSupabaseServiceRoleConfigured,
  isYouCanConfigured,
} from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

export const metadata: Metadata = {
  title: "Intégrations Shopify & YouCan — Commerçant",
};

type StoreRow = Database["public"]["Tables"]["stores"]["Row"];

export default async function CommercantIntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state === "unconfigured") {
    return (
      <WorkspaceUnconfiguredView
        title="Intégrations Shopify & YouCan"
        contextText="La gestion des intégrations nécessite la configuration Supabase."
      />
    );
  }

  if (access.state === "forbidden") {
    return (
      <WorkspaceForbiddenView context={access.context} reason={access.reason} />
    );
  }

  const { context } = access;
  const subscriptionActive = context.subscription?.status === "active";
  const allowsIntegrations = context.plan?.allows_integrations === true;

  if (!subscriptionActive || !allowsIntegrations) {
    return (
      <AppShell context={context} activePath="/commercant/integrations">
        <div className="mx-auto max-w-2xl rounded-3xl border border-amber-200 bg-white p-8 shadow-sm">
          <div className="flex items-start gap-3">
            <Lock className="mt-1 h-6 w-6 shrink-0 text-amber-600" />
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Intégrations réservées aux forfaits PRO et PRO MAX actifs
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                {!allowsIntegrations
                  ? "Votre forfait actuel ne donne pas accès aux intégrations Shopify et YouCan."
                  : "Votre abonnement doit être actif pour configurer ou modifier vos intégrations e-commerce."}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  href="/abonnement/paiement"
                  className="rounded-2xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
                >
                  Gérer mon abonnement
                </Link>
                <Link
                  href="/commercant"
                  className="rounded-2xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Retour au tableau de bord
                </Link>
              </div>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const resolvedParams = await searchParams;
  const connectedParam =
    typeof resolvedParams.connected === "string"
      ? resolvedParams.connected
      : null;
  const oauthErrorParam =
    typeof resolvedParams.oauth_error === "string"
      ? resolvedParams.oauth_error
      : null;
  const storeIdParam =
    typeof resolvedParams.store_id === "string" ? resolvedParams.store_id : null;

  let initialBanner: { type: "success" | "error"; message: string } | null =
    null;
  if (connectedParam === "shopify") {
    initialBanner = {
      type: "success",
      message: "Boutique Shopify connectée avec succès via OAuth.",
    };
  } else if (connectedParam === "youcan") {
    initialBanner = {
      type: "success",
      message: "Boutique YouCan connectée avec succès via OAuth.",
    };
  } else if (oauthErrorParam) {
    initialBanner = {
      type: "error",
      message: oauthErrorParam,
    };
  }

  const supabase = await createSupabaseServerClient();

  // Sélection explicite sans jamais inclure credentials_encrypted ni webhook_secret_encrypted
  const [{ data: storeRows }, { data: integrationRows }, { data: eventRows }] =
    await Promise.all([
      supabase
        .from("stores")
        .select("*")
        .eq("merchant_id", context.userId)
        .order("created_at", { ascending: true }),
      supabase
        .from("store_integrations")
        .select(
          "id, store_id, merchant_id, provider, shop_domain, external_store_id, granted_scopes, default_confirmation_mode, status, last_error, last_synced_at, created_at, updated_at"
        )
        .eq("merchant_id", context.userId)
        .in("provider", ["shopify", "youcan"]),
      supabase
        .from("integration_webhook_events")
        .select(
          "id, integration_id, store_id, merchant_id, provider, external_event_id, topic, external_order_id, order_id, status, error_message, received_at, processed_at"
        )
        .eq("merchant_id", context.userId)
        .order("received_at", { ascending: false })
        .limit(20),
    ]);

  return (
    <AppShell context={context} activePath="/commercant/integrations">
      <MerchantIntegrationsView
        stores={(storeRows as StoreRow[] | null) ?? []}
        integrations={
          (integrationRows as SafeStoreIntegrationRow[] | null) ?? []
        }
        webhookEvents={(eventRows as SafeWebhookEventRow[] | null) ?? []}
        readiness={{
          appOrigin: getConfiguredAppOrigin(),
          encryptionConfigured: isIntegrationsEncryptionConfigured(),
          serviceRoleConfigured: isSupabaseServiceRoleConfigured(),
          shopifyConfigured: isShopifyConfigured(),
          youcanConfigured: isYouCanConfigured(),
        }}
        initialBanner={initialBanner}
        initialStoreId={storeIdParam}
      />
    </AppShell>
  );
}
