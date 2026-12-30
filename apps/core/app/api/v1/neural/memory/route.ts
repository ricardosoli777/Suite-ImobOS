import { NextResponse } from "next/server";
import {
  clearZodMemories,
  listZodMemories,
  removeZodMemory,
  resolveZodOwnerKey,
  saveZodMemory,
} from "@/lib/core-vault";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

export const dynamic = "force-dynamic";

function resolveAuthorizedOwner(req: Request): { ownerKey: string } | { error: NextResponse } {
  const session = getCoreSessionFromRequest(req);
  if (isCoreOidcEnabled() && !session) {
    return {
      error: NextResponse.json(
        { error: "Sessão necessária. Faça login novamente." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }
  return { ownerKey: resolveZodOwnerKey(session) };
}

export async function GET(req: Request) {
  const auth = resolveAuthorizedOwner(req);
  if ("error" in auth) return auth.error;
  return NextResponse.json(
    { ok: true, memories: listZodMemories(auth.ownerKey) },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const auth = resolveAuthorizedOwner(req);
  if ("error" in auth) return auth.error;

  let body: { text?: unknown; category?: unknown } = {};
  try {
    body = (await req.json()) as { text?: unknown; category?: unknown };
  } catch {
    body = {};
  }

  const text = typeof body.text === "string" ? body.text : "";
  if (!text.trim()) {
    return NextResponse.json(
      { error: "Informe o aprendizado a ser salvo." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const result = saveZodMemory(auth.ownerKey, {
      text,
      category: typeof body.category === "string" ? body.category : undefined,
    });
    return NextResponse.json(
      { ok: true, ...result },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Erro ao salvar memória." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = resolveAuthorizedOwner(req);
  if ("error" in auth) return auth.error;

  let body: { id?: unknown; term?: unknown; clearAll?: unknown } = {};
  try {
    body = (await req.json()) as { id?: unknown; term?: unknown; clearAll?: unknown };
  } catch {
    body = {};
  }

  if (body.clearAll === true) {
    const removed = clearZodMemories(auth.ownerKey);
    return NextResponse.json(
      { ok: true, removed, remaining: 0 },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const url = new URL(req.url);
  const id = typeof body.id === "string" ? body.id : url.searchParams.get("id") ?? "";
  const term = typeof body.term === "string" ? body.term : url.searchParams.get("term") ?? "";
  if (!id.trim() && !term.trim()) {
    return NextResponse.json(
      { error: "Informe id, term ou clearAll=true para remover." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const result = removeZodMemory(auth.ownerKey, { id, term });
  return NextResponse.json(
    { ok: true, ...result },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
