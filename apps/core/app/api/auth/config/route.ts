import { NextResponse } from "next/server";
import { isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      enabled: isCoreOidcEnabled(),
      providerLabel: "imobOS (SSO)",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
