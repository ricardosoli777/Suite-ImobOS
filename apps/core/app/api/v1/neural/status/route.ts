import { NextResponse } from "next/server";
import { collectSuiteModuleStatuses } from "@/lib/adapters/registry";

export const dynamic = "force-dynamic";

const LOCAL_PROBES = [
  { id: "studio", label: "Conteúdo", subdomain: "studio.imobos.win", port: 4600, url: "http://127.0.0.1:4600/" },
  { id: "ads", label: "Anúncios", subdomain: "ads.imobos.win", port: 3002, url: "http://127.0.0.1:3002/" },
  { id: "dmflow", label: "Automação", subdomain: "dmflow.imobos.win", port: 3003, url: "http://127.0.0.1:3003/" },
  { id: "klead", label: "CRM", subdomain: "crm.imobos.win", port: 3001, url: "http://127.0.0.1:3001/" },
  { id: "oferta-ativa", label: "Prospecção", subdomain: "oferta.imobos.win", port: 8010, url: "http://127.0.0.1:8010/" },
] as const;

const ADAPTER_ID_TO_NAV_ID: Readonly<Record<string, string>> = {
  studio: "studio",
  madison: "ads",
  dmflow: "dmflow",
  klead: "klead",
  "oferta-ativa": "oferta-ativa",
};

function isLocalHostHeader(hostHeader: string): boolean {
  const host = hostHeader.toLowerCase().split(":")[0];
  return host === "localhost" || host === "127.0.0.1" || host === "::1";
}

async function probeLocal(target: (typeof LOCAL_PROBES)[number]) {
  const started = Date.now();
  try {
    const res = await fetch(target.url, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(700),
      cache: "no-store",
    });
    const latencyMs = Date.now() - started;
    const online = res.status > 0 && res.status < 500;
    return {
      id: target.id,
      label: target.label,
      subdomain: target.subdomain,
      port: target.port,
      status: online ? "online" : "degraded",
      httpStatus: res.status,
      latencyMs,
    };
  } catch {
    return {
      id: target.id,
      label: target.label,
      subdomain: target.subdomain,
      port: target.port,
      status: "offline",
      httpStatus: null,
      latencyMs: null,
    };
  }
}

export async function GET(req: Request) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
  if (isLocalHostHeader(host)) {
    const modules = await Promise.all(LOCAL_PROBES.map(probeLocal));
    const onlineCount = modules.filter((m) => m.status === "online").length;
    return NextResponse.json(
      {
        checkedAt: new Date().toISOString(),
        environment: "local",
        onlineCount,
        totalCount: modules.length,
        modules,
        note: "Verificação somente leitura das portas locais. Métricas reais da Meta, leads e inbox exigem VPS + PostgreSQL + Keycloak.",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const health = await collectSuiteModuleStatuses();
  const modules = health.modules.map((m) => ({
    id: ADAPTER_ID_TO_NAV_ID[m.moduleId] ?? m.moduleId,
    label: m.label,
    subdomain: m.url.replace(/^https?:\/\//, "").replace(/\/$/, ""),
    port: null,
    status: m.status === "healthy" ? "online" : m.status === "degraded" ? "degraded" : "offline",
    httpStatus: null,
    latencyMs: null,
  }));
  const onlineCount = modules.filter((m) => m.status === "online").length;

  return NextResponse.json(
    {
      checkedAt: health.observedAt,
      environment: "production",
      onlineCount,
      totalCount: modules.length,
      modules,
      note: "Estado somente leitura reportado pelos adaptadores versionados v1.",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
