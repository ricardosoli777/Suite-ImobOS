import { NextResponse } from "next/server";
import { getNeuralPublicConfig } from "@/lib/core-vault";
import {
  NEURAL_SYSTEM_INSTRUCTION,
  WS_BIDI_CONSTRAINED_URL,
  discoverLiveModels,
  extractGeminiApiKey,
  mintBidiEphemeralToken,
  pickVoice,
  sanitizeSecretMessage,
} from "@/lib/neural-config";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (isCoreOidcEnabled() && !getCoreSessionFromRequest(req)) {
    return NextResponse.json(
      { error: "Sessão necessária. Faça login novamente." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const apiKey = extractGeminiApiKey(req);
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "Salve sua chave Gemini (botão ⚙ Chave Gemini no topo) para falar ao vivo.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: { voice?: string } = {};
  try {
    body = (await req.json()) as { voice?: string };
  } catch {
    body = {};
  }

  const savedVoice = getNeuralPublicConfig().voice;
  const chosenVoice = pickVoice(body?.voice ?? savedVoice);

  try {
    const info = await discoverLiveModels(apiKey);
    if (info.liveModels.length === 0) {
      return NextResponse.json(
        {
          error:
            "Sua chave é válida, mas não retornou nenhum modelo Live (bidiGenerateContent) habilitado neste projeto.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const ephemeral = await mintBidiEphemeralToken(apiKey);
    return NextResponse.json(
      {
        transport: "websocket",
        authMode: "ephemeral",
        authToken: ephemeral.token,
        expireTime: ephemeral.expireTime,
        model: info.liveModels[0],
        voice: chosenVoice,
        wsUrl: WS_BIDI_CONSTRAINED_URL,
        systemInstruction: NEURAL_SYSTEM_INSTRUCTION,
        availableLiveModels: info.liveModels,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const rawStatus = (err as { status?: number })?.status;
    const status = rawStatus && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502;
    const message = sanitizeSecretMessage(
      err instanceof Error ? err.message : "erro",
      [apiKey]
    );
    return NextResponse.json(
      { error: `Falha ao iniciar sessão Live: ${message}` },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }
}
