import { NextResponse } from "next/server";
import { fetchYouTubeSummary } from "@/lib/operational-probe";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (isCoreOidcEnabled() && !getCoreSessionFromRequest(req)) {
    return NextResponse.json({ error: "Sessão necessária." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const res = await fetchYouTubeSummary();
  return NextResponse.json(res, { status: res.ok ? 200 : 502, headers: { "Cache-Control": "no-store" } });
}
