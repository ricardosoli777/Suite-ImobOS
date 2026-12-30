import { NextResponse } from "next/server";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const oidcEnabled = isCoreOidcEnabled();
  const session = getCoreSessionFromRequest(req);
  return NextResponse.json(
    {
      oidcEnabled,
      authenticated: Boolean(session),
      user: session
        ? {
            email: session.email,
            name: session.name,
            role: session.role,
          }
        : null,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
