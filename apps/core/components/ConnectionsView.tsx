"use client";

import { useMemo, useState } from "react";
import { CONNECTION_REFERENCES } from "@/lib/module-registry";
import { LockIcon, SearchIcon } from "@/components/SuiteIcons";

export function ConnectionsView() {
  const [selectedModule, setSelectedModule] = useState<string>("Todos");
  const [query, setQuery] = useState("");

  const moduleOptions = useMemo(() => {
    const unique = Array.from(new Set(CONNECTION_REFERENCES.map((ref) => ref.module)));
    return ["Todos", ...unique];
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CONNECTION_REFERENCES.filter((ref) => {
      const matchModule = selectedModule === "Todos" || ref.module === selectedModule;
      const matchQuery =
        !q ||
        ref.label.toLowerCase().includes(q) ||
        ref.module.toLowerCase().includes(q) ||
        ref.notes.toLowerCase().includes(q);
      return matchModule && matchQuery;
    });
  }, [selectedModule, query]);

  return (
    <>
      <section className="imobos-hero-card" aria-labelledby="titulo-conexoes">
        <div className="imobos-hero-copy">
          <span className="imobos-eyebrow">
            <span className="imobos-eyebrow-pulse" aria-hidden="true" />
            Somente leitura · Cofre isolado
          </span>
          <h1 id="titulo-conexoes" className="imobos-page-title">
            Conexões da suíte
          </h1>
          <p className="imobos-muted">
            Integrações homologadas por módulo. Credenciais e chaves ficam protegidas apenas nos
            serviços autorizados.
          </p>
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
          {filtered.map((ref) => (
            <article key={ref.id} className="imobos-connection-card">
              <div className="imobos-connection-head">
                <strong style={{ fontSize: "15px", letterSpacing: "-0.015em" }}>
                  {ref.label}
                </strong>
                <span className="imobos-status-pill" data-status="unverified">
                  <span className="imobos-status-dot" aria-hidden="true" />
                  Não verificado
                </span>
              </div>

              <span className="imobos-connection-module">{ref.module}</span>

              <p className="imobos-muted">{ref.notes}</p>
            </article>
          ))}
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
