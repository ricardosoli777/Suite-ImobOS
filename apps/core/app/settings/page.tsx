import {
  DEFAULT_SUITE_ROOT_DOMAIN,
  DESIGN_SYSTEM_TOKENS_SHA256,
  DESIGN_SYSTEM_VERSION,
} from "@/lib/module-registry";

export default function SettingsPage() {
  return (
    <section className="imobos-card" aria-labelledby="titulo-configuracoes">
      <h1 id="titulo-configuracoes" className="imobos-page-title">
        Configurações do Core
      </h1>
      <p className="imobos-muted" style={{ marginBottom: "16px" }}>
        Diagnóstico local da fundação visual e endereçamento da suíte. Alterações de identidade
        (OIDC) e segredos de provedores ocorrem em frentes próprias (<span className="imobos-mono">MP-019/MP-020</span>).
      </p>

      <div className="imobos-table-wrap">
        <table className="imobos-table">
          <tbody>
            <tr>
              <th>Domínio raiz</th>
              <td className="imobos-mono">{DEFAULT_SUITE_ROOT_DOMAIN}</td>
            </tr>
            <tr>
              <th>Design System</th>
              <td className="imobos-mono">v{DESIGN_SYSTEM_VERSION}</td>
            </tr>
            <tr>
              <th>SHA-256 de tokens.json</th>
              <td className="imobos-mono">{DESIGN_SYSTEM_TOKENS_SHA256}</td>
            </tr>
            <tr>
              <th>Idioma principal</th>
              <td>Português do Brasil (pt-BR)</td>
            </tr>
            <tr>
              <th>Adaptadores de saúde</th>
              <td>Não ativos nesta etapa (previstos em MP-063)</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
