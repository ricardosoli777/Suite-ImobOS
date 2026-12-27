import { CONNECTION_REFERENCES } from "@/lib/module-registry";

export default function ConnectionsPage() {
  return (
    <section className="imobos-card" aria-labelledby="titulo-conexoes">
      <h1 id="titulo-conexoes" className="imobos-page-title">
        Conexões da suíte
      </h1>
      <p className="imobos-muted" style={{ marginBottom: "16px" }}>
        Referências somente leitura das integrações previstas. Nenhum segredo, chave ou token é
        exibido ou armazenado no Core.
      </p>

      <div className="imobos-table-wrap">
        <table className="imobos-table">
          <thead>
            <tr>
              <th>Integração</th>
              <th>Módulo responsável</th>
              <th>Estado</th>
              <th>Observações</th>
            </tr>
          </thead>
          <tbody>
            {CONNECTION_REFERENCES.map((ref) => (
              <tr key={ref.id}>
                <td>
                  <strong>{ref.label}</strong>
                </td>
                <td>{ref.module}</td>
                <td>
                  <span className="imobos-badge">Não verificado</span>
                </td>
                <td className="imobos-muted">{ref.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
