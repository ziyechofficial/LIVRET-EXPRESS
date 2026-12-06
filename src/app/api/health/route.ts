import { NextResponse } from "next/server";

/**
 * Point de contrôle léger permettant de vérifier le bon démarrage du serveur Next.js.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    application: "LIVRET EXPRESS",
    etape: "socle-technique",
  });
}
