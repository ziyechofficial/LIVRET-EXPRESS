"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Lock, LogIn, Mail } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { loginSchema } from "@/schemas/kyc";

interface LoginFormProps {
  supabaseConfigured: boolean;
}

export function LoginForm({ supabaseConfigured }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetSending, setResetSending] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSentMessage, setResetSentMessage] = useState<string | null>(null);
  const [needsConfirmationEmail, setNeedsConfirmationEmail] = useState<
    string | null
  >(null);
  const [resendingConfirmation, setResendingConfirmation] = useState(false);
  const [confirmationFeedback, setConfirmationFeedback] = useState<
    string | null
  >(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setNeedsConfirmationEmail(null);
    setConfirmationFeedback(null);

    if (!supabaseConfigured) {
      setErrorMessage(
        "Connexion impossible : Supabase n'est pas encore configuré dans .env.local."
      );
      return;
    }

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ?? "Identifiants invalides."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error || !data.user) {
        if (error && /email\s*not\s*confirmed/i.test(error.message)) {
          setNeedsConfirmationEmail(parsed.data.email.trim().toLowerCase());
          setErrorMessage(
            "Votre adresse e-mail n'est pas encore confirmée. Utilisez le bouton ci-dessous pour renvoyer l'e-mail de confirmation."
          );
          return;
        }
        setErrorMessage(
          "E-mail ou mot de passe incorrect. Vérifiez vos identifiants ou cliquez sur « Mot de passe oublié ? » ci-dessus."
        );
        return;
      }

      const [{ data: profile }, { data: existingApp }] = await Promise.all([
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

      if (profile?.role === "direction" && profile.account_status === "approved") {
        router.push("/direction");
        router.refresh();
        return;
      }

      if (profile?.role === "admin" && profile.account_status === "approved") {
        router.push("/admin");
        router.refresh();
        return;
      }

      if (!existingApp) {
        router.push("/inscription");
        router.refresh();
        return;
      }

      if (profile?.account_status === "approved") {
        if (profile.role === "closer" || profile.can_close) {
          router.push("/closer");
          router.refresh();
          return;
        }
        if (profile.role === "courier" || profile.can_deliver) {
          router.push("/livreur");
          router.refresh();
          return;
        }
        if (
          profile.role === "merchant_standard" ||
          profile.role === "merchant_pro" ||
          profile.role === "merchant_pro_max"
        ) {
          const { data: subRow } = await supabase
            .from("subscriptions")
            .select("status")
            .eq("merchant_id", data.user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (!subRow) {
            router.push("/abonnement/selection");
            router.refresh();
            return;
          }
          if (subRow.status === "pending_initial_payment") {
            router.push("/abonnement/paiement");
            router.refresh();
            return;
          }
          router.push("/commercant");
          router.refresh();
          return;
        }
      }

      router.push("/statut-compte");
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Une erreur est survenue lors de la connexion."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendSignupEmail = async () => {
    if (!needsConfirmationEmail || !supabaseConfigured) return;
    setResendingConfirmation(true);
    setConfirmationFeedback(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: needsConfirmationEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/inscription`,
        },
      });
      if (error) {
        setErrorMessage(
          /rate\s*limit/i.test(error.message)
            ? "Trop de tentatives récentes. Patientez quelques minutes avant de réessayer."
            : "Impossible de renvoyer l'e-mail de confirmation."
        );
        return;
      }
      setConfirmationFeedback(
        `E-mail de confirmation renvoyé à ${needsConfirmationEmail}. Vérifiez votre boîte mail et vos spams.`
      );
    } finally {
      setResendingConfirmation(false);
    }
  };

  const openForgotPassword = () => {
    setResetEmail(email.trim());
    setResetError(null);
    setResetSentMessage(null);
    setForgotMode(true);
  };

  const handleResetPasswordRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setResetError(null);
    setResetSentMessage(null);

    if (!supabaseConfigured) {
      setResetError(
        "Réinitialisation impossible : Supabase n'est pas encore configuré dans .env.local."
      );
      return;
    }

    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setResetError("Veuillez saisir une adresse e-mail valide.");
      return;
    }

    setResetSending(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reinitialiser-mot-de-passe`,
      });

      if (error) {
        setResetError(
          "Impossible d'envoyer l'e-mail de réinitialisation pour le moment. Réessayez dans quelques instants."
        );
        return;
      }

      setResetSentMessage(
        "Si un compte correspond à cette adresse e-mail, un lien de réinitialisation vient d’être envoyé. Vérifiez votre boîte de réception et vos courriers indésirables."
      );
    } finally {
      setResetSending(false);
    }
  };

  if (forgotMode) {
    return (
      <form
        onSubmit={handleResetPasswordRequest}
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#1D63DC]">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Mot de passe oublié
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Saisissez votre adresse e-mail pour recevoir un lien sécurisé de
            réinitialisation.
          </p>
        </div>

        <div className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="reset-email"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Adresse e-mail
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="exemple@boutique.td"
                className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-[#1D63DC] focus:ring-2 focus:ring-[#1D63DC]/20"
              />
            </div>
          </div>

          {resetError && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {resetError}
            </p>
          )}

          {resetSentMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{resetSentMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={resetSending || !supabaseConfigured}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D63DC] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1751b8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Mail className="h-4 w-4" />
            {resetSending
              ? "Envoi en cours..."
              : "Envoyer le lien de réinitialisation"}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setForgotMode(false);
            setResetError(null);
            setResetSentMessage(null);
          }}
          className="mt-5 inline-flex w-full items-center justify-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-[#1D63DC]"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour à la connexion
        </button>
      </form>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="text-center">
        <div className="mx-auto inline-flex items-center rounded-2xl bg-[#071124] px-4 py-2 shadow-sm">
          <Image
            src="/images/logo-livret-express.png"
            alt="LIVRET EXPRESS"
            width={160}
            height={52}
            priority
            className="h-9 w-auto object-contain"
          />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">Se connecter</h1>
        <p className="mt-1 text-sm text-slate-600">
          Accédez à votre espace LIVRET EXPRESS ou au suivi de votre dossier.
        </p>
      </div>

      <div className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-sm font-medium text-slate-800"
          >
            Adresse e-mail
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="exemple@boutique.td"
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-[#1D63DC] focus:ring-2 focus:ring-[#1D63DC]/20"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-800"
            >
              Mot de passe
            </label>
            <button
              type="button"
              onClick={openForgotPassword}
              className="text-xs font-semibold text-[#1D63DC] underline-offset-2 hover:underline"
            >
              Mot de passe oublié ?
            </button>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-11 text-sm text-slate-900 outline-none focus:border-[#1D63DC] focus:ring-2 focus:ring-[#1D63DC]/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword
                  ? "Masquer le mot de passe"
                  : "Afficher le mot de passe"
              }
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            <p>{errorMessage}</p>
            <div className="flex flex-wrap gap-2">
              {needsConfirmationEmail && (
                <button
                  type="button"
                  disabled={resendingConfirmation}
                  onClick={() => void handleResendSignupEmail()}
                  className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-bold text-[#071124] hover:bg-red-100 disabled:opacity-50"
                >
                  {resendingConfirmation
                    ? "Envoi..."
                    : "Renvoyer l'e-mail de confirmation"}
                </button>
              )}
              <button
                type="button"
                onClick={openForgotPassword}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-[#1D63DC] hover:bg-slate-50"
              >
                Mot de passe oublié ?
              </button>
            </div>
            {confirmationFeedback && (
              <p className="text-xs font-semibold text-emerald-700">
                {confirmationFeedback}
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || !supabaseConfigured}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D63DC] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1751b8] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <LogIn className="h-4 w-4" />
          {isSubmitting ? "Connexion en cours..." : "Se connecter"}
        </button>
      </div>

      <p className="mt-6 text-center text-sm text-slate-600">
        Pas encore de compte partenaire ?{" "}
        <Link
          href="/inscription"
          className="font-bold text-[#1D63DC] underline-offset-2 hover:underline"
        >
          S’inscrire
        </Link>
      </p>
    </form>
  );
}
