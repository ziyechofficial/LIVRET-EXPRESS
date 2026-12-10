import type { Metadata } from "next";
import { BrandHeader } from "@/components/brand/brand-header";
import { LoginForm } from "@/components/auth/login-form";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Connexion",
};

export default function ConnexionPage() {
  const supabaseConfigured = isSupabaseConfigured();

  return (
    <div className="min-h-screen bg-brand-surface">
      <BrandHeader currentPath="/connexion" />
      <main className="mx-auto max-w-md px-4 py-10 sm:px-6">
        {!supabaseConfigured && (
          <div className="mb-6">
            <SupabaseNotice context="La connexion nécessite un projet Supabase actif." />
          </div>
        )}
        <LoginForm supabaseConfigured={supabaseConfigured} />
      </main>
    </div>
  );
}
