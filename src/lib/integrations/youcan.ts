import crypto from "node:crypto";
import { timingSafeEqualHex } from "@/lib/integrations/crypto";

export interface YouCanParsedOrder {
  isConfirmedByProvider: boolean;
  eventName: string;
  externalOrderId: string;
  externalStoreId: string | null;
  storeDomain: string | null;
  orderReference: string;
  currency: string;
  externalAmountOriginal: number | null;
  codAmountXaf: number | null;
  customerName: string;
  rawPhone: string | null;
  cityHints: string[];
  districtHints: string[];
  deliveryLandmark: string;
  rawAddressText: string;
  items: Array<{
    product_label: string;
    quantity: number;
    unit_price_xaf: number | null;
    external_unit_price_original: number | null;
    external_currency: string | null;
  }>;
}

export function getYouCanServerCredentials(): {
  clientId: string;
  clientSecret: string;
  scopes: string[];
} {
  const clientId = process.env.YOUCAN_CLIENT_ID?.trim();
  const clientSecret = process.env.YOUCAN_CLIENT_SECRET?.trim();
  const rawScopes = process.env.YOUCAN_SCOPES?.trim();

  if (!clientId || !clientSecret || !rawScopes) {
    throw new Error(
      "Configuration YouCan serveur incomplète (YOUCAN_CLIENT_ID, YOUCAN_CLIENT_SECRET, YOUCAN_SCOPES)."
    );
  }

  const scopes = rawScopes
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (scopes.length === 0) {
    throw new Error("YOUCAN_SCOPES ne contient aucune permission valide.");
  }

  return { clientId, clientSecret, scopes };
}

export function buildYouCanAuthorizeUrl(params: {
  redirectUri: string;
  state: string;
}): string {
  const { clientId, scopes } = getYouCanServerCredentials();
  const url = new URL("https://seller-area.youcan.shop/admin/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", params.state);

  for (const scope of scopes) {
    url.searchParams.append("scope[]", scope);
  }

  return url.toString();
}

export async function exchangeYouCanCodeForToken(params: {
  code: string;
  redirectUri: string;
}): Promise<{
  accessToken: string;
  refreshToken: string | null;
  grantedScopes: string | null;
}> {
  const { clientId, clientSecret, scopes } = getYouCanServerCredentials();

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: params.redirectUri,
    code: params.code,
  });

  const response = await fetch("https://api.youcan.shop/oauth/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: body.toString(),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Échec de l'échange de jeton YouCan (HTTP ${response.status}).`
    );
  }

  const json = (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
  };

  if (!json.access_token || typeof json.access_token !== "string") {
    throw new Error("Réponse OAuth YouCan sans jeton d'accès.");
  }

  return {
    accessToken: json.access_token,
    refreshToken:
      typeof json.refresh_token === "string" ? json.refresh_token : null,
    grantedScopes:
      typeof json.scope === "string" ? json.scope : scopes.join(" "),
  };
}

export async function fetchYouCanPrimaryStoreInfo(
  accessToken: string,
  expectedShopDomain?: string
): Promise<{
  externalStoreId: string | null;
  domain: string | null;
  error?: string;
}> {
  try {
    const response = await fetch("https://api.youcan.shop/stores", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        externalStoreId: null,
        domain: null,
        error: `Impossible de récupérer l'identifiant de boutique YouCan via /stores (HTTP ${response.status}). Vérifiez la permission view-store-info dans YOUCAN_SCOPES et connectez un compte vendeur.`,
      };
    }

    const payload = (await response.json()) as
      | Array<Record<string, unknown>>
      | {
          stores?: Array<Record<string, unknown>>;
          data?: Array<Record<string, unknown>>;
        };

    const list = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.stores)
        ? payload.stores
        : Array.isArray(payload?.data)
          ? payload.data
          : [];

    if (list.length === 0) {
      return {
        externalStoreId: null,
        domain: null,
        error: "Aucune boutique YouCan trouvée sur ce compte vendeur.",
      };
    }

    const normalizeDomain = (raw: unknown): string | null => {
      if (typeof raw !== "string" || !raw.trim()) {
        return null;
      }
      return raw
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/\/+.*$/, "");
    };

    const expectedNormalized = normalizeDomain(expectedShopDomain);
    let selected: Record<string, unknown> | undefined;

    if (expectedNormalized) {
      selected = list.find((item) => {
        const d = normalizeDomain(item.domain);
        const s = normalizeDomain(item.slug);
        const u = normalizeDomain(item.url);
        return (
          d === expectedNormalized ||
          u === expectedNormalized ||
          s === expectedNormalized ||
          (s !== null &&
            (expectedNormalized === `${s}.youcan.shop` ||
              expectedNormalized === `${s}.youcan.store`))
        );
      });
    }

    if (!selected && list.length === 1) {
      selected = list[0];
    }

    if (!selected) {
      return {
        externalStoreId: null,
        domain: null,
        error:
          "Plusieurs boutiques YouCan sont associées à ce compte : saisissez le domaine exact de la boutique à connecter.",
      };
    }

    const externalStoreId =
      selected.id !== undefined && selected.id !== null
        ? String(selected.id).trim()
        : null;
    const domain =
      normalizeDomain(selected.domain ?? selected.slug ?? selected.url) ?? null;

    if (!externalStoreId) {
      return {
        externalStoreId: null,
        domain,
        error: "Identifiant de boutique YouCan absent dans la réponse /stores.",
      };
    }

    return { externalStoreId, domain };
  } catch {
    return {
      externalStoreId: null,
      domain: null,
      error: "Erreur réseau lors de la lecture de la boutique YouCan.",
    };
  }
}

export function verifyYouCanWebhookSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null
): boolean {
  const provided = signatureHeader?.trim();
  if (!provided) {
    return false;
  }

  const clientSecret = process.env.YOUCAN_CLIENT_SECRET?.trim();
  if (!clientSecret) {
    return false;
  }

  const expectedHex = crypto
    .createHmac("sha256", clientSecret)
    .update(rawBody)
    .digest("hex");

  return timingSafeEqualHex(expectedHex, provided);
}

export function extractYouCanSignedStoreIdentity(payload: unknown): {
  externalStoreId: string | null;
  storeDomain: string | null;
} {
  if (!payload || typeof payload !== "object") {
    return { externalStoreId: null, storeDomain: null };
  }

  const envelope = payload as Record<string, unknown>;
  const data =
    envelope.data && typeof envelope.data === "object"
      ? (envelope.data as Record<string, unknown>)
      : null;

  const storeObj =
    data?.store && typeof data.store === "object"
      ? (data.store as Record<string, unknown>)
      : envelope.store && typeof envelope.store === "object"
        ? (envelope.store as Record<string, unknown>)
        : null;

  const rawStoreId =
    data?.store_id ?? storeObj?.id ?? envelope.store_id ?? null;

  const externalStoreId =
    rawStoreId !== undefined && rawStoreId !== null && String(rawStoreId).trim()
      ? String(rawStoreId).trim()
      : null;

  const rawDomain = storeObj?.domain ?? storeObj?.slug ?? null;
  const storeDomain =
    typeof rawDomain === "string" && rawDomain.trim()
      ? rawDomain
          .trim()
          .toLowerCase()
          .replace(/^https?:\/\//, "")
          .replace(/\/+.*$/, "")
      : null;

  return { externalStoreId, storeDomain };
}

export function parseYouCanOrderWebhookPayload(
  payload: unknown
): YouCanParsedOrder | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const envelope = payload as Record<string, unknown>;
  const eventName = String(envelope.event_name ?? "").trim();
  const data =
    envelope.data && typeof envelope.data === "object"
      ? (envelope.data as Record<string, unknown>)
      : null;

  if (!eventName || !data || data.id === undefined || data.id === null) {
    return null;
  }

  const externalOrderId = String(data.id).trim();
  const orderReference = String(data.ref ?? data.id).trim();
  const currency = String(data.currency ?? "").trim().toUpperCase();
  const rawStatus = String(data.status ?? "").trim().toLowerCase();
  const isConfirmedByProvider =
    data.confirmed !== false &&
    !data.cancelled_at &&
    !data.canceled_at &&
    !["cancelled", "canceled", "rejected", "draft", "abandoned"].includes(
      rawStatus
    );

  const rawTotalNum = Number(data.total ?? NaN);
  const externalAmountOriginal =
    Number.isFinite(rawTotalNum) && rawTotalNum >= 0
      ? Math.round(rawTotalNum * 100) / 100
      : null;

  const codAmountXaf =
    currency === "XAF" &&
    externalAmountOriginal !== null &&
    Math.abs(externalAmountOriginal - Math.round(externalAmountOriginal)) === 0
      ? Math.round(externalAmountOriginal)
      : null;

  const customer =
    data.customer && typeof data.customer === "object"
      ? (data.customer as Record<string, unknown>)
      : null;
  const shipping =
    data.shipping && typeof data.shipping === "object"
      ? (data.shipping as Record<string, unknown>)
      : null;
  const shippingAddress =
    shipping?.address && typeof shipping.address === "object"
      ? (shipping.address as Record<string, unknown>)
      : shipping;

  const customerName =
    String(
      shippingAddress?.full_name ??
        shippingAddress?.name ??
        customer?.full_name ??
        customer?.name ??
        [
          customer?.first_name ?? shippingAddress?.first_name ?? "",
          customer?.last_name ?? shippingAddress?.last_name ?? "",
        ]
          .join(" ")
          .trim()
    ).trim() || "";

  const rawPhone =
    String(
      shippingAddress?.phone ?? customer?.phone ?? data.phone ?? ""
    ).trim() || null;

  const cityHints = [
    shippingAddress?.city,
    shippingAddress?.state,
    shippingAddress?.region,
    customer?.city,
  ]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean);

  const districtHints = [
    shippingAddress?.address_2,
    shippingAddress?.address2,
    shippingAddress?.address_1,
    shippingAddress?.address1,
    shippingAddress?.street,
    shippingAddress?.city,
  ]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean);

  const landmarkParts = [
    shippingAddress?.address_1 ?? shippingAddress?.address1 ?? shippingAddress?.street,
    shippingAddress?.address_2 ?? shippingAddress?.address2,
    shippingAddress?.city,
  ]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean);

  const rawAddressText = [
    shippingAddress?.address_1 ?? shippingAddress?.address1 ?? shippingAddress?.street,
    shippingAddress?.address_2 ?? shippingAddress?.address2,
    shippingAddress?.city ?? customer?.city,
    shippingAddress?.state ?? shippingAddress?.region,
    shippingAddress?.country,
  ]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean)
    .join(", ");

  const rawItems = Array.isArray(data.items)
    ? data.items
    : Array.isArray(data.variants)
      ? data.variants
      : [];

  const items = rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => {
      const variant =
        item.variant && typeof item.variant === "object"
          ? (item.variant as Record<string, unknown>)
          : null;
      const product =
        variant?.product && typeof variant.product === "object"
          ? (variant.product as Record<string, unknown>)
          : null;
      const label = String(
        item.name ?? item.title ?? product?.name ?? variant?.name ?? ""
      ).trim();
      const rawPriceValue = item.price ?? variant?.price ?? null;
      const hasRawPrice =
        rawPriceValue !== null &&
        rawPriceValue !== undefined &&
        String(rawPriceValue).trim() !== "";
      const parsedPriceNum = hasRawPrice ? Number(rawPriceValue) : NaN;
      const externalUnitPriceOriginal =
        Number.isFinite(parsedPriceNum) && parsedPriceNum >= 0
          ? Math.round(parsedPriceNum * 100) / 100
          : null;
      const unitPriceXaf =
        currency === "XAF" &&
        externalUnitPriceOriginal !== null &&
        Math.abs(
          externalUnitPriceOriginal - Math.round(externalUnitPriceOriginal)
        ) === 0
          ? Math.round(externalUnitPriceOriginal)
          : null;

      return {
        product_label: label,
        quantity: Math.round(Number(item.quantity ?? 0)),
        unit_price_xaf: unitPriceXaf,
        external_unit_price_original: externalUnitPriceOriginal,
        external_currency: currency || null,
      };
    })
    .filter(
      (item) =>
        item.product_label.length > 0 &&
        Number.isFinite(item.quantity) &&
        item.quantity > 0
    );

  const storeObj =
    data.store && typeof data.store === "object"
      ? (data.store as Record<string, unknown>)
      : null;

  const externalStoreId =
    data.store_id !== undefined && data.store_id !== null
      ? String(data.store_id).trim()
      : storeObj?.id !== undefined && storeObj?.id !== null
        ? String(storeObj.id).trim()
        : null;

  const storeDomain =
    typeof storeObj?.domain === "string" && storeObj.domain.trim()
      ? storeObj.domain
          .trim()
          .toLowerCase()
          .replace(/^https?:\/\//, "")
          .replace(/\/+.*$/, "")
      : null;

  return {
    isConfirmedByProvider,
    eventName,
    externalOrderId,
    externalStoreId,
    storeDomain,
    orderReference,
    currency,
    externalAmountOriginal,
    codAmountXaf,
    customerName,
    rawPhone,
    cityHints,
    districtHints,
    deliveryLandmark: landmarkParts.join(" — "),
    rawAddressText,
    items,
  };
}
