import crypto from "node:crypto";
import type { ConfirmationMode } from "@/types/database.types";

export const INTEGRATION_OAUTH_STATE_COOKIE = "le_integration_oauth_state";
const OAUTH_STATE_MAX_AGE_MS = 10 * 60 * 1000;

export interface OAuthStatePayload {
  nonce: string;
  userId: string;
  storeId: string;
  provider: "shopify" | "youcan";
  shopDomain: string;
  confirmationMode: ConfirmationMode;
  issuedAt: number;
}

function getEncryptionKey(): Buffer {
  const raw = process.env.INTEGRATIONS_ENCRYPTION_KEY?.trim();
  if (!raw) {
    throw new Error(
      "Variable serveur INTEGRATIONS_ENCRYPTION_KEY manquante pour chiffrer les jetons."
    );
  }

  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else {
    key = Buffer.from(raw, "base64");
  }

  if (key.length !== 32) {
    throw new Error(
      "INTEGRATIONS_ENCRYPTION_KEY doit représenter exactement 32 octets (64 caractères hex ou base64 32 octets)."
    );
  }

  return key;
}

export function encryptIntegrationSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    "v1",
    iv.toString("base64"),
    authTag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

export function decryptIntegrationSecret(encoded: string): string {
  const parts = encoded.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Format de secret chiffré invalide.");
  }

  const key = getEncryptionKey();
  const iv = Buffer.from(parts[1], "base64");
  const authTag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function timingSafeEqualHex(expectedHex: string, actualHex: string): boolean {
  if (
    !/^[0-9a-fA-F]+$/.test(expectedHex) ||
    !/^[0-9a-fA-F]+$/.test(actualHex) ||
    expectedHex.length !== actualHex.length ||
    expectedHex.length % 2 !== 0
  ) {
    return false;
  }
  const bufA = Buffer.from(expectedHex.toLowerCase(), "hex");
  const bufB = Buffer.from(actualHex.toLowerCase(), "hex");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function timingSafeEqualBase64(
  expectedBase64: string,
  actualBase64: string
): boolean {
  const bufA = Buffer.from(expectedBase64, "base64");
  const bufB = Buffer.from(actualBase64, "base64");
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createSignedOAuthState(
  input: Omit<OAuthStatePayload, "nonce" | "issuedAt">
): string {
  const key = getEncryptionKey();
  const payload: OAuthStatePayload = {
    ...input,
    nonce: crypto.randomBytes(16).toString("hex"),
    issuedAt: Date.now(),
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", key)
    .update(encodedPayload)
    .digest("base64url");

  return `${encodedPayload}.${sig}`;
}

export function verifySignedOAuthState(
  stateFromQuery: string | null,
  stateFromCookie: string | undefined
): OAuthStatePayload | null {
  if (!stateFromQuery || !stateFromCookie) {
    return null;
  }

  if (!timingSafeEqualStrings(stateFromQuery, stateFromCookie)) {
    return null;
  }

  const dotIdx = stateFromQuery.indexOf(".");
  if (dotIdx <= 0) {
    return null;
  }

  const encodedPayload = stateFromQuery.slice(0, dotIdx);
  const providedSig = stateFromQuery.slice(dotIdx + 1);

  try {
    const key = getEncryptionKey();
    const expectedSig = crypto
      .createHmac("sha256", key)
      .update(encodedPayload)
      .digest("base64url");

    if (!timingSafeEqualStrings(expectedSig, providedSig)) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<OAuthStatePayload>;

    if (
      !parsed.nonce ||
      !parsed.userId ||
      !parsed.storeId ||
      (parsed.provider !== "shopify" && parsed.provider !== "youcan") ||
      !parsed.shopDomain ||
      (parsed.confirmationMode !== "merchant" &&
        parsed.confirmationMode !== "closer") ||
      typeof parsed.issuedAt !== "number"
    ) {
      return null;
    }

    if (Date.now() - parsed.issuedAt > OAUTH_STATE_MAX_AGE_MS) {
      return null;
    }

    return parsed as OAuthStatePayload;
  } catch {
    return null;
  }
}

export function getConfiguredAppOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) {
    return null;
  }

  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export function sanitizeIntegrationErrorMessage(raw: unknown): string {
  const text = raw instanceof Error ? raw.message : String(raw ?? "");
  return text
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [MASQUÉ]")
    .replace(/shpat_[A-Za-z0-9_-]+/gi, "shpat_[MASQUÉ]")
    .replace(/shpca_[A-Za-z0-9_-]+/gi, "shpca_[MASQUÉ]")
    .replace(/access_token=[^&\s]+/gi, "access_token=[MASQUÉ]")
    .replace(/client_secret=[^&\s]+/gi, "client_secret=[MASQUÉ]")
    .trim()
    .slice(0, 350);
}
