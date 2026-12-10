"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import {
  createSignedOAuthState,
  getConfiguredAppOrigin,
  INTEGRATION_OAUTH_STATE_COOKIE,
} from "@/lib/integrations/crypto";
import { buildShopifyAuthorizeUrl } from "@/lib/integrations/shopify";
import { buildYouCanAuthorizeUrl } from "@/lib/integrations/youcan";
import {
  isIntegrationsEncryptionConfigured,
  isShopifyConfigured,
  isYouCanConfigured,
} from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import {
  disconnectIntegrationSchema,
  startShopifyOAuthSchema,
  startYouCanOAuthSchema,
  updateIntegrationConfirmationModeSchema,
} from "@/schemas/integrations";

async function requireEligibleIntegrationsMerchant() {
  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (access.state !== "authorized") {
    return {
      ok: false as const,
      error: "Accès réservé à un commerçant approuvé.",
    };
  }

  const { context } = access;
  if (context.subscription?.status !== "active") {
    return {
      ok: false as const,
      error: "Un abonnement actif est requis pour gérer les intégrations.",
    };
  }

  if (context.plan?.allows_integrations !== true) {
    return {
      ok: false as const,
      error:
        "Les intégrations Shopify et YouCan sont réservées aux forfaits PRO et PRO MAX.",
    };
  }

  return { ok: true as const, context };
}

export async function startShopifyOAuthAction(input: {
  storeId: string;
  shopDomain: string;
  confirmationMode: "merchant" | "closer";
}): Promise<{ ok: boolean; authorizeUrl?: string; error?: string }> {
  const auth = await requireEligibleIntegrationsMerchant();
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const appOrigin = getConfiguredAppOrigin();
  if (!appOrigin || !isIntegrationsEncryptionConfigured() || !isShopifyConfigured()) {
    return {
      ok: false,
      error:
        "Les variables serveur Shopify (SHOPIFY_API_KEY, SHOPIFY_API_SECRET, SHOPIFY_SCOPES), INTEGRATIONS_ENCRYPTION_KEY, SUPABASE_SERVICE_ROLE_KEY ou NEXT_PUBLIC_APP_URL ne sont pas encore configurées.",
    };
  }

  const parsed = startShopifyOAuthSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Paramètres de connexion Shopify invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: store } = await supabase
    .from("stores")
    .select("id, merchant_id, is_active")
    .eq("id", parsed.data.storeId)
    .eq("merchant_id", auth.context.userId)
    .maybeSingle();

  if (!store || !store.is_active) {
    return {
      ok: false,
      error:
        "La boutique sélectionnée doit être active et vous appartenir.",
    };
  }

  // Vérifie qu'aucune autre boutique connectée n'utilise déjà ce domaine Shopify
  const service = createSupabaseServiceClient();
  const { data: conflictingIntegration } = await service
    .from("store_integrations")
    .select("id, store_id")
    .eq("provider", "shopify")
    .eq("status", "connected")
    .ilike("shop_domain", parsed.data.shopDomain)
    .maybeSingle();

  if (
    conflictingIntegration &&
    conflictingIntegration.store_id !== parsed.data.storeId
  ) {
    return {
      ok: false,
      error:
        "Ce domaine Shopify est déjà connecté à une autre boutique sur LIVRET EXPRESS.",
    };
  }

  const { error: modeError } = await supabase.rpc(
    "merchant_set_integration_confirmation_mode",
    {
      p_store_id: parsed.data.storeId,
      p_provider: "shopify",
      p_confirmation_mode: parsed.data.confirmationMode,
    }
  );

  if (modeError) {
    return { ok: false, error: modeError.message };
  }

  const signedState = createSignedOAuthState({
    userId: auth.context.userId,
    storeId: parsed.data.storeId,
    provider: "shopify",
    shopDomain: parsed.data.shopDomain,
    confirmationMode: parsed.data.confirmationMode,
  });

  const cookieStore = await cookies();
  cookieStore.set(INTEGRATION_OAUTH_STATE_COOKIE, signedState, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/shopify/callback",
    maxAge: 600,
  });

  const redirectUri = `${appOrigin}/api/integrations/shopify/callback`;
  const authorizeUrl = buildShopifyAuthorizeUrl({
    shopDomain: parsed.data.shopDomain,
    redirectUri,
    state: signedState,
  });

  return { ok: true, authorizeUrl };
}

export async function startYouCanOAuthAction(input: {
  storeId: string;
  shopDomain: string;
  confirmationMode: "merchant" | "closer";
}): Promise<{ ok: boolean; authorizeUrl?: string; error?: string }> {
  const auth = await requireEligibleIntegrationsMerchant();
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const appOrigin = getConfiguredAppOrigin();
  if (!appOrigin || !isIntegrationsEncryptionConfigured() || !isYouCanConfigured()) {
    return {
      ok: false,
      error:
        "Les variables serveur YouCan (YOUCAN_CLIENT_ID, YOUCAN_CLIENT_SECRET, YOUCAN_SCOPES), INTEGRATIONS_ENCRYPTION_KEY, SUPABASE_SERVICE_ROLE_KEY ou NEXT_PUBLIC_APP_URL ne sont pas encore configurées.",
    };
  }

  const parsed = startYouCanOAuthSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Paramètres de connexion YouCan invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: store } = await supabase
    .from("stores")
    .select("id, merchant_id, is_active")
    .eq("id", parsed.data.storeId)
    .eq("merchant_id", auth.context.userId)
    .maybeSingle();

  if (!store || !store.is_active) {
    return {
      ok: false,
      error:
        "La boutique sélectionnée doit être active et vous appartenir.",
    };
  }

  const service = createSupabaseServiceClient();
  const { data: conflictingIntegration } = await service
    .from("store_integrations")
    .select("id, store_id")
    .eq("provider", "youcan")
    .eq("status", "connected")
    .ilike("shop_domain", parsed.data.shopDomain)
    .maybeSingle();

  if (
    conflictingIntegration &&
    conflictingIntegration.store_id !== parsed.data.storeId
  ) {
    return {
      ok: false,
      error:
        "Cette boutique YouCan est déjà connectée à une autre boutique sur LIVRET EXPRESS.",
    };
  }

  const { error: modeError } = await supabase.rpc(
    "merchant_set_integration_confirmation_mode",
    {
      p_store_id: parsed.data.storeId,
      p_provider: "youcan",
      p_confirmation_mode: parsed.data.confirmationMode,
    }
  );

  if (modeError) {
    return { ok: false, error: modeError.message };
  }

  const signedState = createSignedOAuthState({
    userId: auth.context.userId,
    storeId: parsed.data.storeId,
    provider: "youcan",
    shopDomain: parsed.data.shopDomain,
    confirmationMode: parsed.data.confirmationMode,
  });

  const cookieStore = await cookies();
  cookieStore.set(INTEGRATION_OAUTH_STATE_COOKIE, signedState, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/youcan/callback",
    maxAge: 600,
  });

  const redirectUri = `${appOrigin}/api/integrations/youcan/callback`;
  const authorizeUrl = buildYouCanAuthorizeUrl({
    redirectUri,
    state: signedState,
  });

  return { ok: true, authorizeUrl };
}

export async function updateIntegrationConfirmationModeAction(input: {
  storeId: string;
  provider: "shopify" | "youcan";
  confirmationMode: "merchant" | "closer";
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireEligibleIntegrationsMerchant();
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = updateIntegrationConfirmationModeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Paramètres invalides.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc(
    "merchant_set_integration_confirmation_mode",
    {
      p_store_id: parsed.data.storeId,
      p_provider: parsed.data.provider,
      p_confirmation_mode: parsed.data.confirmationMode,
    }
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/commercant/integrations");
  return { ok: true };
}

export async function disconnectStoreIntegrationAction(input: {
  integrationId: string;
}): Promise<{ ok: boolean; error?: string }> {
  const auth = await requireEligibleIntegrationsMerchant();
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }

  const parsed = disconnectIntegrationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Intégration invalide.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("merchant_disconnect_store_integration", {
    p_integration_id: parsed.data.integrationId,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/commercant/integrations");
  revalidatePath("/commercant");
  return { ok: true };
}
