"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { AUTH_TRANSLATIONS } from "@/lib/i18n/app-translations";
import { useAppLanguage } from "@/lib/i18n/translations";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface ResetPasswordFormProps {
  supabaseConfigured: boolean;
  initialErrorCode?: string | null;
}

export function ResetPasswordForm({
  supabaseConfigured,
  initialErrorCode = null,
}: ResetPasswordFormProps) {
  const router = useRouter();
  const lang = useAppLanguage();
  const t = AUTH_TRANSLATIONS[lang];
  const isRtl = lang === "ar";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseConfigured || initialErrorCode) {
      setCheckingSession(false);
      return;
    }

    const supabase = createSupabaseBrowserClient();
    let mounted = true;

    const init = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (mounted && data.user) {
          setSessionReady(true);
        }
      } finally {
        if (mounted) {
          setCheckingSession(false);
        }
      }
    };

    void init();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!mounted) return;
        if (event === "PASSWORD_RECOVERY" || Boolean(session?.user)) {
          setSessionReady(true);
          setCheckingSession(false);
        }
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [supabaseConfigured, initialErrorCode]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!supabaseConfigured) {
      setErrorMessage(t.serviceUnavailable);
      return;
    }

    if (newPassword.length < 8) {
      setErrorMessage(t.passwordTooShort);
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage(t.passwordMismatch);
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setErrorMessage(t.updatePasswordError);
        return;
      }

      setSuccessMessage(t.updatePasswordSuccess);
      setTimeout(() => {
        router.push("/connexion");
      }, 1800);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="text-center">
        <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#1D63DC]">
          <KeyRound className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">
          {t.resetPageTitle}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">{t.resetPageSubtitle}</p>
      </div>

      {checkingSession ? (
        <p className="mt-6 text-center text-sm text-slate-500">
          {t.checkingLink}
        </p>
      ) : !sessionReady && !successMessage ? (
        <div className="mt-6 space-y-4">
          <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {initialErrorCode === "lien_expire"
              ? t.callbackErrors.lien_expire
              : initialErrorCode === "lien_invalide"
                ? t.callbackErrors.lien_invalide
                : t.missingOrExpiredLink}
          </p>
          <Link
            href="/connexion?recuperation=1"
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#1D63DC] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1751b8]"
          >
            {t.backToLogin}
          </Link>
        </div>
      ) : successMessage ? (
        <div className="mt-6 space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
          <Link
            href="/connexion"
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#1D63DC] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1751b8]"
          >
            {t.signInNowBtn}
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              {t.newPasswordLabel}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="new-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t.newPasswordPlaceholder}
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

          <div>
            <label
              htmlFor="confirm-password"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              {t.confirmPasswordLabel}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="confirm-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.confirmPasswordPlaceholder}
                className="w-full rounded-xl border border-slate-300 bg-white py-3 pe-4 ps-10 text-sm text-slate-900 outline-none focus:border-[#1D63DC] focus:ring-2 focus:ring-[#1D63DC]/20"
              />
            </div>
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#1D63DC] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1751b8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? t.savingPasswordBtn : t.savePasswordBtn}
          </button>
        </form>
      )}
    </div>
  );
}
