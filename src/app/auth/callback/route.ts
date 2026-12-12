import { NextResponse } from "next/server";
import {
  getCanonicalAppOrigin,
  isSupabaseConfigured,
  sanitizeInternalRedirectPath,
} from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";

type ProfileCheck = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "role" | "can_close" | "can_deliver" | "account_status"
>;

type ExplicitOtpType = "signup" | "recovery" | "magiclink" | "email";

function parseExplicitOtpType(raw: string | null): ExplicitOtpType | null {
  if (
    raw === "signup" ||
    raw === "recovery" ||
    raw === "magiclink" ||
    raw === "email"
  ) {
    return raw;
  }
  return null;
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const otpType = parseExplicitOtpType(requestUrl.searchParams.get("type"));
  const errorParam = requestUrl.searchParams.get("error");
  const errorCodeParam = requestUrl.searchParams.get("error_code");
  const errorDescParam = requestUrl.searchParams.get("error_description");
  const safeNext = sanitizeInternalRedirectPath(
    requestUrl.searchParams.get("next"),
    otpType === "recovery" ? "/reinitialiser-mot-de-passe" : "/inscription"
  );
  const origin = getCanonicalAppOrigin(requestUrl.origin);

  const isRecoveryDestination =
    safeNext === "/reinitialiser-mot-de-passe" || otpType === "recovery";

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/connexion?erreur=configuration`);
  }

  if (errorParam || errorCodeParam) {
    const expired =
      errorCodeParam === "otp_expired" ||
      /expired/i.test(errorDescParam ?? "");
    const targetError = expired ? "lien_expire" : "lien_invalide";
    if (isRecoveryDestination) {
      return NextResponse.redirect(
        `${origin}/reinitialiser-mot-de-passe?erreur=${targetError}`
      );
    }
    return NextResponse.redirect(
      `${origin}/connexion?erreur=${
        expired ? "lien_expire" : "confirmation_invalide"
      }`
    );
  }

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      const expired = /expired|otp_expired/i.test(error.message);
      if (isRecoveryDestination) {
        return NextResponse.redirect(
          `${origin}/reinitialiser-mot-de-passe?erreur=${
            expired ? "lien_expire" : "lien_invalide"
          }`
        );
      }
      return NextResponse.redirect(
        `${origin}/connexion?erreur=${
          expired ? "lien_expire" : "confirmation_invalide"
        }`
      );
    }
  } else if (tokenHash && otpType) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpType,
    });
    if (error) {
      const expired = /expired|otp_expired/i.test(error.message);
      if (isRecoveryDestination) {
        return NextResponse.redirect(
          `${origin}/reinitialiser-mot-de-passe?erreur=${
            expired ? "lien_expire" : "lien_invalide"
          }`
        );
      }
      return NextResponse.redirect(
        `${origin}/connexion?erreur=${
          expired ? "lien_expire" : "confirmation_invalide"
        }`
      );
    }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (isRecoveryDestination) {
      return NextResponse.redirect(
        `${origin}/reinitialiser-mot-de-passe?erreur=lien_invalide`
      );
    }
    return NextResponse.redirect(`${origin}/connexion?erreur=session_absente`);
  }

  if (isRecoveryDestination) {
    return NextResponse.redirect(`${origin}/reinitialiser-mot-de-passe`);
  }

  const [{ data: profileData }, { data: existingApp }] = await Promise.all([
    supabase
      .from("profiles")
      .select("role, can_close, can_deliver, account_status")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("partner_applications")
      .select("id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle(),
  ]);

  const profile = profileData as ProfileCheck | null;

  if (profile?.role === "direction" && profile.account_status === "approved") {
    return NextResponse.redirect(`${origin}/direction`);
  }

  if (profile?.role === "admin" && profile.account_status === "approved") {
    return NextResponse.redirect(`${origin}/admin`);
  }

  if (profile?.account_status === "approved") {
    if (profile.role === "closer" || profile.can_close) {
      return NextResponse.redirect(`${origin}/closer`);
    }
    if (profile.role === "courier" || profile.can_deliver) {
      return NextResponse.redirect(`${origin}/livreur`);
    }
  }

  if (!existingApp) {
    if (!profile) {
      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const rawChoice =
        meta.profile_choice === "closer" ||
        meta.profile_choice === "courier" ||
        meta.profile_choice === "courier_closer"
          ? meta.profile_choice
          : "merchant";
      const fullName =
        typeof meta.full_name === "string" ? meta.full_name.trim() : "";
      const phone = typeof meta.phone === "string" ? meta.phone.trim() : "";

      if (fullName.length >= 2 && /^\+235[0-9]{8}$/.test(phone)) {
        await supabase.rpc("ensure_provisional_partner_profile", {
          p_profile_choice: rawChoice,
          p_full_name: fullName,
          p_phone: phone,
          p_email: user.email ?? null,
        });
      }
    }

    return NextResponse.redirect(`${origin}/inscription`);
  }

  if (safeNext !== "/inscription") {
    return NextResponse.redirect(`${origin}${safeNext}`);
  }

  return NextResponse.redirect(`${origin}/statut-compte`);
}
