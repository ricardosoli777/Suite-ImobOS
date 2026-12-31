import { NextResponse } from "next/server";
import { manageStudioPublish } from "@/lib/mobo-actions";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (isCoreOidcEnabled() && !getCoreSessionFromRequest(req)) {
    return NextResponse.json({ error: "Sessão necessária." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const out = await manageStudioPublish(body);
  return NextResponse.json(out.ok ? out.data : { ok: false, error: out.error }, {
    status: out.ok ? out.status : out.status,
    headers: { "Cache-Control": "no-store" },
  });
}
