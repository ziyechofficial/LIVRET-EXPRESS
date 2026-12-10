"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Lock,
  Plug,
  RefreshCw,
  ShieldCheck,
  Store,
  Unplug,
} from "lucide-react";
import {
  disconnectStoreIntegrationAction,
  startShopifyOAuthAction,
  startYouCanOAuthAction,
  updateIntegrationConfirmationModeAction,
} from "@/actions/integrations";
import { formatNdjamenaDate } from "@/lib/formatters";
import type { ConfirmationMode, Database } from "@/types/database.types";

type StoreRow = Database["public"]["Tables"]["stores"]["Row"];
export type SafeStoreIntegrationRow = Omit<
  Database["public"]["Tables"]["store_integrations"]["Row"],
  never
>;
export type SafeWebhookEventRow =
  Database["public"]["Tables"]["integration_webhook_events"]["Row"];

interface ServerIntegrationReadiness {
  appOrigin: string | null;
  encryptionConfigured: boolean;
  serviceRoleConfigured: boolean;
  shopifyConfigured: boolean;
  youcanConfigured: boolean;
}

interface MerchantIntegrationsViewProps {
  stores: StoreRow[];
  integrations: SafeStoreIntegrationRow[];
  webhookEvents: SafeWebhookEventRow[];
  readiness: ServerIntegrationReadiness;
  initialBanner: {
    type: "success" | "error";
    message: string;
  } | null;
  initialStoreId: string | null;
}

function getStatusBadge(status: SafeStoreIntegrationRow["status"]) {
  switch (status) {
    case "connected":
      return {
        label: "Connectée",
        className: "bg-brand-emerald-soft text-brand-forest",
      };
    case "error":
      return {
        label: "Erreur",
        className: "bg-red-100 text-red-700",
      };
    case "paused":
      return {
        label: "En pause",
        className: "bg-amber-100 text-amber-800",
      };
    default:
      return {
        label: "Déconnectée",
        className: "bg-slate-100 text-slate-600",
      };
  }
}

function getWebhookStatusBadge(
  status: SafeWebhookEventRow["status"]
): { label: string; className: string } {
  switch (status) {
    case "imported":
      return {
        label: "Importée",
        className: "bg-brand-emerald-soft text-brand-forest",
      };
    case "duplicate_ignored":
      return {
        label: "Doublon ignoré",
        className: "bg-slate-100 text-slate-700",
      };
    case "ignored":
      return {
        label: "Ignoré",
        className: "bg-amber-50 text-amber-700",
      };
    case "failed":
      return {
        label: "Échec",
        className: "bg-red-100 text-red-700",
      };
    default:
      return {
        label: "Reçu",
        className: "bg-slate-100 text-slate-600",
      };
  }
}

export function MerchantIntegrationsView({
  stores,
  integrations,
  webhookEvents,
  readiness,
  initialBanner,
  initialStoreId,
}: MerchantIntegrationsViewProps) {
  const router = useRouter();
  const activeStores = useMemo(
    () => stores.filter((store) => store.is_active),
    [stores]
  );

  const [selectedStoreId, setSelectedStoreId] = useState<string>(() => {
    if (
      initialStoreId &&
      activeStores.some((store) => store.id === initialStoreId)
    ) {
      return initialStoreId;
    }
    return activeStores[0]?.id ?? "";
  });

  // Aucune URL boutique ni clé préremplie ou inventée
  const [shopifyDomain, setShopifyDomain] = useState(() => {
    const existing = integrations.find(
      (i) => i.store_id === selectedStoreId && i.provider === "shopify"
    );
    return existing?.shop_domain ?? "";
  });
  const [shopifyMode, setShopifyMode] = useState<ConfirmationMode | "">(() => {
    const existing = integrations.find(
      (i) => i.store_id === selectedStoreId && i.provider === "shopify"
    );
    return existing?.default_confirmation_mode ?? "";
  });

  const [youcanDomain, setYoucanDomain] = useState(() => {
    const existing = integrations.find(
      (i) => i.store_id === selectedStoreId && i.provider === "youcan"
    );
    return existing?.shop_domain ?? "";
  });
  const [youcanMode, setYoucanMode] = useState<ConfirmationMode | "">(() => {
    const existing = integrations.find(
      (i) => i.store_id === selectedStoreId && i.provider === "youcan"
    );
    return existing?.default_confirmation_mode ?? "";
  });

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(initialBanner);

  const selectedStore = activeStores.find((s) => s.id === selectedStoreId) ?? null;

  const shopifyIntegration = useMemo(
    () =>
      integrations.find(
        (i) => i.store_id === selectedStoreId && i.provider === "shopify"
      ) ?? null,
    [integrations, selectedStoreId]
  );

  const youcanIntegration = useMemo(
    () =>
      integrations.find(
        (i) => i.store_id === selectedStoreId && i.provider === "youcan"
      ) ?? null,
    [integrations, selectedStoreId]
  );

  const handleSelectStore = (nextStoreId: string) => {
    setSelectedStoreId(nextStoreId);
    setFeedback(null);
    const nextShopify = integrations.find(
      (i) => i.store_id === nextStoreId && i.provider === "shopify"
    );
    const nextYoucan = integrations.find(
      (i) => i.store_id === nextStoreId && i.provider === "youcan"
    );
    setShopifyDomain(nextShopify?.shop_domain ?? "");
    setShopifyMode(nextShopify?.default_confirmation_mode ?? "");
    setYoucanDomain(nextYoucan?.shop_domain ?? "");
    setYoucanMode(nextYoucan?.default_confirmation_mode ?? "");
  };

  const handleConnectShopify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedStoreId || !shopifyMode) {
      setFeedback({
        type: "error",
        message:
          "Sélectionnez une boutique active et le mode de confirmation avant de continuer.",
      });
      return;
    }

    setBusyKey("shopify-connect");
    setFeedback(null);

    const result = await startShopifyOAuthAction({
      storeId: selectedStoreId,
      shopDomain: shopifyDomain,
      confirmationMode: shopifyMode,
    });

    if (!result.ok || !result.authorizeUrl) {
      setBusyKey(null);
      setFeedback({
        type: "error",
        message:
          result.error ?? "Impossible de démarrer l'autorisation Shopify.",
      });
      return;
    }

    window.location.assign(result.authorizeUrl);
  };

  const handleConnectYouCan = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedStoreId || !youcanMode) {
      setFeedback({
        type: "error",
        message:
          "Sélectionnez une boutique active et le mode de confirmation avant de continuer.",
      });
      return;
    }

    setBusyKey("youcan-connect");
    setFeedback(null);

    const result = await startYouCanOAuthAction({
      storeId: selectedStoreId,
      shopDomain: youcanDomain,
      confirmationMode: youcanMode,
    });

    if (!result.ok || !result.authorizeUrl) {
      setBusyKey(null);
      setFeedback({
        type: "error",
        message:
          result.error ?? "Impossible de démarrer l'autorisation YouCan.",
      });
      return;
    }

    window.location.assign(result.authorizeUrl);
  };

  const handleSaveMode = async (
    provider: "shopify" | "youcan",
    mode: ConfirmationMode | ""
  ) => {
    if (!selectedStoreId || !mode) {
      setFeedback({
        type: "error",
        message: "Veuillez sélectionner un mode de confirmation valide.",
      });
      return;
    }

    setBusyKey(`${provider}-mode`);
    setFeedback(null);
    const result = await updateIntegrationConfirmationModeAction({
      storeId: selectedStoreId,
      provider,
      confirmationMode: mode,
    });
    setBusyKey(null);

    if (!result.ok) {
      setFeedback({
        type: "error",
        message: result.error ?? "Mise à jour impossible.",
      });
      return;
    }

    setFeedback({
      type: "success",
      message: `Mode de confirmation enregistré pour ${provider === "shopify" ? "Shopify" : "YouCan"}.`,
    });
    router.refresh();
  };

  const handleDisconnect = async (integrationId: string, providerLabel: string) => {
    setBusyKey(`disconnect-${integrationId}`);
    setFeedback(null);
    const result = await disconnectStoreIntegrationAction({ integrationId });
    setBusyKey(null);

    if (!result.ok) {
      setFeedback({
        type: "error",
        message: result.error ?? `Déconnexion ${providerLabel} impossible.`,
      });
      return;
    }

    setFeedback({
      type: "success",
      message: `Intégration ${providerLabel} déconnectée et jetons supprimés.`,
    });
    router.refresh();
  };

  const storeEvents = webhookEvents.filter(
    (evt) => !selectedStoreId || evt.store_id === selectedStoreId
  );

  const serverReadyBase =
    readiness.encryptionConfigured &&
    readiness.serviceRoleConfigured &&
    Boolean(readiness.appOrigin);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-3xl bg-gradient-to-br from-brand-forest via-emerald-900 to-slate-900 p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            <Plug className="h-3.5 w-3.5 text-brand-orange" />
            Intégrations e-commerce
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">
            Shopify &amp; YouCan
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-emerald-100">
            Synchronisez automatiquement les commandes externes de vos boutiques
            avec vérification OAuth serveur, chiffrement au repos et webhooks
            signés.
          </p>
        </div>

        <Link
          href="/commercant/boutiques"
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/25"
        >
          <Store className="h-4 w-4" />
          Gérer mes boutiques
        </Link>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          )}
          <p>{feedback.message}</p>
        </div>
      )}

      {/* État des réglages serveur */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-brand-forest" />
          <h2 className="text-base font-bold text-slate-900">
            État de la configuration serveur
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Aucune clé API, aucun secret client et aucun jeton ne sont exposés ni
          stockés dans le navigateur. Lorsqu&apos;un réglage serveur manque, la
          connexion OAuth reste bloquée sans simulation.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-100 bg-brand-surface p-3 text-xs">
            <p className="font-semibold text-slate-800">Chiffrement jetons</p>
            <p
              className={`mt-1 font-semibold ${
                readiness.encryptionConfigured
                  ? "text-brand-forest"
                  : "text-amber-700"
              }`}
            >
              {readiness.encryptionConfigured
                ? "Configuré (AES-256-GCM)"
                : "INTEGRATIONS_ENCRYPTION_KEY manquant"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-brand-surface p-3 text-xs">
            <p className="font-semibold text-slate-800">Accès service serveur</p>
            <p
              className={`mt-1 font-semibold ${
                readiness.serviceRoleConfigured && Boolean(readiness.appOrigin)
                  ? "text-brand-forest"
                  : "text-amber-700"
              }`}
            >
              {readiness.serviceRoleConfigured && Boolean(readiness.appOrigin)
                ? "Configuré"
                : "SUPABASE_SERVICE_ROLE_KEY ou NEXT_PUBLIC_APP_URL manquant"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-brand-surface p-3 text-xs">
            <p className="font-semibold text-slate-800">Application Shopify</p>
            <p
              className={`mt-1 font-semibold ${
                readiness.shopifyConfigured
                  ? "text-brand-forest"
                  : "text-amber-700"
              }`}
            >
              {readiness.shopifyConfigured
                ? "Prêt côté serveur"
                : "Non configuré (SHOPIFY_API_*)"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-brand-surface p-3 text-xs">
            <p className="font-semibold text-slate-800">Application YouCan</p>
            <p
              className={`mt-1 font-semibold ${
                readiness.youcanConfigured
                  ? "text-brand-forest"
                  : "text-amber-700"
              }`}
            >
              {readiness.youcanConfigured
                ? "Prêt côté serveur"
                : "Non configuré (YOUCAN_CLIENT_*)"}
            </p>
          </div>
        </div>
      </div>

      {/* Sélecteur de boutique */}
      {activeStores.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Store className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            Aucune boutique active disponible
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Créez ou activez d&apos;abord une boutique pour pouvoir y rattacher
            une intégration Shopify ou YouCan.
          </p>
          <Link
            href="/commercant/boutiques"
            className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
          >
            Ouvrir Mes boutiques
          </Link>
        </div>
      ) : (
        <>
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <label
              htmlFor="integration-store-select"
              className="block text-xs font-bold uppercase tracking-wide text-slate-600"
            >
              Boutique LIVRET EXPRESS à configurer
            </label>
            <select
              id="integration-store-select"
              value={selectedStoreId}
              onChange={(e) => handleSelectStore(e.target.value)}
              className="mt-2 w-full rounded-2xl border border-slate-200 bg-brand-surface px-4 py-2.5 text-sm font-semibold text-slate-900 focus:border-brand-forest focus:outline-none sm:max-w-md"
            >
              {activeStores.map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name} — {store.city} ({store.district})
                </option>
              ))}
            </select>
            {selectedStore && (
              <p className="mt-2 text-xs text-slate-500">
                Les commandes importées via les webhooks seront rattachées
                strictement à la boutique <strong>{selectedStore.name}</strong>.
              </p>
            )}
          </div>

          {/* Cartes Shopify & YouCan */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Shopify */}
            <section className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Shopify</h2>
                    <p className="mt-0.5 text-xs text-slate-600">
                      OAuth officiel Shopify &amp; webhook{" "}
                      <code>orders/create</code> signé par{" "}
                      <code>X-Shopify-Hmac-Sha256</code>.
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      getStatusBadge(shopifyIntegration?.status ?? "disconnected")
                        .className
                    }`}
                  >
                    {
                      getStatusBadge(shopifyIntegration?.status ?? "disconnected")
                        .label
                    }
                  </span>
                </div>

                {shopifyIntegration && (
                  <dl className="mt-4 grid gap-2 rounded-2xl bg-brand-surface p-3 text-xs text-slate-700">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Domaine enregistré</dt>
                      <dd className="font-semibold">
                        {shopifyIntegration.shop_domain || "Non défini"}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Dernière synchro</dt>
                      <dd>
                        {shopifyIntegration.last_synced_at
                          ? formatNdjamenaDate(shopifyIntegration.last_synced_at)
                          : "Aucune"}
                      </dd>
                    </div>
                    {shopifyIntegration.granted_scopes && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Permissions</dt>
                        <dd className="font-mono text-[11px]">
                          {shopifyIntegration.granted_scopes}
                        </dd>
                      </div>
                    )}
                    {shopifyIntegration.last_error && (
                      <div className="mt-1 rounded-xl border border-red-200 bg-red-50 p-2 text-red-800">
                        {shopifyIntegration.last_error}
                      </div>
                    )}
                  </dl>
                )}

                {!readiness.shopifyConfigured && (
                  <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div>
                      Réglages serveur Shopify manquants : configurez{" "}
                      <code>SHOPIFY_API_KEY</code>,{" "}
                      <code>SHOPIFY_API_SECRET</code>,{" "}
                      <code>SHOPIFY_SCOPES</code>,{" "}
                      <code>INTEGRATIONS_ENCRYPTION_KEY</code>,{" "}
                      <code>SUPABASE_SERVICE_ROLE_KEY</code> et{" "}
                      <code>NEXT_PUBLIC_APP_URL</code> avant d&apos;autoriser une
                      boutique.
                    </div>
                  </div>
                )}

                <form onSubmit={handleConnectShopify} className="mt-4 space-y-4">
                  <div>
                    <label
                      htmlFor="shopify-domain"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Domaine Shopify exact (.myshopify.com)
                    </label>
                    <input
                      id="shopify-domain"
                      type="text"
                      value={shopifyDomain}
                      onChange={(e) => setShopifyDomain(e.target.value)}
                      placeholder="exemple-boutique.myshopify.com"
                      disabled={shopifyIntegration?.status === "connected"}
                      className="mt-1.5 w-full rounded-2xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="shopify-confirmation-mode"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Confirmation des commandes importées
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <select
                        id="shopify-confirmation-mode"
                        value={shopifyMode}
                        onChange={(e) =>
                          setShopifyMode(
                            e.target.value as ConfirmationMode | ""
                          )
                        }
                        className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                      >
                        <option value="">
                          Choisir le mode de confirmation
                        </option>
                        <option value="merchant">
                          Confirmation par moi-même (Commerçant)
                        </option>
                        <option value="closer">
                          Confirmation par un Closer LIVRET EXPRESS
                        </option>
                      </select>
                      {shopifyIntegration && (
                        <button
                          type="button"
                          onClick={() => handleSaveMode("shopify", shopifyMode)}
                          disabled={
                            busyKey !== null ||
                            !shopifyMode ||
                            shopifyMode ===
                              shopifyIntegration.default_confirmation_mode
                          }
                          className="shrink-0 rounded-2xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Appliquer
                        </button>
                      )}
                    </div>
                  </div>

                  {readiness.appOrigin && (
                    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 text-[11px] text-slate-600">
                      <p className="font-semibold text-slate-700">
                        URL webhook Shopify à déclarer dans l&apos;app :
                      </p>
                      <code className="mt-1 block break-all font-mono text-slate-800">
                        {readiness.appOrigin}/api/integrations/shopify/webhook
                      </code>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {shopifyIntegration?.status !== "connected" ? (
                      <button
                        type="submit"
                        disabled={
                          busyKey !== null ||
                          !serverReadyBase ||
                          !readiness.shopifyConfigured ||
                          !shopifyDomain.trim() ||
                          !shopifyMode
                        }
                        className="inline-flex items-center gap-2 rounded-2xl bg-brand-forest px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busyKey === "shopify-connect" ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          <ExternalLink className="h-4 w-4" />
                        )}
                        Connecter via OAuth Shopify
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() =>
                          handleDisconnect(shopifyIntegration.id, "Shopify")
                        }
                        className="inline-flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                      >
                        <Unplug className="h-4 w-4" />
                        Déconnecter Shopify
                      </button>
                    )}

                    {shopifyIntegration &&
                      shopifyIntegration.status !== "connected" &&
                      shopifyIntegration.status !== "disconnected" && (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            handleDisconnect(shopifyIntegration.id, "Shopify")
                          }
                          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Réinitialiser
                        </button>
                      )}
                  </div>
                </form>
              </div>
            </section>

            {/* YouCan */}
            <section className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">YouCan</h2>
                    <p className="mt-0.5 text-xs text-slate-600">
                      OAuth officiel YouCan &amp; webhook{" "}
                      <code>order.created</code> signé par{" "}
                      <code>X-YOUCAN-SIGNATURE</code>.
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      getStatusBadge(youcanIntegration?.status ?? "disconnected")
                        .className
                    }`}
                  >
                    {
                      getStatusBadge(youcanIntegration?.status ?? "disconnected")
                        .label
                    }
                  </span>
                </div>

                {youcanIntegration && (
                  <dl className="mt-4 grid gap-2 rounded-2xl bg-brand-surface p-3 text-xs text-slate-700">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Boutique enregistrée</dt>
                      <dd className="font-semibold">
                        {youcanIntegration.shop_domain || "Non défini"}
                      </dd>
                    </div>
                    {youcanIntegration.external_store_id && (
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">ID boutique YouCan</dt>
                        <dd className="font-mono text-[11px]">
                          {youcanIntegration.external_store_id}
                        </dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Dernière synchro</dt>
                      <dd>
                        {youcanIntegration.last_synced_at
                          ? formatNdjamenaDate(youcanIntegration.last_synced_at)
                          : "Aucune"}
                      </dd>
                    </div>
                    {youcanIntegration.last_error && (
                      <div className="mt-1 rounded-xl border border-red-200 bg-red-50 p-2 text-red-800">
                        {youcanIntegration.last_error}
                      </div>
                    )}
                  </dl>
                )}

                {!readiness.youcanConfigured && (
                  <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                    <div>
                      Réglages serveur YouCan manquants : configurez{" "}
                      <code>YOUCAN_CLIENT_ID</code>,{" "}
                      <code>YOUCAN_CLIENT_SECRET</code>,{" "}
                      <code>YOUCAN_SCOPES</code>,{" "}
                      <code>INTEGRATIONS_ENCRYPTION_KEY</code>,{" "}
                      <code>SUPABASE_SERVICE_ROLE_KEY</code> et{" "}
                      <code>NEXT_PUBLIC_APP_URL</code> avant d&apos;autoriser une
                      boutique.
                    </div>
                  </div>
                )}

                <form onSubmit={handleConnectYouCan} className="mt-4 space-y-4">
                  <div>
                    <label
                      htmlFor="youcan-domain"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Domaine ou slug exact de votre boutique YouCan
                    </label>
                    <input
                      id="youcan-domain"
                      type="text"
                      value={youcanDomain}
                      onChange={(e) => setYoucanDomain(e.target.value)}
                      placeholder="maboutique.youcan.shop"
                      disabled={youcanIntegration?.status === "connected"}
                      className="mt-1.5 w-full rounded-2xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="youcan-confirmation-mode"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Confirmation des commandes importées
                    </label>
                    <div className="mt-1.5 flex gap-2">
                      <select
                        id="youcan-confirmation-mode"
                        value={youcanMode}
                        onChange={(e) =>
                          setYoucanMode(e.target.value as ConfirmationMode | "")
                        }
                        className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-brand-forest focus:outline-none"
                      >
                        <option value="">
                          Choisir le mode de confirmation
                        </option>
                        <option value="merchant">
                          Confirmation par moi-même (Commerçant)
                        </option>
                        <option value="closer">
                          Confirmation par un Closer LIVRET EXPRESS
                        </option>
                      </select>
                      {youcanIntegration && (
                        <button
                          type="button"
                          onClick={() => handleSaveMode("youcan", youcanMode)}
                          disabled={
                            busyKey !== null ||
                            !youcanMode ||
                            youcanMode ===
                              youcanIntegration.default_confirmation_mode
                          }
                          className="shrink-0 rounded-2xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Appliquer
                        </button>
                      )}
                    </div>
                  </div>

                  {readiness.appOrigin && (
                    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3 text-[11px] text-slate-600">
                      <p className="font-semibold text-slate-700">
                        URL webhook YouCan (REST Hook <code>order.created</code>
                        ) :
                      </p>
                      <code className="mt-1 block break-all font-mono text-slate-800">
                        {readiness.appOrigin}/api/integrations/youcan/webhook
                      </code>
                      <p className="mt-1 text-slate-500">
                        Rattachement vérifié via le champ signé{" "}
                        <code>store_id</code> du corps webhook (permission{" "}
                        <code>view-store-info</code> requise dans{" "}
                        <code>YOUCAN_SCOPES</code>).
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    {youcanIntegration?.status !== "connected" ? (
                      <button
                        type="submit"
                        disabled={
                          busyKey !== null ||
                          !serverReadyBase ||
                          !readiness.youcanConfigured ||
                          !youcanDomain.trim() ||
                          !youcanMode
                        }
                        className="inline-flex items-center gap-2 rounded-2xl bg-brand-forest px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busyKey === "youcan-connect" ? (
                          <RefreshCw className="h-4 w-4 animate-spin" />
                        ) : (
                          <ExternalLink className="h-4 w-4" />
                        )}
                        Connecter via OAuth YouCan
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() =>
                          handleDisconnect(youcanIntegration.id, "YouCan")
                        }
                        className="inline-flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                      >
                        <Unplug className="h-4 w-4" />
                        Déconnecter YouCan
                      </button>
                    )}

                    {youcanIntegration &&
                      youcanIntegration.status !== "connected" &&
                      youcanIntegration.status !== "disconnected" && (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            handleDisconnect(youcanIntegration.id, "YouCan")
                          }
                          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Réinitialiser
                        </button>
                      )}
                  </div>
                </form>
              </div>
            </section>
          </div>

          {/* Journal récent des webhooks (sans jeton ni payload sensible) */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2">
              <Link2 className="h-5 w-5 text-brand-forest" />
              <h2 className="text-base font-bold text-slate-900">
                Journal récent des webhooks reçus
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Traçabilité idempotente des réceptions Shopify &amp; YouCan pour
              cette boutique (aucun jeton ou donnée secrète conservé).
            </p>

            {storeEvents.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-brand-surface p-4 text-xs text-slate-600">
                Aucun événement webhook enregistré pour cette boutique pour le
                moment.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead>
                    <tr className="text-slate-500">
                      <th className="py-2 pr-4 font-semibold">Date</th>
                      <th className="py-2 pr-4 font-semibold">Source</th>
                      <th className="py-2 pr-4 font-semibold">Sujet</th>
                      <th className="py-2 pr-4 font-semibold">Commande ext.</th>
                      <th className="py-2 pr-4 font-semibold">Statut</th>
                      <th className="py-2 font-semibold">Détail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {storeEvents.map((evt) => {
                      const badge = getWebhookStatusBadge(evt.status);
                      return (
                        <tr key={evt.id} className="text-slate-700">
                          <td className="whitespace-nowrap py-2.5 pr-4">
                            {formatNdjamenaDate(evt.received_at)}
                          </td>
                          <td className="py-2.5 pr-4 font-semibold uppercase">
                            {evt.provider}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-[11px]">
                            {evt.topic}
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-[11px]">
                            {evt.external_order_id || "—"}
                          </td>
                          <td className="py-2.5 pr-4">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-2.5 text-slate-600">
                            {evt.error_message || (evt.order_id ? "Commande créée" : "—")}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
