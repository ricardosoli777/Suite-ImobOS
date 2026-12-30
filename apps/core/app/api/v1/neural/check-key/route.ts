import { NextResponse } from "next/server";
import {
  ALLOWED_MALE_VOICES,
  DEFAULT_MALE_VOICE,
  discoverLiveModels,
  extractGeminiApiKey,
  sanitizeSecretMessage,
} from "@/lib/neural-config";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (isCoreOidcEnabled() && !getCoreSessionFromRequest(req)) {
    return NextResponse.json(
      { ok: false, error: "Sessão necessária. Faça login novamente." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const apiKey = extractGeminiApiKey(req);
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "Cole sua chave Gemini no campo antes de testar." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const info = await discoverLiveModels(apiKey);
    return NextResponse.json(
      {
        ok: true,
        totalModels: info.totalModels,
        liveModels: info.liveModels,
        recommendedModel: info.liveModels[0] ?? null,
        recommendedVoice: DEFAULT_MALE_VOICE,
        allowedVoices: Array.from(ALLOWED_MALE_VOICES),
        hasLiveSupport: info.liveModels.length > 0,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const rawStatus = (err as { status?: number })?.status;
    const status = rawStatus && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502;
    const message = sanitizeSecretMessage(
      err instanceof Error ? err.message : "erro desconhecido",
      [apiKey]
    );
    return NextResponse.json(
      {
        ok: false,
        error: `Chave rejeitada ou sem acesso à Gemini API (${status}): ${message}`,
      },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }
}
