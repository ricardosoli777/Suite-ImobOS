"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CONNECTION_REFERENCES } from "@/lib/module-registry";
import type {
  LiveConnectionSnapshot,
  LiveConnectionsResponse,
  LiveConnectionStatus,
} from "@/lib/connections-probe";
import {
  ArrowRightIcon,
  LockIcon,
  RefreshIcon,
  SearchIcon,
} from "@/components/SuiteIcons";

const STATUS_LABELS: Record<LiveConnectionStatus, string> = {
  healthy: "Conectado",
  degraded: "Atenção",
  unavailable: "Indisponível",
  unconfigured: "Não configurado",
  unverified: "Não verificado",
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

export function ConnectionsView() {
  const [selectedModule, setSelectedModule] = useState<string>("Todos");
  const [query, setQuery] = useState("");
  const [liveData, setLiveData] = useState<LiveConnectionsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const checkConnections = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch("/api/v1/connections", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as LiveConnectionsResponse;
      setLiveData(data);
    } catch (err) {
      setFetchError(
        err instanceof Error ? err.message : "Falha ao consultar as conexões da suíte"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkConnections();
  }, [checkConnections]);

  const moduleOptions = useMemo(() => {
    const unique = Array.from(new Set(CONNECTION_REFERENCES.map((ref) => ref.module)));
    return ["Todos", ...unique];
  }, []);

  const liveById = useMemo(() => {
    const map = new Map<string, LiveConnectionSnapshot>();
    if (liveData) {
      for (const item of liveData.connections) {
        map.set(item.id, item);
      }
    }
    return map;
  }, [liveData]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CONNECTION_REFERENCES.filter((ref) => {
      const live = liveById.get(ref.id);
      const matchModule = selectedModule === "Todos" || ref.module === selectedModule;
      const matchQuery =
        !q ||
        ref.label.toLowerCase().includes(q) ||
        ref.module.toLowerCase().includes(q) ||
        ref.notes.toLowerCase().includes(q) ||
        (live?.detail.toLowerCase().includes(q) ?? false);
      return matchModule && matchQuery;
    });
  }, [selectedModule, query, liveById]);

  const summary = liveData?.summary ?? null;

  return (
    <>
      <section className="imobos-hero-card" aria-labelledby="titulo-conexoes">
        <div className="imobos-hero-top">
          <div className="imobos-hero-copy">
            <span className="imobos-eyebrow">
              <span className="imobos-eyebrow-pulse" aria-hidden="true" />
              Somente leitura · Cofre isolado
            </span>
            <h1 id="titulo-conexoes" className="imobos-page-title">
              Conexões da suíte
            </h1>
            <p className="imobos-muted">
              Integrações verificadas ao vivo por módulo. Credenciais e chaves ficam protegidas
              apenas nos serviços autorizados.
            </p>
          </div>

          <div className="imobos-hero-actions">
            <button
              type="button"
              className="imobos-btn imobos-btn-primary"
              onClick={() => void checkConnections()}
              disabled={loading}
            >
              <RefreshIcon
                width={15}
                height={15}
                className={loading ? "imobos-spin" : undefined}
              />
              {loading ? "Verificando..." : "Verificar agora"}
            </button>
          </div>
        </div>

        <div className="imobos-telemetry-bar">
          <div className="imobos-telemetry-pills">
            {!summary ? (
              <span className="imobos-status-pill" data-status="unverified">
                <span className="imobos-status-dot" aria-hidden="true" />
                {loading ? "Verificando conexões..." : "Não verificado"}
              </span>
            ) : (
              <>
                {summary.healthy > 0 && (
                  <span className="imobos-status-pill" data-status="healthy">
                    <span className="imobos-status-dot" aria-hidden="true" />
                    {summary.healthy} {summary.healthy === 1 ? "conectada" : "conectadas"}
                  </span>
                )}
                {summary.degraded > 0 && (
                  <span className="imobos-status-pill" data-status="degraded">
                    <span className="imobos-status-dot" aria-hidden="true" />
                    {summary.degraded} atenção
                  </span>
                )}
                {summary.unconfigured > 0 && (
                  <span className="imobos-status-pill" data-status="unconfigured">
                    <span className="imobos-status-dot" aria-hidden="true" />
                    {summary.unconfigured}{" "}
                    {summary.unconfigured === 1 ? "não configurada" : "não configuradas"}
                  </span>
                )}
                {summary.unavailable > 0 && (
                  <span className="imobos-status-pill" data-status="unavailable">
                    <span className="imobos-status-dot" aria-hidden="true" />
                    {summary.unavailable}{" "}
                    {summary.unavailable === 1 ? "indisponível" : "indisponíveis"}
                  </span>
                )}
              </>
            )}
          </div>

          <div className="imobos-telemetry-meta">
            {fetchError ? (
              <span>Erro ao verificar: {fetchError}</span>
            ) : liveData ? (
              <span>Atualizado às {formatObservedAt(liveData.checkedAt)}</span>
            ) : (
              <span>Consultando adaptadores somente leitura...</span>
            )}
          </div>
        </div>

        <div className="imobos-security-banner">
          <LockIcon width={16} height={16} />
          <span>
            Configuração e rotação de tokens acontecem exclusivamente no backend de cada módulo.
          </span>
        </div>
      </section>

      <section className="imobos-surface-card" aria-label="Lista de integrações">
        <div className="imobos-filter-row">
          <div className="imobos-chip-group" role="group" aria-label="Filtrar por módulo">
            {moduleOptions.map((mod) => (
              <button
                key={mod}
                type="button"
                className={`imobos-filter-chip ${selectedModule === mod ? "is-active" : ""}`}
                onClick={() => setSelectedModule(mod)}
              >
                {mod}
              </button>
            ))}
          </div>

          <div className="imobos-search-field">
            <SearchIcon width={15} height={15} />
            <input
              type="search"
              className="imobos-search-input"
              placeholder="Filtrar integração..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Filtrar integrações"
            />
          </div>
        </div>

        <div className="imobos-connections-grid">
          {filtered.map((ref) => {
            const live = liveById.get(ref.id);
            const status: LiveConnectionStatus = live?.status ?? "unverified";
            const statusLabel = live?.statusLabel ?? STATUS_LABELS[status];

            return (
              <article key={ref.id} className="imobos-connection-card">
                <div className="imobos-connection-head">
                  <strong style={{ fontSize: "15px", letterSpacing: "-0.015em" }}>
                    {ref.label}
                  </strong>
                  <span className="imobos-status-pill" data-status={status}>
                    <span className="imobos-status-dot" aria-hidden="true" />
                    {statusLabel}
                  </span>
                </div>

                <span className="imobos-connection-module">{ref.module}</span>

                <p className="imobos-muted">{ref.notes}</p>

                {live && (
                  <div className="imobos-diagnostic-line">
                    <div>{live.detail}</div>
                  </div>
                )}

                {live?.actionHref && (
                  <div className="imobos-module-footer" style={{ marginTop: "auto", paddingTop: "8px" }}>
                    <a
                      href={live.actionHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="imobos-module-action"
                    >
                      <span>{live.actionLabel}</span>
                      <ArrowRightIcon
                        width={15}
                        height={15}
                        className="imobos-module-action-arrow"
                      />
                    </a>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {filtered.length === 0 && (
          <p className="imobos-muted" style={{ textAlign: "center", padding: "18px 0" }}>
            Nenhuma integração encontrada com os filtros atuais.
          </p>
        )}
      </section>
    </>
  );
}
