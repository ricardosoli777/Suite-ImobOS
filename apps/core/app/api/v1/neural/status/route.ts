import { NextResponse } from "next/server";
import { collectSuiteModuleStatuses } from "@/lib/adapters/registry";
import { getCoreSessionFromRequest, isCoreOidcEnabled } from "@/lib/oidc";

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

function getRootDomain(): string {
  const raw = (process.env.NEXT_PUBLIC_SUITE_ROOT_DOMAIN ?? "").trim().toLowerCase();
  return raw.replace(/^https?:\/\//, "").replace(/\/+$/, "") || "imobos.win";
}

function productionProbeUrl(navId: string, rootDomain: string): string {
  if (navId === "klead") return `https://crm.${rootDomain}/health`;
  if (navId === "dmflow") return `https://dmflow.${rootDomain}/api/health`;
  if (navId === "ads") return `https://ads.${rootDomain}/`;
  if (navId === "oferta-ativa") return `https://oferta.${rootDomain}/`;
  return `https://studio.${rootDomain}/`;
}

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

async function probeProductionEndpoint(url: string) {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    const latencyMs = Date.now() - started;
    const online = res.status >= 200 && res.status < 400;
    return {
      status: online ? ("online" as const) : res.status >= 500 ? ("degraded" as const) : ("offline" as const),
      httpStatus: res.status,
      latencyMs,
    };
  } catch {
    return {
      status: "offline" as const,
      httpStatus: null,
      latencyMs: null,
    };
  }
}

export async function GET(req: Request) {
  if (isCoreOidcEnabled() && !getCoreSessionFromRequest(req)) {
    return NextResponse.json(
      { error: "Sessão necessária. Faça login novamente." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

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

  const rootDomain = getRootDomain();
  const health = await collectSuiteModuleStatuses();
  const modules = await Promise.all(
    health.modules.map(async (m) => {
      const navId = ADAPTER_ID_TO_NAV_ID[m.moduleId] ?? m.moduleId;
      const subdomain = m.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
      if (m.status === "unconfigured") {
        const probe = await probeProductionEndpoint(productionProbeUrl(navId, rootDomain));
        return {
          id: navId,
          label: m.label,
          subdomain,
          port: null,
          status: probe.status,
          httpStatus: probe.httpStatus,
          latencyMs: probe.latencyMs,
        };
      }
      return {
        id: navId,
        label: m.label,
        subdomain,
        port: null,
        status: m.status === "healthy" ? "online" : m.status === "degraded" ? "degraded" : "offline",
        httpStatus: null,
        latencyMs: null,
      };
    })
  );
  const onlineCount = modules.filter((m) => m.status === "online").length;

  return NextResponse.json(
    {
      checkedAt: new Date().toISOString(),
      environment: "production",
      onlineCount,
      totalCount: modules.length,
      modules,
      note: "Estado somente leitura via adaptadores v1 com verificação HTTPS direta para módulos sem token de adaptador.",
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
