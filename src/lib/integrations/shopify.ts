import crypto from "node:crypto";
import {
  timingSafeEqualBase64,
  timingSafeEqualHex,
} from "@/lib/integrations/crypto";
import { SHOPIFY_SHOP_DOMAIN_REGEX } from "@/schemas/integrations";

export interface ShopifyParsedOrder {
  isConfirmedByProvider: boolean;
  externalOrderId: string;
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

export function getShopifyServerCredentials(): {
  apiKey: string;
  apiSecret: string;
  scopes: string;
} {
  const apiKey = process.env.SHOPIFY_API_KEY?.trim();
  const apiSecret = process.env.SHOPIFY_API_SECRET?.trim();
  const scopes = process.env.SHOPIFY_SCOPES?.trim();

  if (!apiKey || !apiSecret || !scopes) {
    throw new Error(
      "Configuration Shopify serveur incomplète (SHOPIFY_API_KEY, SHOPIFY_API_SECRET, SHOPIFY_SCOPES)."
    );
  }

  return { apiKey, apiSecret, scopes };
}

export function buildShopifyAuthorizeUrl(params: {
  shopDomain: string;
  redirectUri: string;
  state: string;
}): string {
  if (!SHOPIFY_SHOP_DOMAIN_REGEX.test(params.shopDomain)) {
    throw new Error("Domaine myshopify.com invalide.");
  }

  const { apiKey, scopes } = getShopifyServerCredentials();
  const url = new URL(`https://${params.shopDomain}/admin/oauth/authorize`);
  url.searchParams.set("client_id", apiKey);
  url.searchParams.set("scope", scopes);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  return url.toString();
}

export function verifyShopifyOAuthCallbackHmac(
  searchParams: URLSearchParams
): boolean {
  const providedHmac = searchParams.get("hmac")?.trim() ?? "";
  if (!providedHmac) {
    return false;
  }

  const { apiSecret } = getShopifyServerCredentials();

  const pairs: string[] = [];
  const entries = Array.from(searchParams.entries()).filter(
    ([key]) => key !== "hmac" && key !== "signature"
  );
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  for (const [key, value] of entries) {
    pairs.push(`${key}=${value}`);
  }

  const digest = crypto
    .createHmac("sha256", apiSecret)
    .update(pairs.join("&"), "utf8")
    .digest("hex");

  return timingSafeEqualHex(digest, providedHmac);
}

export async function exchangeShopifyCodeForAccessToken(params: {
  shopDomain: string;
  code: string;
}): Promise<{ accessToken: string; grantedScopes: string | null }> {
  if (!SHOPIFY_SHOP_DOMAIN_REGEX.test(params.shopDomain)) {
    throw new Error("Domaine Shopify invalide lors de l'échange OAuth.");
  }

  const { apiKey, apiSecret } = getShopifyServerCredentials();
  const response = await fetch(
    `https://${params.shopDomain}/admin/oauth/access_token`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: apiKey,
        client_secret: apiSecret,
        code: params.code,
      }),
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error(
      `Échec de l'échange de jeton Shopify (HTTP ${response.status}).`
    );
  }

  const json = (await response.json()) as {
    access_token?: string;
    scope?: string;
  };

  if (!json.access_token || typeof json.access_token !== "string") {
    throw new Error("Réponse OAuth Shopify sans jeton d'accès.");
  }

  return {
    accessToken: json.access_token,
    grantedScopes: typeof json.scope === "string" ? json.scope : null,
  };
}

export function verifyShopifyWebhookHmac(
  rawBody: string | Buffer,
  hmacHeader: string | null
): boolean {
  const provided = hmacHeader?.trim();
  if (!provided) {
    return false;
  }

  const apiSecret = process.env.SHOPIFY_API_SECRET?.trim();
  if (!apiSecret) {
    return false;
  }

  const expectedBase64 = crypto
    .createHmac("sha256", apiSecret)
    .update(rawBody)
    .digest("base64");

  return timingSafeEqualBase64(expectedBase64, provided);
}

export function parseShopifyOrderWebhookPayload(
  payload: unknown
): ShopifyParsedOrder | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const order = payload as Record<string, unknown>;
  if (order.id === undefined || order.id === null) {
    return null;
  }

  const externalOrderId = String(order.id).trim();
  const orderReference = String(order.name ?? order.order_number ?? order.id).trim();
  const currency = String(order.currency ?? "").trim().toUpperCase();
  const isConfirmedByProvider =
    order.confirmed !== false &&
    (order.cancelled_at === null || order.cancelled_at === undefined);

  const rawTotalNum = Number(order.total_price ?? order.current_total_price ?? NaN);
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

  const shipping =
    order.shipping_address && typeof order.shipping_address === "object"
      ? (order.shipping_address as Record<string, unknown>)
      : null;
  const billing =
    order.billing_address && typeof order.billing_address === "object"
      ? (order.billing_address as Record<string, unknown>)
      : null;
  const customer =
    order.customer && typeof order.customer === "object"
      ? (order.customer as Record<string, unknown>)
      : null;

  const fullName =
    String(
      shipping?.name ??
        billing?.name ??
        [
          shipping?.first_name ?? customer?.first_name ?? billing?.first_name ?? "",
          shipping?.last_name ?? customer?.last_name ?? billing?.last_name ?? "",
        ]
          .join(" ")
          .trim()
    ).trim() || "";

  const rawPhone =
    String(
      shipping?.phone ?? customer?.phone ?? billing?.phone ?? order.phone ?? ""
    ).trim() || null;

  const cityHints = [
    shipping?.city,
    shipping?.province,
    billing?.city,
    billing?.province,
  ]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean);

  const districtHints = [
    shipping?.address2,
    shipping?.address1,
    shipping?.city,
    billing?.address2,
    billing?.address1,
  ]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean);

  const landmarkParts = [
    shipping?.address1 ?? billing?.address1,
    shipping?.address2 ?? billing?.address2,
    shipping?.city ?? billing?.city,
  ]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean);

  const rawAddressText = [
    shipping?.address1 ?? billing?.address1,
    shipping?.address2 ?? billing?.address2,
    shipping?.city ?? billing?.city,
    shipping?.province ?? billing?.province,
    shipping?.zip ?? billing?.zip,
    shipping?.country ?? billing?.country,
  ]
    .map((v) => String(v ?? "").trim())
    .filter(Boolean)
    .join(", ");

  const rawItems = Array.isArray(order.line_items) ? order.line_items : [];
  const items = rawItems
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item) => {
      const hasRawPrice =
        item.price !== null &&
        item.price !== undefined &&
        String(item.price).trim() !== "";
      const parsedPriceNum = hasRawPrice ? Number(item.price) : NaN;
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
        product_label: String(item.title ?? item.name ?? "").trim(),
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

  return {
    isConfirmedByProvider,
    externalOrderId,
    orderReference,
    currency,
    externalAmountOriginal,
    codAmountXaf,
    customerName: fullName,
    rawPhone,
    cityHints,
    districtHints,
    deliveryLandmark: landmarkParts.join(" — "),
    rawAddressText,
    items,
  };
}
