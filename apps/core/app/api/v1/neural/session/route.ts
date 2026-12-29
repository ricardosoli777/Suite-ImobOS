import { NextResponse } from "next/server";
import {
  DEFAULT_MALE_VOICE,
  NEURAL_SYSTEM_INSTRUCTION,
  WS_BIDI_URL,
  discoverLiveModels,
  extractGeminiApiKey,
  pickVoice,
  sanitizeSecretMessage,
} from "@/lib/neural-config";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const apiKey = extractGeminiApiKey(req);
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "Informe sua chave GEMINI_API_KEY (botão Chave Gemini no topo) para falar ao vivo.",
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

  const chosenVoice = pickVoice(body?.voice ?? DEFAULT_MALE_VOICE);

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

    return NextResponse.json(
      {
        transport: "websocket",
        model: info.liveModels[0],
        voice: chosenVoice,
        wsUrl: WS_BIDI_URL,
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
      { error: `Falha ao descobrir modelo Live: ${message}` },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }
}
