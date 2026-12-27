import { NextResponse } from "next/server";
import { collectSuiteModuleStatuses } from "@/lib/adapters/registry";

export const dynamic = "force-dynamic";

export async function GET() {
  const payload = await collectSuiteModuleStatuses();
  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
