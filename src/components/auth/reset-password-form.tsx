"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface ResetPasswordFormProps {
  supabaseConfigured: boolean;
}

export function ResetPasswordForm({
  supabaseConfigured,
}: ResetPasswordFormProps) {
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseConfigured) {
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

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "PASSWORD_RECOVERY" || Boolean(session?.user)) {
        setSessionReady(true);
        setCheckingSession(false);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [supabaseConfigured]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!supabaseConfigured) {
      setErrorMessage("Configuration Supabase manquante.");
      return;
    }

    if (newPassword.length < 8) {
      setErrorMessage(
        "Le nouveau mot de passe doit contenir au moins 8 caractères."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage("Les deux mots de passe ne correspondent pas.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setErrorMessage(
          "Impossible de mettre à jour le mot de passe. Le lien a peut-être expiré ; demandez un nouveau lien depuis la page de connexion."
        );
        return;
      }

      setSuccessMessage(
        "Votre mot de passe a bien été mis à jour. Vous pouvez maintenant vous connecter."
      );
      setTimeout(() => {
        router.push("/connexion");
      }, 1800);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="text-center">
        <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF4FF] text-[#1D63DC]">
          <KeyRound className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">
          Nouveau mot de passe
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Choisissez un mot de passe d’au moins 8 caractères pour sécuriser
          votre compte LIVRET EXPRESS.
        </p>
      </div>

      {checkingSession ? (
        <p className="mt-6 text-center text-sm text-slate-500">
          Vérification du lien de réinitialisation...
        </p>
      ) : !sessionReady && !successMessage ? (
        <div className="mt-6 space-y-4">
          <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Lien de réinitialisation manquant ou expiré. Demandez un nouveau
            lien depuis l’écran de connexion.
          </p>
          <Link
            href="/connexion"
            className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#1D63DC] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#1751b8]"
          >
            Retour à la connexion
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
            Se connecter maintenant
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Nouveau mot de passe
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="new-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 caractères"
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

          <div>
            <label
              htmlFor="confirm-password"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Confirmer le mot de passe
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="confirm-password"
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Retapez le mot de passe"
                className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-[#1D63DC] focus:ring-2 focus:ring-[#1D63DC]/20"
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
            {isSubmitting
              ? "Enregistrement..."
              : "Enregistrer le nouveau mot de passe"}
          </button>
        </form>
      )}
    </div>
  );
}
