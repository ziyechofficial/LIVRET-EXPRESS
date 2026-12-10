import { AlertTriangle } from "lucide-react";

interface SupabaseNoticeProps {
  context?: string;
}

/**
 * Affiche un avertissement clair lorsque les variables d'environnement Supabase
 * ne sont pas encore configurées, sans jamais simuler d'opération réussie.
 */
export function SupabaseNotice({ context }: SupabaseNoticeProps) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-brand-orange" />
        <div className="space-y-1">
          <p className="font-semibold">
            Configuration Supabase requise avant utilisation réelle
          </p>
          <p className="text-amber-900/90">
            {context ??
              "Aucune connexion à Supabase n'est configurée dans cet environnement."}
            {" "}
            Les variables{" "}
            <code className="rounded bg-white px-1.5 py-0.5 text-xs">
              NEXT_PUBLIC_SUPABASE_URL
            </code>{" "}
            et{" "}
            <code className="rounded bg-white px-1.5 py-0.5 text-xs">
              NEXT_PUBLIC_SUPABASE_ANON_KEY
            </code>{" "}
            doivent être renseignées dans{" "}
            <code className="rounded bg-white px-1.5 py-0.5 text-xs">
              .env.local
            </code>{" "}
            et les migrations SQL doivent être appliquées sur votre projet Supabase
            pour enregistrer les comptes, stocker les pièces KYC dans l’espace privé et
            valider les dossiers.
          </p>
        </div>
      </div>
    </div>
  );
}
