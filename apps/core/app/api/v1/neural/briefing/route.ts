import { NextResponse } from "next/server";
import { collectExecutiveBriefing } from "@/lib/operational-probe";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (isCoreOidcEnabled() && !getCoreSessionFromRequest(req)) {
    return NextResponse.json(
      { error: "Sessão necessária. Faça login novamente." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const url = new URL(req.url);
  const hours = Number(url.searchParams.get("hours") ?? 24) || 24;
  const datePreset = (url.searchParams.get("date_preset") ?? "last_7d").trim();
  const sync = url.searchParams.get("sincronizar") !== "0";
  const turno = (url.searchParams.get("turno") ?? "todos").trim();
  const briefing = await collectExecutiveBriefing({ hours, datePreset, sync, turno });
  return NextResponse.json(briefing, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
