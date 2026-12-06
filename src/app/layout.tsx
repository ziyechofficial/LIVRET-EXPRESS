import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "LIVRET EXPRESS — Logistique & Livraison au Tchad",
    template: "%s | LIVRET EXPRESS",
  },
  description:
    "Plateforme professionnelle de gestion logistique, d'entrepôt et de livraison pour les commerçants au Tchad.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "LIVRET EXPRESS",
  },
};

export const viewport: Viewport = {
  themeColor: "#064E2B",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className="min-h-screen bg-brand-surface text-slate-900">
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
