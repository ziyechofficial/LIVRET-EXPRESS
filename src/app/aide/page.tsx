import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { HelpFaqView } from "@/components/help/help-faq-view";
import { LandingNavbar } from "@/components/home/landing-navbar";
import { getOfficialSupportContacts } from "@/lib/support/contact-config";

export const metadata: Metadata = {
  title: "Aide & FAQ",
  description:
    "Centre d'aide officiel LIVRET EXPRESS : inscription KYC, abonnements, paiements, commandes, Shopify/YouCan, entrepôt et sécurité.",
};

export default function AidePage() {
  const supportContacts = getOfficialSupportContacts();

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FB] text-slate-900">
      <LandingNavbar activeHref="/aide" />
      <main className="flex-1">
        <HelpFaqView contacts={supportContacts} />
      </main>
      <footer className="border-t border-white/10 bg-[#071124] text-slate-200">
        <div className="mx-auto flex max-w-[1320px] flex-col items-start justify-between gap-4 px-4 py-6 text-xs sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5 font-bold">
              <Image
                src="/images/logo-livret-express.png"
                alt="LIVRET EXPRESS"
                width={132}
                height={42}
                className="h-7 w-auto object-contain"
              />
              <span className="font-normal text-slate-300">
                — Plateforme logistique et de livraison au Tchad
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
              {supportContacts.phone && (
                <a
                  href={`tel:${supportContacts.phone}`}
                  className="hover:text-[#F5B700]"
                >
                  Tél / WhatsApp : {supportContacts.phone}
                </a>
              )}
              {supportContacts.email && (
                <a
                  href={`mailto:${supportContacts.email}`}
                  className="hover:text-[#F5B700]"
                >
                  {supportContacts.email}
                </a>
              )}
              {supportContacts.facebookUrl && (
                <a
                  href={supportContacts.facebookUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#F5B700] hover:underline"
                >
                  Facebook
                </a>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/" className="hover:text-[#F5B700]">
              Accueil
            </Link>
            <Link href="/suivi" className="hover:text-[#F5B700]">
              Suivre un colis
            </Link>
            <Link href="/inscription" className="hover:text-[#F5B700]">
              S&apos;inscrire
            </Link>
            <Link href="/connexion" className="hover:text-[#F5B700]">
              Se connecter
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
