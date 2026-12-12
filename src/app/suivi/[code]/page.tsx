import type { Metadata } from "next";
import {
  SuiviCodePublicView,
  type PublicTrackingPayload,
} from "@/components/tracking/suivi-public-views";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Suivi du colis",
};

export default async function SuiviCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const normalizedCode = decodeURIComponent(code).trim().toUpperCase();
  const supabaseConfigured = isSupabaseConfigured();

  if (!supabaseConfigured) {
    return (
      <SuiviCodePublicView
        supabaseConfigured={false}
        normalizedCode={normalizedCode}
        tracking={{ found: false }}
        hasError={false}
      />
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: rawResult, error } = await supabase.rpc(
    "get_public_parcel_tracking",
    { p_tracking_code: normalizedCode }
  );

  const tracking = (rawResult as PublicTrackingPayload | null) ?? {
    found: false,
  };

  return (
    <SuiviCodePublicView
      supabaseConfigured={true}
      normalizedCode={normalizedCode}
      tracking={tracking}
      hasError={Boolean(error)}
    />
  );
}
