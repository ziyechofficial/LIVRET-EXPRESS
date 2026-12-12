import type { Metadata } from "next";
import { SuiviIndexPublicView } from "@/components/tracking/suivi-public-views";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Suivi public d'un colis",
};

export default function SuiviIndexPage() {
  const supabaseConfigured = isSupabaseConfigured();
  return <SuiviIndexPublicView supabaseConfigured={supabaseConfigured} />;
}
