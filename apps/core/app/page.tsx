import type { CSSProperties } from "react";
import {
  DEFAULT_SUITE_ROOT_DOMAIN,
  SUITE_MODULES,
  resolveModuleUrl,
} from "@/lib/module-registry";

export default function OverviewPage() {
  return (
    <>
      <section className="imobos-card" aria-labelledby="titulo-visao-geral">
        <h1 id="titulo-visao-geral" className="imobos-page-title">
          Visão geral da suíte
        </h1>
        <p className="imobos-muted">
          Domínio raiz configurado: <span className="imobos-mono">{DEFAULT_SUITE_ROOT_DOMAIN}</span>.
          Estado dos serviços: <strong>não verificado na renderização estática</strong> — consulte o
          endpoint somente leitura <span className="imobos-mono">GET /api/v1/modules</span>{" "}
          (<span className="imobos-mono">MP-063</span>). Nenhuma métrica fictícia é exibida aqui.
        </p>
      </section>

      <section aria-labelledby="titulo-modulos">
        <h2 id="titulo-modulos" className="imobos-section-title">
          Módulos na ordem oficial
        </h2>
        <div className="imobos-grid">
          {SUITE_MODULES.map((item) => {
            const url = resolveModuleUrl(item, DEFAULT_SUITE_ROOT_DOMAIN);
            const barStyle = item.accent
              ? ({ "--imobos-item-accent": item.accent } as CSSProperties)
              : undefined;
            return (
              <article key={item.id} className="imobos-card imobos-module-card" style={barStyle}>
                <div className="imobos-accent-bar" aria-hidden="true" />
                <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", alignItems: "center" }}>
                  <h3 style={{ margin: 0, fontSize: "16px" }}>
                    {item.order - 1}. {item.label}
                  </h3>
                  <span className="imobos-badge">
                    <span className="imobos-dot" aria-hidden="true" />
                    Não verificado
                  </span>
                </div>
                <p className="imobos-muted">{item.description}</p>
                <p className="imobos-muted imobos-mono">{url}</p>
                <div style={{ marginTop: "auto" }}>
                  <a className="imobos-btn imobos-btn-primary" href={url} rel="noreferrer">
                    Abrir {item.label}
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="imobos-card" aria-labelledby="titulo-independencia">
        <h2 id="titulo-independencia" className="imobos-section-title">
          Independência operacional
        </h2>
        <p className="imobos-muted">
          O Core nunca é passagem obrigatória nem incorpora módulos via iframe permanente. Cada
          aplicativo permanece acessível diretamente pelo próprio subdomínio e mantém seus bancos e
          regras de autorização independentes.
        </p>
      </section>
    </>
  );
}
