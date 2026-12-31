import { NextResponse } from "next/server";
import { fetchLeadsSummary } from "@/lib/operational-probe";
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
  const instanceId = (url.searchParams.get("instance_id") ?? "").trim();
  const result = await fetchLeadsSummary({ hours, instanceId });
  return NextResponse.json(result, {
    status: result.ok ? 200 : 502,
    headers: { "Cache-Control": "no-store" },
  });
}
