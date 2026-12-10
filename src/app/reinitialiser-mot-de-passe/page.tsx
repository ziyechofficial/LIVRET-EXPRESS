import type { Metadata } from "next";
import { BrandHeader } from "@/components/brand/brand-header";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Réinitialiser le mot de passe",
};

export default function ReinitialiserMotDePassePage() {
  const supabaseConfigured = isSupabaseConfigured();

  return (
    <div className="min-h-screen bg-brand-surface">
      <BrandHeader currentPath="/connexion" />
      <main className="mx-auto max-w-md px-4 py-10 sm:px-6">
        {!supabaseConfigured && (
          <div className="mb-6">
            <SupabaseNotice context="La réinitialisation nécessite un projet Supabase actif." />
          </div>
        )}
        <ResetPasswordForm supabaseConfigured={supabaseConfigured} />
      </main>
    </div>
  );
}
