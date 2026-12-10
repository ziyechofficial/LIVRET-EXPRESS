import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { requireWorkspaceAccess } from "@/lib/auth/session";
import {
  encryptIntegrationSecret,
  getConfiguredAppOrigin,
  INTEGRATION_OAUTH_STATE_COOKIE,
  sanitizeIntegrationErrorMessage,
  verifySignedOAuthState,
} from "@/lib/integrations/crypto";
import {
  exchangeShopifyCodeForAccessToken,
  verifyShopifyOAuthCallbackHmac,
} from "@/lib/integrations/shopify";
import { isShopifyConfigured } from "@/lib/supabase/config";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { SHOPIFY_SHOP_DOMAIN_REGEX } from "@/schemas/integrations";

function buildIntegrationsRedirect(
  origin: string,
  params: Record<string, string>
): NextResponse {
  const target = new URL("/commercant/integrations", origin);
  for (const [key, value] of Object.entries(params)) {
    target.searchParams.set(key, value);
  }
  const response = NextResponse.redirect(target);
  response.cookies.set(INTEGRATION_OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/integrations/shopify/callback",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const fallbackOrigin = getConfiguredAppOrigin() ?? request.nextUrl.origin;

  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(INTEGRATION_OAUTH_STATE_COOKIE)?.value;
  cookieStore.delete({
    name: INTEGRATION_OAUTH_STATE_COOKIE,
    path: "/api/integrations/shopify/callback",
  });

  if (!isShopifyConfigured()) {
    return buildIntegrationsRedirect(fallbackOrigin, {
      oauth_error: "Configuration Shopify serveur manquante.",
    });
  }

  const access = await requireWorkspaceAccess({
    allowedRoles: ["merchant_standard", "merchant_pro", "merchant_pro_max"],
    requireMerchantSubscriptionRecord: true,
  });

  if (
    access.state !== "authorized" ||
    access.context.subscription?.status !== "active" ||
    access.context.plan?.allows_integrations !== true
  ) {
    return buildIntegrationsRedirect(fallbackOrigin, {
      oauth_error:
        "Accès réservé à un commerçant approuvé avec abonnement PRO ou PRO MAX actif.",
    });
  }

  const searchParams = request.nextUrl.searchParams;
  const statePayload = verifySignedOAuthState(
    searchParams.get("state"),
    stateCookie
  );

  if (
    !statePayload ||
    statePayload.provider !== "shopify" ||
    statePayload.userId !== access.context.userId
  ) {
    return buildIntegrationsRedirect(fallbackOrigin, {
      oauth_error:
        "Jeton d'état OAuth invalide ou expiré. Veuillez relancer la connexion Shopify.",
    });
  }

  const shop = searchParams.get("shop")?.trim().toLowerCase() ?? "";
  const code = searchParams.get("code")?.trim() ?? "";

  if (
    !SHOPIFY_SHOP_DOMAIN_REGEX.test(shop) ||
    shop !== statePayload.shopDomain ||
    !code
  ) {
    return buildIntegrationsRedirect(fallbackOrigin, {
      oauth_error:
        "Domaine boutique ou code d'autorisation Shopify incohérent.",
    });
  }

  if (!verifyShopifyOAuthCallbackHmac(searchParams)) {
    return buildIntegrationsRedirect(fallbackOrigin, {
      oauth_error: "Signature HMAC du retour OAuth Shopify invalide.",
    });
  }

  const service = createSupabaseServiceClient();

  try {
    const { data: store } = await service
      .from("stores")
      .select("id, merchant_id, is_active")
      .eq("id", statePayload.storeId)
      .eq("merchant_id", access.context.userId)
      .maybeSingle();

    if (!store || !store.is_active) {
      return buildIntegrationsRedirect(fallbackOrigin, {
        oauth_error: "Boutique introuvable ou inactive.",
      });
    }

    const { data: conflict } = await service
      .from("store_integrations")
      .select("id, store_id")
      .eq("provider", "shopify")
      .eq("status", "connected")
      .ilike("shop_domain", shop)
      .maybeSingle();

    if (conflict && conflict.store_id !== statePayload.storeId) {
      return buildIntegrationsRedirect(fallbackOrigin, {
        oauth_error:
          "Ce domaine Shopify est déjà rattaché à une autre boutique.",
      });
    }

    const tokenResult = await exchangeShopifyCodeForAccessToken({
      shopDomain: shop,
      code,
    });

    const encryptedPayload = encryptIntegrationSecret(
      JSON.stringify({
        accessToken: tokenResult.accessToken,
      })
    );

    const nowIso = new Date().toISOString();
    const { data: upserted, error: upsertError } = await service
      .from("store_integrations")
      .upsert(
        {
          store_id: statePayload.storeId,
          merchant_id: access.context.userId,
          provider: "shopify",
          shop_domain: shop,
          external_store_id: shop,
          credentials_encrypted: encryptedPayload,
          webhook_secret_encrypted: null,
          granted_scopes: tokenResult.grantedScopes,
          default_confirmation_mode: statePayload.confirmationMode,
          status: "connected",
          last_error: null,
          last_synced_at: nowIso,
        } as never,
        { onConflict: "store_id,provider" }
      )
      .select("id")
      .single();

    if (upsertError || !upserted) {
      throw new Error(
        upsertError?.message ??
          "Impossible d'enregistrer l'intégration Shopify."
      );
    }

    await service.from("audit_logs").insert({
      actor_id: access.context.userId,
      actor_role: access.context.profile.role,
      action: "integration_connected",
      entity_type: "store_integrations",
      entity_id: (upserted as { id: string }).id,
      metadata: {
        provider: "shopify",
        store_id: statePayload.storeId,
        shop_domain: shop,
      },
    } as never);

    return buildIntegrationsRedirect(fallbackOrigin, {
      connected: "shopify",
      store_id: statePayload.storeId,
    });
  } catch (err) {
    const safeError = sanitizeIntegrationErrorMessage(err);
    await service
      .from("store_integrations")
      .upsert(
        {
          store_id: statePayload.storeId,
          merchant_id: access.context.userId,
          provider: "shopify",
          shop_domain: shop,
          default_confirmation_mode: statePayload.confirmationMode,
          status: "error",
          last_error: safeError,
        } as never,
        { onConflict: "store_id,provider" }
      );

    return buildIntegrationsRedirect(fallbackOrigin, {
      oauth_error: safeError,
    });
  }
}
