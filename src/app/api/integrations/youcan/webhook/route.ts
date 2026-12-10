import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  isRetryableSupabaseError,
  processVerifiedOrderWebhook,
  recordWebhookOutcomeSafe,
} from "@/lib/integrations/ingest";
import {
  extractYouCanSignedStoreIdentity,
  parseYouCanOrderWebhookPayload,
  verifyYouCanWebhookSignature,
} from "@/lib/integrations/youcan";
import { isYouCanConfigured } from "@/lib/supabase/config";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

function buildYouCanWebhookResponse(outcome: {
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
          error: outcome.error ?? "Données de commande YouCan invalides.",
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
            "Erreur temporaire lors du traitement du webhook YouCan.",
        },
        { status: 503 }
      );
  }
}

export async function POST(request: NextRequest) {
  if (!isYouCanConfigured()) {
    return NextResponse.json(
      {
        received: false,
        status: "retryable_error",
        error: "Intégration YouCan non configurée côté serveur.",
      },
      { status: 503 }
    );
  }

  // 1. Vérification stricte de la signature sur le corps brut avant tout parsing JSON
  const rawBuffer = Buffer.from(await request.arrayBuffer());
  const signatureHeader = request.headers.get("x-youcan-signature");

  if (!verifyYouCanWebhookSignature(rawBuffer, signatureHeader)) {
    return NextResponse.json(
      {
        received: false,
        status: "unauthorized",
        error: "Signature webhook YouCan invalide.",
      },
      { status: 401 }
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

  const envelope =
    parsedBody && typeof parsedBody === "object"
      ? (parsedBody as Record<string, unknown>)
      : null;

  const eventHeader = request.headers.get("x-youcan-event")?.trim() || "";
  const bodyEventName = String(envelope?.event_name ?? "").trim();
  if (eventHeader && bodyEventName && eventHeader !== bodyEventName) {
    return NextResponse.json(
      {
        received: false,
        status: "invalid_data",
        error: "Incohérence entre l'en-tête X-YOUCAN-EVENT et event_name.",
      },
      { status: 400 }
    );
  }
  const eventName = bodyEventName || eventHeader;

  // 2. Identifiant de boutique issu exclusivement du corps signé (jamais d'un store_id d'URL non signé)
  const signedStore = extractYouCanSignedStoreIdentity(parsedBody);
  if (!signedStore.externalStoreId) {
    return NextResponse.json(
      {
        received: false,
        status: "invalid_data",
        error:
          "Identifiant de boutique YouCan (store_id) manquant dans le corps signé du webhook.",
      },
      { status: 422 }
    );
  }

  let integrationRow: {
    id: string;
    store_id: string;
    merchant_id: string;
    external_store_id: string | null;
    shop_domain: string | null;
    status: string;
  } | null = null;

  try {
    const service = createSupabaseServiceClient();
    const { data: integration, error: integrationError } = await service
      .from("store_integrations")
      .select("id, store_id, merchant_id, external_store_id, shop_domain, status")
      .eq("provider", "youcan")
      .eq("status", "connected")
      .eq("external_store_id", signedStore.externalStoreId)
      .maybeSingle();

    if (integrationError) {
      return NextResponse.json(
        {
          received: false,
          status: "retryable_error",
          error: isRetryableSupabaseError(integrationError)
            ? "Erreur temporaire de base de données."
            : "Impossible de vérifier l'intégration YouCan.",
        },
        { status: 503 }
      );
    }

    if (integration) {
      integrationRow = integration as {
        id: string;
        store_id: string;
        merchant_id: string;
        external_store_id: string | null;
        shop_domain: string | null;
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

  // Aucune correspondance ou boutique déconnectée : ne jamais associer à une autre intégration ni utiliser l'URL
  if (
    !integrationRow ||
    integrationRow.external_store_id !== signedStore.externalStoreId
  ) {
    return NextResponse.json(
      {
        received: true,
        status: "ignored",
        reason: "unmatched_or_disconnected_store",
      },
      { status: 200 }
    );
  }

  // Si un paramètre d'URL ?store_id= hérité est présent, il ne sert jamais à choisir l'intégration
  // et tout désaccord avec la boutique liée au store_id signé est rejeté.
  const optionalUrlStoreId = request.nextUrl.searchParams.get("store_id")?.trim();
  if (optionalUrlStoreId && optionalUrlStoreId !== integrationRow.store_id) {
    return NextResponse.json(
      {
        received: false,
        status: "invalid_data",
        error:
          "Incohérence entre la boutique signée YouCan et la cible du webhook.",
      },
      { status: 422 }
    );
  }

  // 3. Idempotence recommandée YouCan : X-YOUCAN-DELIVERY-ID.
  // Repli déterministe si l'en-tête X-YOUCAN-DELIVERY-ID est absent :
  // empreinte SHA-256 du corps brut déjà authentifié par HMAC, complétée par
  // la contrainte d'unicité SQL (store_id, source, external_order_id).
  const deliveryIdHeader =
    request.headers.get("x-youcan-delivery-id")?.trim() || "";
  const rawBodySha256 = crypto
    .createHash("sha256")
    .update(rawBuffer)
    .digest("hex");

  const externalEventId = deliveryIdHeader
    ? `youcan:delivery:${deliveryIdHeader}`
    : `youcan:sha256:${rawBodySha256}`;

  const parsedOrder = parseYouCanOrderWebhookPayload(parsedBody);
  const externalOrderId = parsedOrder?.externalOrderId ?? null;

  if (eventName !== "order.created") {
    const recorded = await recordWebhookOutcomeSafe({
      integrationId: integrationRow.id,
      provider: "youcan",
      externalEventId,
      topic: eventName || "unknown",
      externalOrderId,
      outcome: "ignored",
      errorMessage: `Événement YouCan ignoré : ${eventName || "inconnu"}`,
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

  if (!parsedOrder) {
    const recorded = await recordWebhookOutcomeSafe({
      integrationId: integrationRow.id,
      provider: "youcan",
      externalEventId,
      topic: eventName,
      externalOrderId: null,
      outcome: "failed",
      errorMessage: "Structure de commande YouCan inexploitable.",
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
          : "Structure de commande YouCan inexploitable.",
      },
      { status: recorded.duplicateEvent ? 200 : 422 }
    );
  }

  if (!parsedOrder.isConfirmedByProvider) {
    const recorded = await recordWebhookOutcomeSafe({
      integrationId: integrationRow.id,
      provider: "youcan",
      externalEventId,
      topic: eventName,
      externalOrderId: parsedOrder.externalOrderId,
      outcome: "ignored",
      errorMessage: "Commande YouCan non confirmée ou annulée côté boutique.",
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
    provider: "youcan",
    externalEventId,
    topic: eventName,
    externalOrderId: parsedOrder.externalOrderId,
    orderReference: parsedOrder.orderReference,
    currency: parsedOrder.currency,
    externalAmountOriginal: parsedOrder.externalAmountOriginal,
    codAmountXaf: parsedOrder.codAmountXaf,
    customerName: parsedOrder.customerName,
    rawPhone: parsedOrder.rawPhone,
    cityHints: parsedOrder.cityHints,
    districtHints: parsedOrder.districtHints,
    deliveryLandmark: parsedOrder.deliveryLandmark,
    rawAddressText: parsedOrder.rawAddressText,
    items: parsedOrder.items,
  });

  return buildYouCanWebhookResponse(outcome);
}
