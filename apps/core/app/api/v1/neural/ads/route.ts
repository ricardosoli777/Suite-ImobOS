import { NextResponse } from "next/server";
import { fetchAdsSummary } from "@/lib/operational-probe";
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
  const datePreset = (url.searchParams.get("date_preset") ?? "last_7d").trim();
  const instanceId = (url.searchParams.get("instance_id") ?? "").trim();
  const result = await fetchAdsSummary({ datePreset, instanceId });
  return NextResponse.json(result, {
    status: result.ok ? 200 : 502,
    headers: { "Cache-Control": "no-store" },
  });
}
