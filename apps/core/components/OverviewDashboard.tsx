"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import {
  DEFAULT_SUITE_ROOT_DOMAIN,
  SUITE_MODULES,
} from "@/lib/module-registry";
import { resolveClientModuleHref, useIsLocalhost } from "@/lib/module-links";
import type {
  ModuleStatusCode,
  ModuleStatusSnapshot,
  ModulesHealthResponse,
} from "@/lib/adapters/types";
import {
  ActivityIcon,
  ArrowRightIcon,
  ModuleNavIcon,
  RefreshIcon,
} from "@/components/SuiteIcons";

const STATUS_LABELS: Record<ModuleStatusCode | "unverified", string> = {
  unverified: "Não verificado",
  healthy: "Saudável",
  degraded: "Degradado",
  unavailable: "Indisponível",
  unconfigured: "Não configurado",
};

function formatObservedAt(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function OverviewDashboard() {
  const isLocalhost = useIsLocalhost();
  const [telemetry, setTelemetry] = useState<ModulesHealthResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const fetchStatuses = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch("/api/v1/modules", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as ModulesHealthResponse;
      setTelemetry(data);
    } catch (err) {
      setFetchError(
        err instanceof Error ? err.message : "Falha ao consultar o status dos módulos"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const snapshotByModule = new Map<string, ModuleStatusSnapshot>();
  if (telemetry) {
    for (const snap of telemetry.modules) {
      snapshotByModule.set(snap.moduleId, snap);
    }
  }

  const counts = telemetry
    ? telemetry.modules.reduce(
        (acc, m) => {
          acc[m.status] += 1;
          return acc;
        },
        { healthy: 0, degraded: 0, unavailable: 0, unconfigured: 0 }
      )
    : null;

  return (
    <>
      {/* Operational Header */}
      <section className="imobos-hero-card" aria-labelledby="titulo-visao-geral">
        <div className="imobos-hero-top">
          <div className="imobos-hero-copy">
            <span className="imobos-eyebrow">
              <span className="imobos-eyebrow-pulse" aria-hidden="true" />
              imobOS · {DEFAULT_SUITE_ROOT_DOMAIN}
            </span>
            <h1 id="titulo-visao-geral" className="imobos-page-title">
              Central de comando
            </h1>
            <p className="imobos-muted">
              Acesse os cinco módulos da operação imobiliária e consulte a disponibilidade em tempo
              real.
            </p>
          </div>

          <div className="imobos-hero-actions">
            <button
              type="button"
              className="imobos-btn imobos-btn-primary"
              onClick={fetchStatuses}
              disabled={loading}
            >
              <RefreshIcon width={15} height={15} className={loading ? "imobos-spin" : undefined} />
              {loading ? "Verificando..." : "Verificar status"}
            </button>
            <Link href="/connections" className="imobos-btn">
              Conexões
            </Link>
          </div>
        </div>

        <div className="imobos-telemetry-bar">
          <div className="imobos-telemetry-pills">
            <span className="imobos-stat-chip">
              <ActivityIcon width={14} height={14} />
              <strong>{SUITE_MODULES.length}</strong> módulos
            </span>

            {!counts ? (
              <span className="imobos-status-pill" data-status="unverified">
                <span className="imobos-status-dot" aria-hidden="true" />
                Não verificado
              </span>
            ) : (
              <>
                {counts.healthy > 0 && (
                  <span className="imobos-status-pill" data-status="healthy">
                    <span className="imobos-status-dot" aria-hidden="true" />
                    {counts.healthy} saudável
                  </span>
                )}
                {counts.degraded > 0 && (
                  <span className="imobos-status-pill" data-status="degraded">
                    <span className="imobos-status-dot" aria-hidden="true" />
                    {counts.degraded} degradado
                  </span>
                )}
                {counts.unavailable > 0 && (
                  <span className="imobos-status-pill" data-status="unavailable">
                    <span className="imobos-status-dot" aria-hidden="true" />
                    {counts.unavailable} indisponível
                  </span>
                )}
                {counts.unconfigured > 0 && (
                  <span className="imobos-status-pill" data-status="unconfigured">
                    <span className="imobos-status-dot" aria-hidden="true" />
                    {counts.unconfigured} não configurado
                  </span>
                )}
              </>
            )}
          </div>

          <div className="imobos-telemetry-meta">
            {fetchError ? (
              <span>Erro na consulta: {fetchError}</span>
            ) : telemetry ? (
              <span>Atualizado às {formatObservedAt(telemetry.observedAt)}</span>
            ) : (
              <span>Clique em “Verificar status” para consultar os módulos</span>
            )}
          </div>
        </div>
      </section>

      {/* Module Cards Grid */}
      <section aria-labelledby="titulo-modulos">
        <div className="imobos-section-header">
          <h2 id="titulo-modulos" className="imobos-section-title">
            Módulos da suíte
          </h2>
          <span className="imobos-mono imobos-section-meta">
            {isLocalhost ? "localhost" : DEFAULT_SUITE_ROOT_DOMAIN}
          </span>
        </div>

        <div className="imobos-grid">
          {SUITE_MODULES.map((item) => {
            const href = resolveClientModuleHref(item, isLocalhost);
            const snap = snapshotByModule.get(item.module);
            const status = snap?.status ?? "unverified";
            const stageNum = String(item.order - 1).padStart(2, "0");

            return (
              <a
                key={item.id}
                href={href}
                className="imobos-module-card"
                aria-label={`Abrir ${item.label}`}
              >
                <div className="imobos-module-head">
                  <div className="imobos-module-identity">
                    <span className="imobos-module-icon-box">
                      <ModuleNavIcon id={item.id} width={19} height={19} />
                    </span>
                    <div>
                      <span className="imobos-module-stage">{stageNum}</span>
                      <h3 className="imobos-module-title">{item.label}</h3>
                    </div>
                  </div>

                  <span className="imobos-status-pill" data-status={status}>
                    <span className="imobos-status-dot" aria-hidden="true" />
                    {STATUS_LABELS[status]}
                  </span>
                </div>

                <p className="imobos-muted">{item.description}</p>

                {snap && (
                  <div className="imobos-diagnostic-line">
                    <div>
                      <strong>Motivo:</strong> {snap.reason}
                    </div>
                    {snap.version && (
                      <div>
                        <strong>Versão:</strong> {snap.version}
                        {snap.stale ? " · cache stale" : ""}
                      </div>
                    )}
                  </div>
                )}

                <div className="imobos-module-footer">
                  <span className="imobos-module-action">
                    <span>Abrir {item.label}</span>
                    <ArrowRightIcon width={15} height={15} className="imobos-module-action-arrow" />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </section>
    </>
  );
}
