"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Mail,
} from "lucide-react";
import { AUTH_TRANSLATIONS } from "@/lib/i18n/app-translations";
import { useAppLanguage } from "@/lib/i18n/translations";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getAuthRedirectUrl } from "@/lib/supabase/config";
import { loginSchema } from "@/schemas/kyc";

interface LoginFormProps {
  supabaseConfigured: boolean;
  initialErrorCode?: string | null;
  initialForgotOpen?: boolean;
}

type CallbackErrorKey = keyof typeof AUTH_TRANSLATIONS.fr.callbackErrors;

function isKnownCallbackError(
  code: string | null | undefined
): code is CallbackErrorKey {
  return (
    code === "lien_expire" ||
    code === "lien_invalide" ||
    code === "confirmation_invalide" ||
    code === "session_absente" ||
    code === "configuration"
  );
}

export function LoginForm({
  supabaseConfigured,
  initialErrorCode = null,
  initialForgotOpen = false,
}: LoginFormProps) {
  const router = useRouter();
  const lang = useAppLanguage();
  const t = AUTH_TRANSLATIONS[lang];
  const isRtl = lang === "ar";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [showForgotOption, setShowForgotOption] = useState(
    Boolean(initialForgotOpen) ||
      initialErrorCode === "lien_expire" ||
      initialErrorCode === "lien_invalide"
  );
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    if (isKnownCallbackError(initialErrorCode)) {
      return AUTH_TRANSLATIONS.fr.callbackErrors[initialErrorCode];
    }
    return null;
  });
  const [errorCallbackKey, setErrorCallbackKey] =
    useState<CallbackErrorKey | null>(
      isKnownCallbackError(initialErrorCode) ? initialErrorCode : null
    );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [forgotMode, setForgotMode] = useState(Boolean(initialForgotOpen));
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

  useEffect(() => {
    if (errorCallbackKey) {
      setErrorMessage(t.callbackErrors[errorCallbackKey]);
    }
  }, [errorCallbackKey, t]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const cooldownMinutesPart = Math.floor(cooldownSeconds / 60);
  const cooldownSecondsPart = cooldownSeconds % 60;

  const displayedError =
    cooldownSeconds > 0
      ? t.rateLimitedMessage(cooldownMinutesPart, cooldownSecondsPart)
      : errorMessage;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (cooldownSeconds > 0) return;

    setErrorMessage(null);
    setErrorCallbackKey(null);
    setNeedsConfirmationEmail(null);
    setConfirmationFeedback(null);

    if (!supabaseConfigured) {
      setErrorMessage(t.serviceUnavailable);
      return;
    }

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMessage(t.invalidInput);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: parsed.data.email,
          password: parsed.data.password,
        }),
      });

      const payload = (await response.json().catch(() => null)) as {
        ok?: boolean;
        redirectTo?: string;
        errorCode?: string;
        failedCount?: number;
        remainingAttempts?: number;
        retryAfterSeconds?: number;
        suggestForgotPassword?: boolean;
        email?: string;
      } | null;

      if (!response.ok || !payload?.ok) {
        const code = payload?.errorCode;

        if (code === "supabase_unconfigured") {
          setErrorMessage(t.serviceUnavailable);
          return;
        }

        if (code === "invalid_input") {
          setErrorMessage(t.invalidInput);
          return;
        }

        if (code === "email_not_confirmed") {
          setNeedsConfirmationEmail(
            payload?.email ?? parsed.data.email.trim().toLowerCase()
          );
          setErrorMessage(t.emailNotConfirmed);
          return;
        }

        const nextFailed =
          typeof payload?.failedCount === "number"
            ? payload.failedCount
            : failedAttempts + 1;
        setFailedAttempts(nextFailed);

        if (nextFailed >= 3 || payload?.suggestForgotPassword) {
          setShowForgotOption(true);
        }

        if (response.status === 429 || code === "rate_limited") {
          const waitSec =
            typeof payload?.retryAfterSeconds === "number" &&
            payload.retryAfterSeconds > 0
              ? payload.retryAfterSeconds
              : 600;
          setCooldownSeconds(waitSec);
          setShowForgotOption(true);
          return;
        }

        // 1 ou 2 échecs : message neutre uniquement (sans suggestion Mot de passe oublié).
        if (nextFailed < 3) {
          setErrorMessage(t.invalidCredentials);
          return;
        }

        const remaining =
          typeof payload?.remainingAttempts === "number"
            ? payload.remainingAttempts
            : Math.max(0, 5 - nextFailed);
        setErrorMessage(
          remaining > 0
            ? `${t.invalidCredentials} ${t.attemptsRemaining(remaining)}`
            : t.invalidCredentials
        );
        return;
      }

      setFailedAttempts(0);
      setCooldownSeconds(0);
      router.push(payload.redirectTo || "/statut-compte");
      router.refresh();
    } catch {
      setErrorMessage(t.serviceUnavailable);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendSignupEmail = async () => {
    if (!needsConfirmationEmail || !supabaseConfigured) return;
    setResendingConfirmation(true);
    setConfirmationFeedback(null);
    setErrorMessage(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: needsConfirmationEmail,
        options: {
          emailRedirectTo: getAuthRedirectUrl("/inscription"),
        },
      });
      if (error) {
        if (/rate\s*limit|too\s*many|over_email_send_rate_limit/i.test(error.message)) {
          setErrorMessage(t.resendRateLimited);
        } else if (/smtp|bounce|mailer|error\s*sending/i.test(error.message)) {
          setErrorMessage(t.resendConfigError);
        } else {
          setErrorMessage(t.resendError);
        }
        return;
      }
      setConfirmationFeedback(
        t.resendConfirmationSuccess(needsConfirmationEmail)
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
      setResetError(t.serviceUnavailable);
      return;
    }

    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setResetError(t.resetEmailInvalid);
      return;
    }

    setResetSending(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: getAuthRedirectUrl("/reinitialiser-mot-de-passe"),
      });

      if (error) {
        if (/rate\s*limit|too\s*many|over_email_send_rate_limit/i.test(error.message)) {
          setResetError(t.resetRateLimitError);
        } else if (/smtp|bounce|mailer|error\s*sending/i.test(error.message)) {
          setResetError(t.resetConfigError);
        } else {
          setResetError(t.resetGenericError);
        }
        return;
      }

      setResetSentMessage(t.resetSentSuccess);
    } finally {
      setResetSending(false);
    }
  };

  if (forgotMode) {
    return (
      <form
        dir={isRtl ? "rtl" : "ltr"}
        onSubmit={handleResetPasswordRequest}
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#1D63DC]">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            {t.forgotTitle}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">{t.forgotSubtitle}</p>
        </div>

        <div className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="reset-email"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              {t.emailLabel}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="reset-email"
                type="email"
                dir="ltr"
                autoComplete="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder={t.emailPlaceholder}
                className="w-full rounded-xl border border-slate-300 bg-white py-3 pe-4 ps-10 text-sm text-slate-900 outline-none focus:border-[#1D63DC] focus:ring-2 focus:ring-[#1D63DC]/20"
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
            {resetSending ? t.sendingResetLink : t.sendResetLink}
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
          <ArrowLeft className={`h-4 w-4 ${isRtl ? "rotate-180" : ""}`} />
          {t.backToLogin}
        </button>
      </form>
    );
  }

  return (
    <form
      dir={isRtl ? "rtl" : "ltr"}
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
        <h1 className="mt-4 text-2xl font-bold text-slate-900">
          {t.loginTitle}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{t.loginSubtitle}</p>
      </div>

      <div className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-sm font-medium text-slate-800"
          >
            {t.emailLabel}
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-email"
              type="email"
              dir="ltr"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.emailPlaceholder}
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pe-4 ps-10 text-sm text-slate-900 outline-none focus:border-[#1D63DC] focus:ring-2 focus:ring-[#1D63DC]/20"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-800"
            >
              {t.passwordLabel}
            </label>
            {showForgotOption && (
              <button
                type="button"
                onClick={openForgotPassword}
                className="text-xs font-semibold text-[#1D63DC] underline-offset-2 hover:underline"
              >
                {t.forgotLink}
              </button>
            )}
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-300 bg-white py-3 pe-11 ps-10 text-sm text-slate-900 outline-none focus:border-[#1D63DC] focus:ring-2 focus:ring-[#1D63DC]/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? t.hidePassword : t.showPassword}
              className="absolute end-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {(displayedError || confirmationFeedback) && (
          <div
            role="alert"
            className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {displayedError && <p>{displayedError}</p>}

            {showForgotOption &&
              (failedAttempts >= 3 || cooldownSeconds > 0) &&
              !needsConfirmationEmail && (
                <div className="space-y-1.5 border-t border-red-200/70 pt-2">
                  <p className="text-xs font-medium text-red-800">
                    {t.forgotSuggestionAfter3}
                  </p>
                  <button
                    type="button"
                    onClick={openForgotPassword}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#1D63DC] hover:bg-slate-50"
                  >
                    {t.forgotLink}
                  </button>
                </div>
              )}

            {needsConfirmationEmail && (
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={resendingConfirmation}
                  onClick={() => void handleResendSignupEmail()}
                  className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs font-bold text-[#071124] hover:bg-red-100 disabled:opacity-50"
                >
                  {resendingConfirmation
                    ? t.resendingConfirmationBtn
                    : t.resendConfirmationBtn}
                </button>
              </div>
            )}

            {confirmationFeedback && (
              <p className="text-xs font-semibold text-emerald-700">
                {confirmationFeedback}
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || !supabaseConfigured || cooldownSeconds > 0}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D63DC] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1751b8] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <LogIn className="h-4 w-4" />
          {isSubmitting ? t.submittingLogin : t.submitLogin}
        </button>
      </div>

      <p className="mt-6 text-center text-sm text-slate-600">
        {t.noAccountYet}{" "}
        <Link
          href="/inscription"
          className="font-bold text-[#1D63DC] underline-offset-2 hover:underline"
        >
          {t.signUpLink}
        </Link>
      </p>
    </form>
  );
}
