import { NextResponse } from "next/server";
import { collectLiveConnections } from "@/lib/connections-probe";
import { getNeuralPublicConfig } from "@/lib/core-vault";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (isCoreOidcEnabled() && !getCoreSessionFromRequest(req)) {
    return NextResponse.json(
      { error: "Sessão necessária. Faça login novamente." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const neuralConfig = getNeuralPublicConfig();
  const payload = await collectLiveConnections({
    neuralConfig: { hasApiKey: neuralConfig.hasSavedKey, voice: neuralConfig.voice },
  });

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
