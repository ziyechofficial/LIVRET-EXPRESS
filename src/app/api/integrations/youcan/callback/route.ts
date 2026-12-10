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
  exchangeYouCanCodeForToken,
  fetchYouCanPrimaryStoreInfo,
} from "@/lib/integrations/youcan";
import { isYouCanConfigured } from "@/lib/supabase/config";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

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
    path: "/api/integrations/youcan/callback",
    maxAge: 0,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const appOrigin = getConfiguredAppOrigin();
  const redirectOrigin = appOrigin ?? request.nextUrl.origin;

  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(INTEGRATION_OAUTH_STATE_COOKIE)?.value;
  cookieStore.delete({
    name: INTEGRATION_OAUTH_STATE_COOKIE,
    path: "/api/integrations/youcan/callback",
  });

  if (!appOrigin || !isYouCanConfigured()) {
    return buildIntegrationsRedirect(redirectOrigin, {
      oauth_error: "Configuration YouCan serveur manquante.",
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
    return buildIntegrationsRedirect(redirectOrigin, {
      oauth_error:
        "Accès réservé à un commerçant approuvé avec abonnement PRO ou PRO MAX actif.",
    });
  }

  const searchParams = request.nextUrl.searchParams;
  const oauthDenied = searchParams.get("error")?.trim();
  if (oauthDenied) {
    return buildIntegrationsRedirect(redirectOrigin, {
      oauth_error: sanitizeIntegrationErrorMessage(
        searchParams.get("error_description") ||
          "Autorisation YouCan refusée ou annulée."
      ),
    });
  }

  const statePayload = verifySignedOAuthState(
    searchParams.get("state"),
    stateCookie
  );

  if (
    !statePayload ||
    statePayload.provider !== "youcan" ||
    statePayload.userId !== access.context.userId
  ) {
    return buildIntegrationsRedirect(redirectOrigin, {
      oauth_error:
        "Jeton d'état OAuth invalide ou expiré. Veuillez relancer la connexion YouCan.",
    });
  }

  const code = searchParams.get("code")?.trim() ?? "";
  if (!code) {
    return buildIntegrationsRedirect(redirectOrigin, {
      oauth_error: "Code d'autorisation YouCan manquant.",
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
      return buildIntegrationsRedirect(redirectOrigin, {
        oauth_error: "Boutique introuvable ou inactive.",
      });
    }

    const redirectUri = `${appOrigin}/api/integrations/youcan/callback`;
    const tokenResult = await exchangeYouCanCodeForToken({
      code,
      redirectUri,
    });

    const storeInfo = await fetchYouCanPrimaryStoreInfo(
      tokenResult.accessToken,
      statePayload.shopDomain
    );
    const resolvedDomain = storeInfo.domain ?? statePayload.shopDomain;
    const resolvedExternalStoreId = storeInfo.externalStoreId;

    if (!resolvedExternalStoreId) {
      return buildIntegrationsRedirect(redirectOrigin, {
        oauth_error:
          storeInfo.error ??
          "Impossible d'obtenir l'identifiant de boutique YouCan (store_id). Assurez-vous que view-store-info est configuré dans YOUCAN_SCOPES.",
      });
    }

    if (resolvedExternalStoreId) {
      const { data: conflictExt } = await service
        .from("store_integrations")
        .select("id, store_id")
        .eq("provider", "youcan")
        .eq("status", "connected")
        .eq("external_store_id", resolvedExternalStoreId)
        .maybeSingle();

      if (conflictExt && conflictExt.store_id !== statePayload.storeId) {
        return buildIntegrationsRedirect(redirectOrigin, {
          oauth_error:
            "Cette boutique YouCan est déjà connectée à une autre boutique sur LIVRET EXPRESS.",
        });
      }
    }

    const { data: conflictDomain } = await service
      .from("store_integrations")
      .select("id, store_id")
      .eq("provider", "youcan")
      .eq("status", "connected")
      .ilike("shop_domain", resolvedDomain)
      .maybeSingle();

    if (conflictDomain && conflictDomain.store_id !== statePayload.storeId) {
      return buildIntegrationsRedirect(redirectOrigin, {
        oauth_error:
          "Ce domaine YouCan est déjà connecté à une autre boutique sur LIVRET EXPRESS.",
      });
    }

    const encryptedPayload = encryptIntegrationSecret(
      JSON.stringify({
        accessToken: tokenResult.accessToken,
        refreshToken: tokenResult.refreshToken,
      })
    );

    const nowIso = new Date().toISOString();
    const { data: upserted, error: upsertError } = await service
      .from("store_integrations")
      .upsert(
        {
          store_id: statePayload.storeId,
          merchant_id: access.context.userId,
          provider: "youcan",
          shop_domain: resolvedDomain,
          external_store_id: resolvedExternalStoreId,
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
          "Impossible d'enregistrer l'intégration YouCan."
      );
    }

    await service.from("audit_logs").insert({
      actor_id: access.context.userId,
      actor_role: access.context.profile.role,
      action: "integration_connected",
      entity_type: "store_integrations",
      entity_id: (upserted as { id: string }).id,
      metadata: {
        provider: "youcan",
        store_id: statePayload.storeId,
        shop_domain: resolvedDomain,
      },
    } as never);

    return buildIntegrationsRedirect(redirectOrigin, {
      connected: "youcan",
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
          provider: "youcan",
          shop_domain: statePayload.shopDomain,
          default_confirmation_mode: statePayload.confirmationMode,
          status: "error",
          last_error: safeError,
        } as never,
        { onConflict: "store_id,provider" }
      );

    return buildIntegrationsRedirect(redirectOrigin, {
      oauth_error: safeError,
    });
  }
}
