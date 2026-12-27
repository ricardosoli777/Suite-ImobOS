import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ADAPTER_CONTRACT_VERSION,
  MODULE_ADAPTER_DEFINITIONS,
  collectSuiteModuleStatuses,
  probeModuleAdapter,
} from "../../../apps/core/lib/adapters/registry.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.dirname(path.dirname(path.dirname(__dirname)));

function startServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

test("1. contrato 200 autenticado válido retorna healthy, version, capabilities e directDbAccess=false", async () => {
  const srv = await startServer((req, res) => {
    if (req.headers.authorization !== "Bearer secret-ok-token") {
      res.writeHead(401);
      return res.end("unauthorized");
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        contractVersion: "1.0.0",
        status: "healthy",
        version: "0.11.9",
        capabilities: ["crm", "inbox"],
        observedAt: "2026-12-27T21:00:00.000Z",
        ignoredFakeMetric: 999999,
      })
    );
  });
  try {
    const snap = await probeModuleAdapter(
      {
        id: "klead",
        label: "CRM",
        subdomain: "crm",
        endpointUrl: srv.url,
        authToken: "secret-ok-token",
        disabled: false,
        timeoutMs: 1000,
      },
      { rootDomain: "imobos.win", cache: new Map(), nowMs: 1_767_000_000_000 }
    );
    assert.equal(snap.contractVersion, ADAPTER_CONTRACT_VERSION);
    assert.equal(snap.status, "healthy");
    assert.equal(snap.version, "0.11.9");
    assert.deepEqual(snap.capabilities, ["crm", "inbox"]);
    assert.equal(snap.stale, false);
    assert.equal(snap.directDbAccess, false);
    assert.equal(snap.url, "https://crm.imobos.win/");
    assert.equal("ignoredFakeMetric" in snap, false);
  } finally {
    await srv.close();
  }
});

test("2. falha de autenticação (401/403) retorna unavailable sem vazar token", async () => {
  const srv = await startServer((req, res) => {
    res.writeHead(req.url === "/403" ? 403 : 401);
    res.end("forbidden");
  });
  try {
    const secret = "TOP_SECRET_ADAPTER_TOKEN_99";
    for (const p of ["/401", "/403"]) {
      const snap = await probeModuleAdapter({
        id: "dmflow",
        label: "Automação",
        subdomain: "dmflow",
        endpointUrl: `${srv.url}${p}`,
        authToken: secret,
        disabled: false,
        timeoutMs: 1000,
      });
      assert.equal(snap.status, "unavailable");
      assert.equal(JSON.stringify(snap).includes(secret), false);
    }
  } finally {
    await srv.close();
  }
});

test("3. timeout real retorna unavailable com motivo claro", async () => {
  const srv = await startServer((req, res) => {
    setTimeout(() => {
      if (!res.writableEnded) {
        res.writeHead(200);
        res.end("{}");
      }
    }, 500);
  });
  try {
    const snap = await probeModuleAdapter({
      id: "studio",
      label: "Conteúdo",
      subdomain: "studio",
      endpointUrl: srv.url,
      authToken: "t",
      disabled: false,
      timeoutMs: 120,
    });
    assert.equal(snap.status, "unavailable");
    assert.match(snap.reason, /Tempo limite|indisponível/i);
  } finally {
    await srv.close();
  }
});

test("4. erro 503 não derruba coleta dos demais módulos", async () => {
  const srv = await startServer((req, res) => {
    if (req.url === "/ok") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ contractVersion: "1.0.0", status: "healthy", version: "1.0.0", capabilities: [] }));
    }
    res.writeHead(503);
    res.end("down");
  });
  try {
    const resp = await collectSuiteModuleStatuses({
      cache: new Map(),
      env: {
        NEXT_PUBLIC_SUITE_ROOT_DOMAIN: "imobos.win",
        IMOBOS_ADAPTER_STUDIO_URL: `${srv.url}/ok`,
        IMOBOS_ADAPTER_STUDIO_TOKEN: "tok",
        IMOBOS_ADAPTER_MADISON_URL: `${srv.url}/503`,
        IMOBOS_ADAPTER_MADISON_TOKEN: "tok",
      },
    });
    const byId = Object.fromEntries(resp.modules.map((m) => [m.moduleId, m]));
    assert.equal(byId.studio.status, "healthy");
    assert.equal(byId.madison.status, "unavailable");
    assert.equal(byId.klead.status, "unconfigured");
  } finally {
    await srv.close();
  }
});

test("5. cache válido vs cache expirado (stale=true, status=degraded)", async () => {
  let failNow = false;
  const srv = await startServer((req, res) => {
    if (failNow) {
      res.writeHead(503);
      return res.end("down");
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ contractVersion: "1.0.0", status: "healthy", version: "2.0.0", capabilities: ["ads"] }));
  });
  try {
    const cache = new Map();
    const cfg = {
      id: "madison",
      label: "Anúncios",
      subdomain: "ads",
      endpointUrl: srv.url,
      authToken: "tok",
      disabled: false,
      timeoutMs: 1000,
    };
    const t0 = 1_767_000_000_000;
    const first = await probeModuleAdapter(cfg, { cache, nowMs: t0, cacheTtlMs: 10_000 });
    assert.equal(first.status, "healthy");
    failNow = true;
    const withinTtl = await probeModuleAdapter(cfg, { cache, nowMs: t0 + 5_000, cacheTtlMs: 10_000 });
    assert.equal(withinTtl.status, "healthy");
    assert.equal(withinTtl.stale, false);
    const expired = await probeModuleAdapter(cfg, { cache, nowMs: t0 + 25_000, cacheTtlMs: 10_000 });
    assert.equal(expired.status, "degraded");
    assert.equal(expired.stale, true);
  } finally {
    await srv.close();
  }
});

test("6. payload fora do contrato versionado retorna degraded", async () => {
  const srv = await startServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ contractVersion: "9.9.9", status: "healthy" }));
  });
  try {
    const snap = await probeModuleAdapter({
      id: "oferta-ativa",
      label: "Prospecção",
      subdomain: "oferta",
      endpointUrl: srv.url,
      authToken: "tok",
      disabled: false,
      timeoutMs: 1000,
    });
    assert.equal(snap.status, "degraded");
    assert.match(snap.reason, /fora do contrato/i);
  } finally {
    await srv.close();
  }
});

test("7. adaptador desativado (reversão) retorna unavailable sem chamada HTTP", async () => {
  let called = false;
  const snap = await probeModuleAdapter(
    {
      id: "klead",
      label: "CRM",
      subdomain: "crm",
      endpointUrl: "http://127.0.0.1:9",
      authToken: "tok",
      disabled: true,
      timeoutMs: 500,
    },
    {
      fetchImpl: async () => {
        called = true;
        throw new Error("não deveria chamar fetch");
      },
    }
  );
  assert.equal(called, false);
  assert.equal(snap.status, "unavailable");
  assert.match(snap.reason, /desativado/i);
});

test("8. adaptador sem configuração retorna unconfigured sem chamada HTTP", async () => {
  let called = false;
  const snap = await probeModuleAdapter(
    {
      id: "studio",
      label: "Conteúdo",
      subdomain: "studio",
      endpointUrl: "",
      authToken: "",
      disabled: false,
      timeoutMs: 500,
    },
    {
      fetchImpl: async () => {
        called = true;
        throw new Error("não deveria chamar fetch");
      },
    }
  );
  assert.equal(called, false);
  assert.equal(snap.status, "unconfigured");
});

test("9. ordem oficial dos 5 módulos e ausência de acesso direto a banco em apps/core", () => {
  assert.deepEqual(
    MODULE_ADAPTER_DEFINITIONS.map((d) => d.id),
    ["studio", "madison", "dmflow", "klead", "oferta-ativa"]
  );
  const forbiddenImport = /\bfrom\s+["'](?:pg|prisma|@prisma\/client|sqlite3|better-sqlite3|drizzle-orm)/;
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(ts|tsx|mjs|js)$/.test(entry.name)) {
        const content = fs.readFileSync(full, "utf8");
        assert.doesNotMatch(content, forbiddenImport, `${full} não pode importar driver de banco`);
      }
    }
  }
  walk(path.join(repoRoot, "apps/core"));
});
