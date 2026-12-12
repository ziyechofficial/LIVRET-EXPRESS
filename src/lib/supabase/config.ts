/**
 * Helpers centralisés pour vérifier la disponibilité de la configuration Supabase
 * et des fournisseurs optionnels sans jamais simuler une connexion ou un paiement réussi.
 */

export const OFFICIAL_PRODUCTION_URL = "https://livret-express.vercel.app";

const ALLOWED_INTERNAL_REDIRECT_PATHS = new Set<string>([
  "/",
  "/aide",
  "/suivi",
  "/inscription",
  "/connexion",
  "/reinitialiser-mot-de-passe",
  "/statut-compte",
  "/abonnement/selection",
  "/abonnement/paiement",
  "/commercant",
  "/commercant/commandes",
  "/commercant/boutiques",
  "/commercant/produits",
  "/commercant/integrations",
  "/livreur",
  "/closer",
  "/closer/appels",
  "/closer/commandes",
  "/closer/gains",
  "/admin",
  "/admin/kyc",
  "/admin/paiements",
  "/admin/entrepot",
  "/admin/dispatch",
  "/admin/dispatch-livreurs",
  "/admin/commandes-a-verifier",
  "/admin/caisse",
  "/admin/zones",
  "/direction",
  "/direction/comptabilite",
  "/direction/equipe",
  "/direction/legal",
]);

function isUnsafeOrPreviewHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local")
  ) {
    return true;
  }
  if (host === "livret-express-m2fl.vercel.app") {
    return true;
  }
  // Exclut les URLs de prévisualisation Vercel générées automatiquement
  if (host.endsWith(".vercel.app") && host !== "livret-express.vercel.app") {
    return true;
  }
  return false;
}

/**
 * Retourne l'origine officielle canonique utilisée pour les redirections Auth.
 * En production, n'utilise jamais `localhost` ni un domaine de prévisualisation Vercel.
 */
export function getCanonicalAppOrigin(fallbackOrigin?: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const isProd = process.env.NODE_ENV === "production";

  if (configured) {
    try {
      const parsed = new URL(configured);
      if (!isProd) {
        return parsed.origin;
      }
      if (parsed.protocol === "https:" && !isUnsafeOrPreviewHost(parsed.hostname)) {
        return parsed.origin;
      }
    } catch {
      // Ignore une URL malformée et applique le repli officiel
    }
  }

  if (isProd) {
    return OFFICIAL_PRODUCTION_URL;
  }

  if (fallbackOrigin) {
    try {
      return new URL(fallbackOrigin).origin;
    } catch {
      // Fallback ci-dessous
    }
  }

  return OFFICIAL_PRODUCTION_URL;
}

/**
 * Vérifie que la destination `next` est bien une route interne autorisée.
 */
export function sanitizeInternalRedirectPath(
  rawNext: string | null | undefined,
  fallback = "/inscription"
): string {
  if (!rawNext) return fallback;
  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("@")
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, OFFICIAL_PRODUCTION_URL);
    if (parsed.origin !== OFFICIAL_PRODUCTION_URL) {
      return fallback;
    }
    if (!ALLOWED_INTERNAL_REDIRECT_PATHS.has(parsed.pathname)) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return fallback;
  }
}

export function getAuthRedirectUrl(
  nextPath: "/inscription" | "/reinitialiser-mot-de-passe" | "/connexion" = "/inscription"
): string {
  const safeNext = sanitizeInternalRedirectPath(nextPath, "/inscription");
  const origin = getCanonicalAppOrigin(
    typeof window !== "undefined" ? window.location.origin : undefined
  );
  return `${origin}/auth/callback?next=${safeNext}`;
}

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
