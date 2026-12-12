import type { Metadata } from "next";
import { BrandHeader } from "@/components/brand/brand-header";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { SupabaseNotice } from "@/components/ui/supabase-notice";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Réinitialiser le mot de passe",
};

function firstString(value: string | string[] | undefined): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

export default async function ReinitialiserMotDePassePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const supabaseConfigured = isSupabaseConfigured();
  const params = searchParams ? await searchParams : undefined;
  const initialErrorCode = firstString(params?.erreur);

  return (
    <div className="min-h-screen bg-brand-surface">
      <BrandHeader currentPath="/connexion" />
      <main className="mx-auto max-w-md px-4 py-10 sm:px-6">
        {!supabaseConfigured && (
          <div className="mb-6">
            <SupabaseNotice />
          </div>
        )}
        <ResetPasswordForm
          supabaseConfigured={supabaseConfigured}
          initialErrorCode={initialErrorCode}
        />
      </main>
    </div>
  );
}
