import { sanitizeIntegrationErrorMessage } from "@/lib/integrations/crypto";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import type { Database } from "@/types/database.types";

type GeoZoneRow = Database["public"]["Tables"]["geo_zones"]["Row"];

export interface NormalizedWebhookOrderInput {
  integrationId: string;
  provider: "shopify" | "youcan";
  externalEventId: string;
  topic: string;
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

export type WebhookOrderOutcome =
  | { status: "imported" }
  | { status: "duplicate" }
  | { status: "ignored" }
  | { status: "invalid_data"; error: string }
  | { status: "retryable_error"; error: string };

function foldForMatch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeChadCustomerPhone(rawPhone: string | null): string | null {
  if (!rawPhone) {
    return null;
  }

  const compact = rawPhone.replace(/[\s().-]+/g, "");
  if (/^\+235[0-9]{8}$/.test(compact)) {
    return compact;
  }
  if (/^00235[0-9]{8}$/.test(compact)) {
    return `+${compact.slice(2)}`;
  }
  if (/^235[0-9]{8}$/.test(compact)) {
    return `+${compact}`;
  }
  return null;
}

const PERMANENT_PLPGSQL_CODES = new Set([
  "P0001", // raise_exception (règle métier / validation RPC et triggers)
  "P0002", // no_data_found
  "P0003", // too_many_rows
  "P0004", // assert_failure
]);

const RETRYABLE_PG_CODES = new Set([
  "40001", // serialization_failure
  "40003", // statement_completion_unknown
  "40P01", // deadlock_detected
  "55P03", // lock_not_available
  "55006", // object_in_use
  "57014", // query_canceled (timeout d'exécution)
  "57P01", // admin_shutdown
  "57P02", // crash_shutdown
  "57P03", // cannot_connect_now
]);

const RETRYABLE_PGRST_CODES = new Set([
  "PGRST000", // échec de connexion base PostgREST
  "PGRST001", // connexion base indisponible
  "PGRST002", // base injoignable pour charger le cache de schéma
  "PGRST003", // attente de connexion pool expirée
]);

const TRANSIENT_NETWORK_OR_GATEWAY_MARKERS = [
  "fetch failed",
  "networkerror",
  "network error",
  "econnreset",
  "econnrefused",
  "etimedout",
  "enotfound",
  "eai_again",
  "socket hang up",
  "timed out",
  "timeout",
  "deadlock",
  "too many connections",
  "too many requests",
  "rate limit",
  "service unavailable",
  "bad gateway",
  "gateway timeout",
  "upstream connect",
  "connection terminated",
  "connection refused",
  "connection reset",
  "could not connect",
  "temporarily unavailable",
  "http 429",
  "http 502",
  "http 503",
  "http 504",
];

function hasTransientMarker(messageLower: string): boolean {
  return TRANSIENT_NETWORK_OR_GATEWAY_MARKERS.some((marker) =>
    messageLower.includes(marker)
  );
}

export function isRetryableSupabaseError(error: {
  code?: string;
  message?: string;
}): boolean {
  const code = (error.code ?? "").trim().toUpperCase();
  const msg = (error.message ?? "").toLowerCase();

  // 1. Erreurs PostgreSQL et PostgREST explicitement permanentes :
  //    règles métier, validation, contraintes, permissions/RLS, schéma ou JWT.
  if (
    PERMANENT_PLPGSQL_CODES.has(code) ||
    code.startsWith("22") || // data_exception
    code.startsWith("23") || // integrity_constraint_violation (23502, 23503, 23505, 23514...)
    code.startsWith("28") || // invalid_authorization_specification
    code.startsWith("42") || // syntax_error_or_access_rule_violation (42501 RLS, 42P01...)
    code.startsWith("PGRST1") || // requête/filtre/corps PostgREST invalide
    code.startsWith("PGRST2") || // table, colonne ou RPC introuvable dans le schéma
    code.startsWith("PGRST3") // JWT ou rôle PostgREST invalide/refusé
  ) {
    return false;
  }

  // 2. Codes PostgreSQL et PostgREST explicitement temporaires
  if (
    code.startsWith("08") || // connection_exception
    code.startsWith("53") || // insufficient_resources (ex. 53300 too_many_connections)
    code.startsWith("58") || // system_error (I/O)
    RETRYABLE_PG_CODES.has(code) ||
    RETRYABLE_PGRST_CODES.has(code)
  ) {
    return true;
  }

  // Certains timeouts/coupures du pooler remontent sous XX000
  if (code === "XX000") {
    return hasTransientMarker(msg);
  }

  // 3. Absence de code SQL/PostgREST : uniquement si erreur réseau/passerelle explicite
  if (!code) {
    return hasTransientMarker(msg);
  }

  // 4. Par prudence, toute erreur non reconnue est considérée permanente
  return false;
}

export async function matchActiveGeoZone(
  cityHints: string[],
  districtHints: string[]
): Promise<{
  zoneId: string | null;
  retryable: boolean;
  errorReason?: string;
}> {
  try {
    const service = createSupabaseServiceClient();
    const { data, error } = await service
      .from("geo_zones")
      .select("id, region, city, district")
      .eq("is_active", true);

    if (error) {
      const retryable = isRetryableSupabaseError(error);
      return {
        zoneId: null,
        retryable,
        errorReason: retryable
          ? "Erreur temporaire lors de la consultation des zones géographiques."
          : "Impossible de consulter les zones géographiques actives.",
      };
    }

    if (!data || data.length === 0) {
      return {
        zoneId: null,
        retryable: false,
        errorReason: "Aucune zone géographique active configurée dans le système.",
      };
    }

    const zones = data as Array<
      Pick<GeoZoneRow, "id" | "region" | "city" | "district">
    >;
    const foldedCities = cityHints.map(foldForMatch).filter(Boolean);
    const foldedDistricts = districtHints.map(foldForMatch).filter(Boolean);
    const combinedHaystack = [...foldedDistricts, ...foldedCities].join(" ");

    if (!combinedHaystack) {
      return {
        zoneId: null,
        retryable: false,
        errorReason:
          "Adresse de livraison insuffisante pour associer une zone géographique active.",
      };
    }

    // 1. Correspondance exacte ou incluse ville + quartier
    const exactMatches = zones.filter((zone) => {
      const zCity = foldForMatch(zone.city);
      const zDistrict = foldForMatch(zone.district);
      const districtMatch =
        foldedDistricts.some((h) => h === zDistrict || h.includes(zDistrict)) ||
        combinedHaystack.includes(zDistrict);
      const cityMatch =
        foldedCities.length === 0 ||
        foldedCities.some(
          (c) => c === zCity || c.includes(zCity) || zCity.includes(c)
        ) ||
        combinedHaystack.includes(zCity);
      return districtMatch && cityMatch;
    });

    if (exactMatches.length === 1) {
      return { zoneId: exactMatches[0].id, retryable: false };
    }

    // 2. Correspondance unique par quartier
    const districtOnly = zones.filter((zone) => {
      const zDistrict = foldForMatch(zone.district);
      return combinedHaystack.includes(zDistrict);
    });

    if (districtOnly.length === 1) {
      return { zoneId: districtOnly[0].id, retryable: false };
    }

    // 3. Correspondance unique si la ville n'a qu'une seule zone active
    if (foldedCities.length > 0) {
      const cityMatches = zones.filter((zone) => {
        const zCity = foldForMatch(zone.city);
        return foldedCities.some((c) => c === zCity || c.includes(zCity));
      });
      if (cityMatches.length === 1) {
        return { zoneId: cityMatches[0].id, retryable: false };
      }
    }

    return {
      zoneId: null,
      retryable: false,
      errorReason:
        "Impossible d'associer automatiquement l'adresse client à une zone géographique active unique.",
    };
  } catch (err) {
    const retryable =
      err instanceof Error
        ? isRetryableSupabaseError({ message: err.message })
        : false;
    return {
      zoneId: null,
      retryable,
      errorReason: retryable
        ? "Erreur temporaire lors de la consultation des zones géographiques."
        : "Impossible de consulter les zones géographiques actives.",
    };
  }
}

export async function recordWebhookOutcomeSafe(params: {
  integrationId: string;
  provider: "shopify" | "youcan";
  externalEventId: string;
  topic: string;
  externalOrderId: string | null;
  outcome: "ignored" | "failed";
  errorMessage?: string | null;
}): Promise<{ ok: boolean; duplicateEvent?: boolean }> {
  try {
    const service = createSupabaseServiceClient();
    const { data, error } = await service.rpc(
      "record_integration_webhook_outcome",
      {
        p_integration_id: params.integrationId,
        p_provider: params.provider,
        p_external_event_id: params.externalEventId,
        p_topic: params.topic,
        p_external_order_id: params.externalOrderId,
        p_outcome: params.outcome,
        p_error_message: params.errorMessage
          ? sanitizeIntegrationErrorMessage(params.errorMessage)
          : null,
      }
    );

    if (error) {
      return { ok: false };
    }

    const status = (data as { status?: string } | null)?.status;
    return { ok: true, duplicateEvent: status === "duplicate_event" };
  } catch {
    return { ok: false };
  }
}

export async function processVerifiedOrderWebhook(
  input: NormalizedWebhookOrderInput
): Promise<WebhookOrderOutcome> {
  const recordFailure = async (
    reason: string,
    retryable: boolean
  ): Promise<WebhookOrderOutcome> => {
    const safeReason = sanitizeIntegrationErrorMessage(reason);
    const recorded = await recordWebhookOutcomeSafe({
      integrationId: input.integrationId,
      provider: input.provider,
      externalEventId: input.externalEventId,
      topic: input.topic,
      externalOrderId: input.externalOrderId,
      outcome: "failed",
      errorMessage: safeReason,
    });

    if (!recorded.ok || retryable) {
      return { status: "retryable_error", error: safeReason };
    }

    if (recorded.duplicateEvent) {
      return { status: "duplicate" };
    }

    return { status: "invalid_data", error: safeReason };
  };

  // Vérification non bloquante : une commande confirmée côté Shopify/YouCan
  // est toujours importée. Tout champ manquant, inhabituel ou non-XAF est
  // conservé tel quel sans rien inventer et marqué pour vérification.
  const verificationReasons: string[] = [];

  const trimmedCustomerName = input.customerName.trim();
  const validCustomerName =
    trimmedCustomerName.length >= 2 ? trimmedCustomerName : null;
  if (!validCustomerName) {
    verificationReasons.push("customer_to_verify");
  }

  const normalizedPhone = normalizeChadCustomerPhone(input.rawPhone);
  if (!normalizedPhone) {
    verificationReasons.push("phone_to_verify");
  }

  const trimmedLandmark = input.deliveryLandmark.trim();
  const validLandmark =
    trimmedLandmark.length >= 3 ? trimmedLandmark : null;
  if (!validLandmark) {
    verificationReasons.push("address_to_verify");
  }

  const validCodAmountXaf =
    input.currency === "XAF" &&
    input.codAmountXaf !== null &&
    Number.isInteger(input.codAmountXaf) &&
    input.codAmountXaf >= 0
      ? input.codAmountXaf
      : null;

  if (validCodAmountXaf === null) {
    verificationReasons.push("amount_currency_to_verify");
  }

  if (input.items.length === 0) {
    verificationReasons.push("items_to_verify");
  } else if (input.items.some((item) => item.unit_price_xaf === null)) {
    verificationReasons.push("item_prices_to_verify");
  }

  const zoneResult = await matchActiveGeoZone(
    input.cityHints,
    input.districtHints
  );
  if (zoneResult.retryable) {
    return recordFailure(
      zoneResult.errorReason ??
        "Erreur temporaire lors de la consultation des zones géographiques.",
      true
    );
  }

  if (!zoneResult.zoneId) {
    verificationReasons.push("zone_to_verify");
  }

  const needsVerification = verificationReasons.length > 0;

  try {
    const service = createSupabaseServiceClient();
    const { data, error } = await service.rpc("ingest_integration_order", {
      p_integration_id: input.integrationId,
      p_provider: input.provider,
      p_external_event_id: input.externalEventId,
      p_topic: input.topic,
      p_external_order_id: input.externalOrderId,
      p_customer_name: validCustomerName,
      p_customer_phone: normalizedPhone,
      p_zone_id: zoneResult.zoneId,
      p_delivery_landmark: validLandmark,
      p_cod_amount_xaf: validCodAmountXaf,
      p_items: input.items,
      p_external_order_ref: input.orderReference || input.externalOrderId,
      p_external_customer_name: trimmedCustomerName || null,
      p_external_customer_phone: input.rawPhone,
      p_external_address_text:
        input.rawAddressText.trim() || trimmedLandmark || null,
      p_external_amount_original: input.externalAmountOriginal,
      p_external_currency: input.currency || null,
      p_needs_verification: needsVerification,
      p_verification_reasons: verificationReasons,
    });

    if (error) {
      return recordFailure(error.message, isRetryableSupabaseError(error));
    }

    const result = (data as { status?: string } | null)?.status;
    if (result === "duplicate_event" || result === "duplicate_order") {
      return { status: "duplicate" };
    }
    if (result === "ignored_event") {
      return { status: "ignored" };
    }

    return { status: "imported" };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Erreur lors de l'enregistrement de la commande.";
    return recordFailure(
      message,
      isRetryableSupabaseError({ message })
    );
  }
}
