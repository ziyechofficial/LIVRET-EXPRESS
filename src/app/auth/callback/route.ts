import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Route de retour après confirmation d'adresse e-mail Supabase Auth.
 * Échange le code de confirmation contre une session active, puis redirige
 * l'utilisateur vers la suite exacte de son inscription ou vers son statut KYC.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextParam = requestUrl.searchParams.get("next");
  const origin = requestUrl.origin;

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/connexion`);
  }

  const supabase = await createSupabaseServerClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(
        `${origin}/connexion?erreur=confirmation_invalide`
      );
    }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/connexion`);
  }

  if (nextParam === "/reinitialiser-mot-de-passe") {
    return NextResponse.redirect(`${origin}/reinitialiser-mot-de-passe`);
  }

  const [{ data: profile }, { data: existingApp }] = await Promise.all([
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
        meta.profile_choice === "closer" || meta.profile_choice === "courier"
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

    const safeNext =
      nextParam === "/inscription" ? "/inscription" : "/inscription";
    return NextResponse.redirect(`${origin}${safeNext}`);
  }

  return NextResponse.redirect(`${origin}/statut-compte`);
}
