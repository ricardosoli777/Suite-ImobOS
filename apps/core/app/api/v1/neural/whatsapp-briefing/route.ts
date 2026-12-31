import { NextResponse } from "next/server";
import { sendMorningWhatsappBriefingNow } from "@/lib/briefing-scheduler";
import { getWhatsappBriefingConfig, saveWhatsappBriefingConfig } from "@/lib/core-vault";
import { listKleadWhatsappInstances } from "@/lib/mobo-actions";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (isCoreOidcEnabled() && !getCoreSessionFromRequest(req)) {
    return NextResponse.json({ error: "Sessão necessária." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const config = getWhatsappBriefingConfig();
  const instRes = await listKleadWhatsappInstances();
  const instances = instRes.ok && Array.isArray(instRes.data?.instances) ? instRes.data.instances : [];
  return NextResponse.json({ ok: true, config, instances }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  if (isCoreOidcEnabled() && !getCoreSessionFromRequest(req)) {
    return NextResponse.json({ error: "Sessão necessária." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (body.action === "send_now") {
    const out = await sendMorningWhatsappBriefingNow({
      turno: typeof body.turno === "string" ? body.turno : "todos",
      force: true,
    });
    return NextResponse.json(out, {
      status: out.ok ? 200 : 400,
      headers: { "Cache-Control": "no-store" },
    });
  }
  try {
    const config = saveWhatsappBriefingConfig({
      enabled: body.enabled !== undefined ? Boolean(body.enabled) : undefined,
      timeBrt: typeof body.timeBrt === "string" ? body.timeBrt : undefined,
      phone: typeof body.phone === "string" ? body.phone : undefined,
      clearPhone: body.clearPhone === true,
      instanceId: typeof body.instanceId === "string" ? body.instanceId : undefined,
    });
    return NextResponse.json({ ok: true, config }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Configuração inválida." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
