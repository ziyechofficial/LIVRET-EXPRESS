import crypto from "node:crypto";

export const LOGIN_GUARD_COOKIE_NAME = "livret_login_guard";
export const MAX_LOGIN_FAILURES = 5;
export const LOGIN_WINDOW_MS = 10 * 60 * 1000;

interface CookieGuardPayload {
  entries: Record<string, number[]>;
}

const ipEmailFailureBuckets = new Map<string, number[]>();

declare global {
  var __livretLoginGuardFallbackSecret: string | undefined;
}

function getGuardSecret(): string {
  const configured =
    process.env.AUTH_RATE_LIMIT_SECRET?.trim() ||
    process.env.INTEGRATIONS_ENCRYPTION_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (configured) {
    return configured;
  }

  if (!globalThis.__livretLoginGuardFallbackSecret) {
    globalThis.__livretLoginGuardFallbackSecret = crypto
      .randomBytes(32)
      .toString("hex");
  }

  return globalThis.__livretLoginGuardFallbackSecret;
}

function hmacDigest(value: string): string {
  return crypto
    .createHmac("sha256", getGuardSecret())
    .update(value)
    .digest("hex");
}

function pruneWindow(timestamps: number[], now: number): number[] {
  const cutoff = now - LOGIN_WINDOW_MS;
  return timestamps.filter((ts) => Number.isFinite(ts) && ts > cutoff && ts <= now + 1000);
}

function buildBucketKey(ip: string, normalizedEmail: string): string {
  return hmacDigest(`bucket:${ip}:${normalizedEmail}`);
}

function buildEmailKey(normalizedEmail: string): string {
  return hmacDigest(`email:${normalizedEmail}`).slice(0, 24);
}

function parseSignedCookie(
  rawCookie: string | undefined,
  now: number
): CookieGuardPayload {
  if (!rawCookie) {
    return { entries: {} };
  }

  const dotIdx = rawCookie.lastIndexOf(".");
  if (dotIdx <= 0) {
    return { entries: {} };
  }

  const encoded = rawCookie.slice(0, dotIdx);
  const sig = rawCookie.slice(dotIdx + 1);
  const expectedSig = hmacDigest(encoded);

  if (sig.length !== expectedSig.length) {
    return { entries: {} };
  }

  try {
    if (
      !crypto.timingSafeEqual(
        Buffer.from(sig, "utf8"),
        Buffer.from(expectedSig, "utf8")
      )
    ) {
      return { entries: {} };
    }

    const decoded = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as unknown;

    if (
      typeof decoded !== "object" ||
      decoded === null ||
      typeof (decoded as CookieGuardPayload).entries !== "object" ||
      (decoded as CookieGuardPayload).entries === null
    ) {
      return { entries: {} };
    }

    const cleanEntries: Record<string, number[]> = {};
    for (const [key, list] of Object.entries(
      (decoded as CookieGuardPayload).entries
    )) {
      if (Array.isArray(list)) {
        const valid = pruneWindow(
          list.filter((n): n is number => typeof n === "number"),
          now
        );
        if (valid.length > 0) {
          cleanEntries[key] = valid.slice(-MAX_LOGIN_FAILURES);
        }
      }
    }

    return { entries: cleanEntries };
  } catch {
    return { entries: {} };
  }
}

function serializeSignedCookie(payload: CookieGuardPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = hmacDigest(encoded);
  return `${encoded}.${sig}`;
}

export function extractClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export interface LoginLimitCheckResult {
  blocked: boolean;
  failedCount: number;
  remainingAttempts: number;
  retryAfterSeconds: number;
}

export function inspectLoginRateLimit(params: {
  ip: string;
  normalizedEmail: string;
  rawCookie: string | undefined;
  now?: number;
}): LoginLimitCheckResult {
  const now = params.now ?? Date.now();
  const bucketKey = buildBucketKey(params.ip, params.normalizedEmail);
  const emailKey = buildEmailKey(params.normalizedEmail);

  const memFails = pruneWindow(ipEmailFailureBuckets.get(bucketKey) ?? [], now);
  if (memFails.length === 0) {
    ipEmailFailureBuckets.delete(bucketKey);
  } else {
    ipEmailFailureBuckets.set(bucketKey, memFails);
  }

  const cookiePayload = parseSignedCookie(params.rawCookie, now);
  const cookieFails = cookiePayload.entries[emailKey] ?? [];

  const combined = memFails.length >= cookieFails.length ? memFails : cookieFails;
  const failedCount = Math.min(MAX_LOGIN_FAILURES, combined.length);
  const blocked = failedCount >= MAX_LOGIN_FAILURES;

  let retryAfterSeconds = 0;
  if (blocked && combined.length > 0) {
    const oldestRelevant = combined[Math.max(0, combined.length - MAX_LOGIN_FAILURES)];
    retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestRelevant + LOGIN_WINDOW_MS - now) / 1000)
    );
  }

  return {
    blocked,
    failedCount,
    remainingAttempts: Math.max(0, MAX_LOGIN_FAILURES - failedCount),
    retryAfterSeconds,
  };
}

export function recordLoginFailure(params: {
  ip: string;
  normalizedEmail: string;
  rawCookie: string | undefined;
  now?: number;
}): LoginLimitCheckResult & { nextCookieValue: string } {
  const now = params.now ?? Date.now();
  const bucketKey = buildBucketKey(params.ip, params.normalizedEmail);
  const emailKey = buildEmailKey(params.normalizedEmail);

  const memFails = pruneWindow(ipEmailFailureBuckets.get(bucketKey) ?? [], now);
  memFails.push(now);
  ipEmailFailureBuckets.set(bucketKey, memFails.slice(-MAX_LOGIN_FAILURES));

  const cookiePayload = parseSignedCookie(params.rawCookie, now);
  const cookieFails = [...(cookiePayload.entries[emailKey] ?? []), now].slice(
    -MAX_LOGIN_FAILURES
  );
  cookiePayload.entries[emailKey] = cookieFails;

  const combined =
    memFails.length >= cookieFails.length
      ? memFails.slice(-MAX_LOGIN_FAILURES)
      : cookieFails;
  const failedCount = Math.min(MAX_LOGIN_FAILURES, combined.length);
  const blocked = failedCount >= MAX_LOGIN_FAILURES;

  let retryAfterSeconds = 0;
  if (blocked && combined.length > 0) {
    const oldestRelevant = combined[0];
    retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestRelevant + LOGIN_WINDOW_MS - now) / 1000)
    );
  }

  return {
    blocked,
    failedCount,
    remainingAttempts: Math.max(0, MAX_LOGIN_FAILURES - failedCount),
    retryAfterSeconds,
    nextCookieValue: serializeSignedCookie(cookiePayload),
  };
}

export function clearLoginFailures(params: {
  ip: string;
  normalizedEmail: string;
  rawCookie: string | undefined;
}): { nextCookieValue: string | null } {
  const now = Date.now();
  const bucketKey = buildBucketKey(params.ip, params.normalizedEmail);
  const emailKey = buildEmailKey(params.normalizedEmail);

  ipEmailFailureBuckets.delete(bucketKey);

  const cookiePayload = parseSignedCookie(params.rawCookie, now);
  delete cookiePayload.entries[emailKey];

  if (Object.keys(cookiePayload.entries).length === 0) {
    return { nextCookieValue: null };
  }

  return { nextCookieValue: serializeSignedCookie(cookiePayload) };
}
