import { CheckCircle2, PackageCheck, ShieldCheck, Smartphone } from "lucide-react";

const TECHNICAL_PILLARS = [
  {
    icon: PackageCheck,
    title: "Socle Next.js & TypeScript",
    description:
      "Structure App Router en français avec typage strict et préparation des espaces métier.",
  },
  {
    icon: Smartphone,
    title: "Ordinateur, Mobile & PWA",
    description:
      "Interface responsive Tailwind CSS et manifeste PWA prêt pour installation sur téléphone.",
  },
  {
    icon: ShieldCheck,
    title: "Sécurité & Rôles prêts",
    description:
      "Base des 7 profils officiels (sans profil Magasinier séparé) et clients Supabase SSR isolés.",
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-brand-surface px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <header className="rounded-3xl bg-brand-forest p-8 text-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-lg font-extrabold tracking-wide">
              <span>LIVRET</span>
              <span className="text-brand-orange-amber">EXPRESS</span>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-emerald/20 px-3 py-1 text-xs font-semibold text-emerald-100">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              Étape 1 — Socle technique prêt
            </span>
          </div>

          <h1 className="mt-6 text-2xl font-bold leading-tight sm:text-3xl">
            Plateforme de gestion logistique et de livraison pour les commerçants au Tchad
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-emerald-100/90 sm:text-base">
            Le socle technique de départ est en place. Les inscriptions, la validation KYC,
            les abonnements et les tableaux de bord seront ajoutés lors des prochaines étapes.
          </p>
        </header>

        <section className="grid gap-4 sm:grid-cols-3">
          {TECHNICAL_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-emerald-soft text-brand-forest">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="font-semibold text-slate-900">{item.title}</h2>
                <p className="mt-1.5 text-sm text-slate-600">{item.description}</p>
              </div>
            );
          })}
        </section>

        <section className="rounded-2xl border border-orange-200 bg-brand-orange-soft/60 p-5 text-sm text-slate-800">
          <p className="font-semibold text-brand-forest">
            Éléments visuels et connexions en attente :
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
            <li>
              Logo officiel : déposer le fichier source original dans{" "}
              <code className="rounded bg-white px-1.5 py-0.5 text-xs">
                public/images/logo-livret-express.png
              </code>
              .
            </li>
            <li>
              Icônes d’installation mobile (PWA) : déposer{" "}
              <code className="rounded bg-white px-1.5 py-0.5 text-xs">
                icon-192x192.png
              </code>{" "}
              et{" "}
              <code className="rounded bg-white px-1.5 py-0.5 text-xs">
                icon-512x512.png
              </code>{" "}
              dans{" "}
              <code className="rounded bg-white px-1.5 py-0.5 text-xs">
                public/icons/
              </code>
              .
            </li>
            <li>
              Variables d’environnement Supabase : à renseigner dans{" "}
              <code className="rounded bg-white px-1.5 py-0.5 text-xs">
                .env.local
              </code>{" "}
              lors de l’étape de connexion.
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}
