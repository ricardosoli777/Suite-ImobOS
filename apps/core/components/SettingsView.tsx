"use client";

import { useEffect, useState, type CSSProperties } from "react";
import {
  DEFAULT_SUITE_ROOT_DOMAIN,
  DESIGN_SYSTEM_TOKENS_SHA256,
  DESIGN_SYSTEM_VERSION,
  SUITE_MODULES,
  type SuiteRole,
} from "@/lib/module-registry";
import type { ModulesHealthResponse } from "@/lib/adapters/types";
import {
  CheckIcon,
  CopyIcon,
  DatabaseOffIcon,
  GlobeIcon,
  RefreshIcon,
  ShieldIcon,
  TerminalIcon,
} from "@/components/SuiteIcons";

const ROLE_LABELS: Record<SuiteRole, string> = {
  superadmin: "Superadmin",
  admin: "Admin",
  manager: "Gerente",
  agent: "Agente",
};

const VALID_ROLES = Object.keys(ROLE_LABELS) as SuiteRole[];

function isSuiteRole(value: unknown): value is SuiteRole {
  return typeof value === "string" && VALID_ROLES.includes(value as SuiteRole);
}

export function SettingsView() {
  const [role, setRole] = useState<SuiteRole>("superadmin");
  const [copiedHash, setCopiedHash] = useState(false);
  const [livePayload, setLivePayload] = useState<ModulesHealthResponse | null>(null);
  const [loadingPayload, setLoadingPayload] = useState(false);
  const [payloadError, setPayloadError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("imobos_preview_role");
      if (isSuiteRole(saved)) {
        setRole(saved);
      }
    } catch {
      /* localStorage indisponível */
    }
  }, []);

  function handleRoleChange(next: SuiteRole) {
    setRole(next);
    try {
      window.localStorage.setItem("imobos_preview_role", next);
    } catch {
      /* ignorar erro de escrita local */
    }
    window.dispatchEvent(new CustomEvent("imobos:role-change", { detail: next }));
  }

  async function copySha() {
    try {
      await navigator.clipboard.writeText(DESIGN_SYSTEM_TOKENS_SHA256);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1600);
    } catch {
      /* clipboard indisponível */
    }
  }

  async function inspectEndpoint() {
    setLoadingPayload(true);
    setPayloadError(null);
    try {
      const res = await fetch("/api/v1/modules", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as ModulesHealthResponse;
      setLivePayload(json);
    } catch (err) {
      setPayloadError(err instanceof Error ? err.message : "Erro ao inspecionar endpoint");
    } finally {
      setLoadingPayload(false);
    }
  }

  return (
    <>
      <section className="imobos-hero-card" aria-labelledby="titulo-configuracoes">
        <div className="imobos-hero-copy">
          <span className="imobos-eyebrow">
            <span className="imobos-eyebrow-pulse" aria-hidden="true" />
            Diagnóstico local · Design System v{DESIGN_SYSTEM_VERSION}
          </span>
          <h1 id="titulo-configuracoes" className="imobos-page-title">
            Configurações e diagnóstico
          </h1>
          <p className="imobos-muted">
            Preferências de visualização, endereçamento oficial, contratos somente leitura e
            garantias arquiteturais do imobOS Neural. Identidade central (OIDC) e segredos pertencem às
            frentes <span className="imobos-mono">MP-019</span> e{" "}
            <span className="imobos-mono">MP-020</span>.
          </p>
        </div>
      </section>

      <div className="imobos-settings-grid">
        <section className="imobos-surface-card" aria-labelledby="card-enderecamento">
          <div className="imobos-pillar-head">
            <GlobeIcon width={18} height={18} />
            <h2 id="card-enderecamento" className="imobos-section-title">
              Endereçamento e localização
            </h2>
          </div>

          <div className="imobos-kv-list">
            <div className="imobos-kv-row">
              <span className="imobos-kv-label">Domínio raiz oficial (ADR-022)</span>
              <div className="imobos-kv-value imobos-mono">{DEFAULT_SUITE_ROOT_DOMAIN}</div>
            </div>
            <div className="imobos-kv-row">
              <span className="imobos-kv-label">Idioma principal</span>
              <div className="imobos-kv-value">Português do Brasil (pt-BR)</div>
            </div>
            <div className="imobos-kv-row">
              <span className="imobos-kv-label">Identidade & SSO</span>
              <div className="imobos-kv-value">
                Contratos OIDC definidos em MP-019 / homologação em MP-020
              </div>
            </div>
          </div>
        </section>

        <section className="imobos-surface-card" aria-labelledby="card-rbac">
          <div className="imobos-pillar-head">
            <ShieldIcon width={18} height={18} />
            <h2 id="card-rbac" className="imobos-section-title">
              Prévia de perfil (RBAC)
            </h2>
          </div>

          <p className="imobos-muted">
            Simule como o menu lateral se comporta para cada nível de acesso. A autorização real é
            validada via OIDC dentro de cada módulo.
          </p>

          <div className="imobos-kv-row" style={{ borderBottom: "none", paddingBottom: 0 }}>
            <label htmlFor="imobos-rbac-select" className="imobos-kv-label">
              Perfil ativo na prévia
            </label>
            <select
              id="imobos-rbac-select"
              aria-label="Selecionar perfil de prévia RBAC"
              className="imobos-select"
              value={role}
              onChange={(e) => handleRoleChange(e.target.value as SuiteRole)}
            >
              {VALID_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
        </section>
      </div>

      <section className="imobos-surface-card" aria-labelledby="card-design-system">
        <div className="imobos-pillar-head">
          <ShieldIcon width={18} height={18} />
          <h2 id="card-design-system" className="imobos-section-title">
            Fundação visual (Design System)
          </h2>
        </div>

        <div className="imobos-kv-list">
          <div className="imobos-kv-row">
            <span className="imobos-kv-label">Versão canônica sincronizada</span>
            <div className="imobos-kv-value imobos-mono">v{DESIGN_SYSTEM_VERSION}</div>
          </div>

          <div className="imobos-kv-row">
            <span className="imobos-kv-label">SHA-256 de tokens.json</span>
            <div className="imobos-kv-value">
              <span className="imobos-mono">{DESIGN_SYSTEM_TOKENS_SHA256}</span>
              <button
                type="button"
                className="imobos-copy-mini"
                onClick={copySha}
                aria-label="Copiar SHA-256 dos tokens"
                title={copiedHash ? "SHA-256 copiado!" : "Copiar SHA-256"}
              >
                {copiedHash ? <CheckIcon width={14} height={14} /> : <CopyIcon width={14} height={14} />}
              </button>
            </div>
          </div>

          <div className="imobos-kv-row">
            <span className="imobos-kv-label">Acentos de referência dos módulos (v0.2)</span>
            <div className="imobos-swatches">
              {SUITE_MODULES.map((mod) => (
                <span
                  key={mod.id}
                  className="imobos-swatch"
                  style={{ "--swatch-color": mod.accent ?? "var(--imobos-primary)" } as CSSProperties}
                >
                  <span className="imobos-swatch-dot" aria-hidden="true" />
                  <span>{mod.label}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="titulo-independencia">
        <div className="imobos-section-header">
          <h2 id="titulo-independencia" className="imobos-section-title">
            Garantias arquiteturais
          </h2>
          <span className="imobos-mono imobos-section-meta">Contratos MP-062 / MP-063</span>
        </div>

        <div className="imobos-pillars-grid">
          <div className="imobos-pillar-card">
            <div className="imobos-pillar-head">
              <GlobeIcon width={17} height={17} />
              <span>Subdomínios diretos, sem iframes</span>
            </div>
            <p className="imobos-muted">
              O imobOS Neural nunca é passagem obrigatória. Mesmo se o painel estiver indisponível, cada
              aplicativo continua operando normalmente no próprio subdomínio.
            </p>
          </div>

          <div className="imobos-pillar-card">
            <div className="imobos-pillar-head">
              <DatabaseOffIcon width={17} height={17} />
              <span>Isolamento total de dados</span>
            </div>
            <p className="imobos-muted">
              Bancos e regras de autorização permanecem exclusivos de cada módulo. Nenhum adaptador
              do imobOS Neural acessa tabelas externas (<span className="imobos-mono">directDbAccess: false</span>).
            </p>
          </div>

          <div className="imobos-pillar-card">
            <div className="imobos-pillar-head">
              <TerminalIcon width={17} height={17} />
              <span>Telemetria versionada somente leitura</span>
            </div>
            <p className="imobos-muted">
              Saúde, versão e capacidades são coletadas via{" "}
              <span className="imobos-mono">GET /api/v1/modules</span> com timeout, cache TTL e
              desligamento individual por módulo.
            </p>
          </div>
        </div>
      </section>

      <section className="imobos-surface-card" aria-labelledby="card-adaptadores">
        <div className="imobos-filter-row">
          <div>
            <div className="imobos-pillar-head">
              <TerminalIcon width={18} height={18} />
              <h2 id="card-adaptadores" className="imobos-section-title">
                Inspetor de adaptadores somente leitura (MP-063)
              </h2>
            </div>
            <p className="imobos-muted" style={{ marginTop: "4px" }}>
              Consulta direta ao endpoint <span className="imobos-mono">GET /api/v1/modules</span>{" "}
              para auditar o payload JSON retornado em tempo real.
            </p>
          </div>

          <button
            type="button"
            className="imobos-btn imobos-btn-primary imobos-btn-sm"
            onClick={inspectEndpoint}
            disabled={loadingPayload}
          >
            <RefreshIcon
              width={14}
              height={14}
              className={loadingPayload ? "imobos-spin" : undefined}
            />
            {loadingPayload ? "Consultando..." : "Inspecionar GET /api/v1/modules"}
          </button>
        </div>

        {payloadError && (
          <p className="imobos-muted" style={{ color: "var(--imobos-status-unavailable)" }}>
            Erro ao consultar endpoint: {payloadError}
          </p>
        )}

        {livePayload && (
          <pre className="imobos-json-pre">{JSON.stringify(livePayload, null, 2)}</pre>
        )}
      </section>
    </>
  );
}
