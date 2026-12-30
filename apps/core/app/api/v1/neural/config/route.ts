import { NextResponse } from "next/server";
import {
  clearSavedGeminiApiKey,
  getNeuralPublicConfig,
  saveNeuralConfig,
} from "@/lib/core-vault";
import {
  discoverLiveModels,
  pickVoice,
  sanitizeSecretMessage,
} from "@/lib/neural-config";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

function unauthorizedIfNeeded(req: Request): NextResponse | null {
  if (isCoreOidcEnabled() && !getCoreSessionFromRequest(req)) {
    return NextResponse.json(
      { ok: false, error: "Sessão necessária. Faça login novamente." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  return null;
}

export async function GET(req: Request) {
  const denied = unauthorizedIfNeeded(req);
  if (denied) return denied;
  return NextResponse.json(
    { ok: true, ...getNeuralPublicConfig() },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function PUT(req: Request) {
  const denied = unauthorizedIfNeeded(req);
  if (denied) return denied;

  let body: { apiKey?: unknown; voice?: unknown } = {};
  try {
    body = (await req.json()) as { apiKey?: unknown; voice?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Corpo JSON inválido." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const cleanKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  const hasVoice = typeof body.voice === "string" && body.voice.trim().length > 0;
  const chosenVoice = hasVoice ? pickVoice(body.voice) : undefined;

  if (!cleanKey) {
    if (!hasVoice) {
      return NextResponse.json(
        { ok: false, error: "Informe a chave Gemini ou a voz desejada." },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    try {
      saveNeuralConfig({ voice: chosenVoice });
      return NextResponse.json(
        { ok: true, ...getNeuralPublicConfig() },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    } catch {
      return NextResponse.json(
        { ok: false, error: "Não foi possível salvar a preferência de voz no cofre." },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  try {
    const info = await discoverLiveModels(cleanKey);
    saveNeuralConfig({ apiKey: cleanKey, voice: chosenVoice });
    return NextResponse.json(
      {
        ok: true,
        ...getNeuralPublicConfig(),
        totalModels: info.totalModels,
        liveModels: info.liveModels,
        recommendedModel: info.liveModels[0] ?? null,
        hasLiveSupport: info.liveModels.length > 0,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    const rawStatus = (err as { status?: number })?.status;
    const status = rawStatus && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502;
    const message = sanitizeSecretMessage(
      err instanceof Error ? err.message : "erro desconhecido",
      [cleanKey],
    );
    return NextResponse.json(
      {
        ok: false,
        error: `Chave rejeitada ou sem acesso à Gemini API (${status}): ${message}`,
      },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function DELETE(req: Request) {
  const denied = unauthorizedIfNeeded(req);
  if (denied) return denied;
  try {
    clearSavedGeminiApiKey();
    return NextResponse.json(
      { ok: true, ...getNeuralPublicConfig() },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Não foi possível remover a chave salva." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
