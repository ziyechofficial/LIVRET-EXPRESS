import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  isRetryableSupabaseError,
  processVerifiedOrderWebhook,
  recordWebhookOutcomeSafe,
} from "@/lib/integrations/ingest";
import {
  parseShopifyOrderWebhookPayload,
  verifyShopifyWebhookHmac,
} from "@/lib/integrations/shopify";
import { isShopifyConfigured } from "@/lib/supabase/config";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { SHOPIFY_SHOP_DOMAIN_REGEX } from "@/schemas/integrations";

function buildShopifyWebhookResponse(outcome: {
  status: "imported" | "duplicate" | "ignored" | "invalid_data" | "retryable_error";
  error?: string;
}): NextResponse {
  switch (outcome.status) {
    case "imported":
      return NextResponse.json(
        { received: true, status: "imported" },
        { status: 200 }
      );
    case "duplicate":
      return NextResponse.json(
        { received: true, status: "duplicate" },
        { status: 200 }
      );
    case "ignored":
      return NextResponse.json(
        { received: true, status: "ignored" },
        { status: 200 }
      );
    case "invalid_data":
      return NextResponse.json(
        {
          received: true,
          status: "invalid_data",
          error: outcome.error ?? "Données de commande Shopify invalides.",
        },
        { status: 422 }
      );
    case "retryable_error":
      return NextResponse.json(
        {
          received: false,
          status: "retryable_error",
          error:
            outcome.error ??
            "Erreur temporaire lors du traitement du webhook Shopify.",
        },
        { status: 503 }
      );
  }
}

export async function POST(request: NextRequest) {
  if (!isShopifyConfigured()) {
    return NextResponse.json(
      {
        received: false,
        status: "retryable_error",
        error: "Intégration Shopify non configurée côté serveur.",
      },
      { status: 503 }
    );
  }

  const rawBuffer = Buffer.from(await request.arrayBuffer());
  const hmacHeader = request.headers.get("x-shopify-hmac-sha256");

  if (!verifyShopifyWebhookHmac(rawBuffer, hmacHeader)) {
    return NextResponse.json(
      { received: false, status: "unauthorized", error: "Signature webhook Shopify invalide." },
      { status: 401 }
    );
  }

  const topic = request.headers.get("x-shopify-topic")?.trim() || "unknown";
  const shopDomain =
    request.headers.get("x-shopify-shop-domain")?.trim().toLowerCase() || "";
  const webhookIdHeader =
    request.headers.get("x-shopify-webhook-id")?.trim() ||
    request.headers.get("x-shopify-event-id")?.trim() ||
    "";

  if (!SHOPIFY_SHOP_DOMAIN_REGEX.test(shopDomain)) {
    return NextResponse.json(
      {
        received: false,
        status: "invalid_data",
        error: "En-tête X-Shopify-Shop-Domain manquant ou invalide.",
      },
      { status: 400 }
    );
  }

  let integrationRow: {
    id: string;
    store_id: string;
    merchant_id: string;
    status: string;
  } | null = null;

  try {
    const service = createSupabaseServiceClient();
    const { data: integration, error: integrationError } = await service
      .from("store_integrations")
      .select("id, store_id, merchant_id, status")
      .eq("provider", "shopify")
      .eq("status", "connected")
      .ilike("shop_domain", shopDomain)
      .maybeSingle();

    if (integrationError) {
      return NextResponse.json(
        {
          received: false,
          status: "retryable_error",
          error: isRetryableSupabaseError(integrationError)
            ? "Erreur temporaire de base de données."
            : "Impossible de vérifier l'intégration Shopify.",
        },
        { status: 503 }
      );
    }

    if (integration) {
      integrationRow = integration as {
        id: string;
        store_id: string;
        merchant_id: string;
        status: string;
      };
    }
  } catch {
    return NextResponse.json(
      {
        received: false,
        status: "retryable_error",
        error: "Erreur temporaire lors de l'accès à la base de données.",
      },
      { status: 503 }
    );
  }

  if (!integrationRow) {
    return NextResponse.json(
      { received: true, status: "ignored", reason: "unconnected_store" },
      { status: 200 }
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBuffer.toString("utf8"));
  } catch {
    return NextResponse.json(
      {
        received: false,
        status: "invalid_data",
        error: "Corps JSON webhook invalide.",
      },
      { status: 400 }
    );
  }

  const rawBodySha256 = crypto
    .createHash("sha256")
    .update(rawBuffer)
    .digest("hex");

  const fallbackEventId = `shopify:sha256:${rawBodySha256}`;
  const externalEventId = webhookIdHeader
    ? `shopify:webhook:${webhookIdHeader}`
    : fallbackEventId;

  if (topic !== "orders/create") {
    const recorded = await recordWebhookOutcomeSafe({
      integrationId: integrationRow.id,
      provider: "shopify",
      externalEventId,
      topic,
      externalOrderId: null,
      outcome: "ignored",
      errorMessage: `Sujet webhook ignoré : ${topic}`,
    });

    if (!recorded.ok) {
      return NextResponse.json(
        {
          received: false,
          status: "retryable_error",
          error: "Erreur temporaire lors de l'enregistrement de l'événement.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { received: true, status: "ignored" },
      { status: 200 }
    );
  }

  const order = parseShopifyOrderWebhookPayload(parsedBody);
  if (!order) {
    const recorded = await recordWebhookOutcomeSafe({
      integrationId: integrationRow.id,
      provider: "shopify",
      externalEventId,
      topic,
      externalOrderId: null,
      outcome: "failed",
      errorMessage: "Structure de commande Shopify inexploitable.",
    });

    if (!recorded.ok) {
      return NextResponse.json(
        {
          received: false,
          status: "retryable_error",
          error: "Erreur temporaire lors de l'enregistrement de l'échec.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        received: true,
        status: recorded.duplicateEvent ? "duplicate" : "invalid_data",
        error: recorded.duplicateEvent
          ? undefined
          : "Structure de commande Shopify inexploitable.",
      },
      { status: recorded.duplicateEvent ? 200 : 422 }
    );
  }

  if (!order.isConfirmedByProvider) {
    const recorded = await recordWebhookOutcomeSafe({
      integrationId: integrationRow.id,
      provider: "shopify",
      externalEventId,
      topic,
      externalOrderId: order.externalOrderId,
      outcome: "ignored",
      errorMessage: "Commande Shopify non confirmée ou annulée côté boutique.",
    });

    if (!recorded.ok) {
      return NextResponse.json(
        {
          received: false,
          status: "retryable_error",
          error: "Erreur temporaire lors de l'enregistrement de l'événement.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { received: true, status: "ignored" },
      { status: 200 }
    );
  }

  const outcome = await processVerifiedOrderWebhook({
    integrationId: integrationRow.id,
    provider: "shopify",
    externalEventId,
    topic,
    externalOrderId: order.externalOrderId,
    orderReference: order.orderReference,
    currency: order.currency,
    externalAmountOriginal: order.externalAmountOriginal,
    codAmountXaf: order.codAmountXaf,
    customerName: order.customerName,
    rawPhone: order.rawPhone,
    cityHints: order.cityHints,
    districtHints: order.districtHints,
    deliveryLandmark: order.deliveryLandmark,
    rawAddressText: order.rawAddressText,
    items: order.items,
  });

  return buildShopifyWebhookResponse(outcome);
}
