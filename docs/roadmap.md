# Roadmap de desenvolvimento

Status em 26/12/2026: documentação inicial; nenhuma implementação ou homologação nesta suíte.

| Fase | Entrega | Gate |
|---|---|---|
| F00 | Fundação: inventário, importação planejada, contratos, mapa de APIs, Design System inicial | escopo revisado |
| F01 | KLEAD: auditoria e remoção de disparos em massa, Zernio Meta Ads | CRM/SDR intactos, lead real em staging, deduplicação |
| F02 | Oferta Ativa: empacotamento, PostgreSQL avaliado/migrado com segurança | chamadas e dados preservados |
| F03 | DMFlow: integração e isolamento | fluxos e eventos preservados |
| F04 | Madison: análise de licença, runtime e conexão | auditoria/alertas, alterações somente aprovadas |
| F05 | Studio: confirmar repo, stack e render | criação/exportação comprovada |
| F06 | Aplicação do Design System nos módulos | acessibilidade e regressão |
| F07 | Core/dashboard e SSO | login, papéis, navegação e métricas |
| F08 | Instalador DNS/infra | instalação limpa e idempotência |
| F09 | Hardening, backup, release | homologação de cenário completo |

F00 deve definir contratos mínimos antes de modificar módulos. F01 é o próximo trabalho autorizado apenas para planejamento. Importação de código no monorepo e implementação de módulos requerem autorização explícita, revisão de licença/segredos e proteção do histórico local. F04/F05 são módulos condicionados à descoberta; não atrasam homologação inicial do trio, mas são necessários para chamar a distribuição de completa. Não fixar prazos ou preços sem dados de esforço.
