import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  clearLoginFailures,
  extractClientIp,
  inspectLoginRateLimit,
  LOGIN_GUARD_COOKIE_NAME,
  LOGIN_WINDOW_MS,
  recordLoginFailure,
} from "@/lib/auth/login-rate-limit";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loginSchema } from "@/schemas/kyc";
import type { Database } from "@/types/database.types";

type ProfileLookup = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "role" | "can_close" | "can_deliver" | "account_status"
>;

type SubscriptionLookup = Pick<
  Database["public"]["Tables"]["subscriptions"]["Row"],
  "status"
>;

function applyGuardCookie(
  response: NextResponse,
  value: string | null
): void {
  const isProd = process.env.NODE_ENV === "production";
  if (value === null) {
    response.cookies.set(LOGIN_GUARD_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      path: "/",
      maxAge: 0,
    });
    return;
  }

  response.cookies.set(LOGIN_GUARD_COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: Math.floor(LOGIN_WINDOW_MS / 1000),
  });
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, errorCode: "supabase_unconfigured" },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, errorCode: "invalid_input" },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, errorCode: "invalid_input" },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const clientIp = extractClientIp(request);
  const cookieStore = await cookies();
  const rawGuardCookie = cookieStore.get(LOGIN_GUARD_COOKIE_NAME)?.value;

  const limitStatus = inspectLoginRateLimit({
    ip: clientIp,
    normalizedEmail,
    rawCookie: rawGuardCookie,
  });

  if (limitStatus.blocked) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: "rate_limited",
        failedCount: limitStatus.failedCount,
        remainingAttempts: 0,
        retryAfterSeconds: limitStatus.retryAfterSeconds,
        suggestForgotPassword: true,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(limitStatus.retryAfterSeconds),
        },
      }
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    if (error && /email\s*not\s*confirmed/i.test(error.message)) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: "email_not_confirmed",
          email: normalizedEmail,
        },
        { status: 403 }
      );
    }

    if (error && /rate\s*limit|too\s*many/i.test(error.message)) {
      return NextResponse.json(
        {
          ok: false,
          errorCode: "rate_limited",
          failedCount: Math.max(limitStatus.failedCount, 5),
          remainingAttempts: 0,
          retryAfterSeconds: 600,
          suggestForgotPassword: true,
        },
        { status: 429 }
      );
    }

    const updated = recordLoginFailure({
      ip: clientIp,
      normalizedEmail,
      rawCookie: rawGuardCookie,
    });

    const response = NextResponse.json(
      {
        ok: false,
        errorCode: updated.blocked ? "rate_limited" : "invalid_credentials",
        failedCount: updated.failedCount,
        remainingAttempts: updated.remainingAttempts,
        retryAfterSeconds: updated.retryAfterSeconds,
        suggestForgotPassword: updated.failedCount >= 3,
      },
      {
        status: updated.blocked ? 429 : 401,
        headers: updated.blocked
          ? { "Retry-After": String(updated.retryAfterSeconds) }
          : undefined,
      }
    );
    applyGuardCookie(response, updated.nextCookieValue);
    return response;
  }

  const cleared = clearLoginFailures({
    ip: clientIp,
    normalizedEmail,
    rawCookie: rawGuardCookie,
  });

  const [{ data: profileData }, { data: existingApp }] = await Promise.all([
    supabase
      .from("profiles")
      .select("role, can_close, can_deliver, account_status")
      .eq("id", data.user.id)
      .maybeSingle(),
    supabase
      .from("partner_applications")
      .select("id")
      .eq("user_id", data.user.id)
      .limit(1)
      .maybeSingle(),
  ]);

  const profile = profileData as ProfileLookup | null;
  let redirectTo = "/statut-compte";

  if (profile?.role === "direction" && profile.account_status === "approved") {
    redirectTo = "/direction";
  } else if (profile?.role === "admin" && profile.account_status === "approved") {
    redirectTo = "/admin";
  } else if (!existingApp) {
    redirectTo = "/inscription";
  } else if (profile?.account_status === "approved") {
    if (profile.role === "closer" || profile.can_close) {
      redirectTo = "/closer";
    } else if (profile.role === "courier" || profile.can_deliver) {
      redirectTo = "/livreur";
    } else if (
      profile.role === "merchant_standard" ||
      profile.role === "merchant_pro" ||
      profile.role === "merchant_pro_max"
    ) {
      const { data: subData } = await supabase
        .from("subscriptions")
        .select("status")
        .eq("merchant_id", data.user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const subRow = subData as SubscriptionLookup | null;
      if (!subRow) {
        redirectTo = "/abonnement/selection";
      } else if (subRow.status === "pending_initial_payment") {
        redirectTo = "/abonnement/paiement";
      } else {
        redirectTo = "/commercant";
      }
    }
  }

  const response = NextResponse.json({
    ok: true,
    redirectTo,
  });
  applyGuardCookie(response, cleared.nextCookieValue);
  return response;
}
