/**
 * Helpers centralisés pour vérifier la disponibilité de la configuration Supabase
 * et des fournisseurs optionnels sans jamais simuler une connexion ou un paiement réussi.
 */

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  );
}

export function isSupabaseServiceRoleConfigured(): boolean {
  return Boolean(
    isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export function isStripeConfigured(): boolean {
  return Boolean(
    process.env.STRIPE_SECRET_KEY?.trim() &&
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim()
  );
}

export function isIntegrationsEncryptionConfigured(): boolean {
  const raw = process.env.INTEGRATIONS_ENCRYPTION_KEY?.trim();
  if (!raw) {
    return false;
  }

  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return true;
  }

  try {
    return Buffer.from(raw, "base64").length === 32;
  } catch {
    return false;
  }
}

export function isShopifyConfigured(): boolean {
  return Boolean(
    isSupabaseServiceRoleConfigured() &&
      isIntegrationsEncryptionConfigured() &&
      process.env.SHOPIFY_API_KEY?.trim() &&
      process.env.SHOPIFY_API_SECRET?.trim() &&
      process.env.SHOPIFY_SCOPES?.trim()
  );
}

export function isYouCanConfigured(): boolean {
  return Boolean(
    isSupabaseServiceRoleConfigured() &&
      isIntegrationsEncryptionConfigured() &&
      process.env.YOUCAN_CLIENT_ID?.trim() &&
      process.env.YOUCAN_CLIENT_SECRET?.trim() &&
      process.env.YOUCAN_SCOPES?.trim()
  );
}
