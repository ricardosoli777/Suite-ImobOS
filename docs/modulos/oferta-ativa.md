# Oferta Ativa — adaptação

Estado documentado: FastAPI/Python, UI HTML/JS com SIP.js, Asterisk, PJSIP/ARI, WebRTC e SQLite. Discador, importação, campanhas, reciclagem, transferências e métricas. Validar commit e versão.

## Preservar
Motor de chamadas, configuração de tronco, fluxo de bridge, controle de concorrência, agentes, métricas e histórico. Não reescrever Asterisk. Não habilitar recursos de detecção de atendimento sem teste.

## Plano
1. Auditar volumes, SQLite, esquemas, consultas, dependências, portas e config.
2. Empacotar serviço/backend e Asterisk com rede e volumes independentes, configurar oa.<domínio>.
3. Avaliar migração de SQLite a PostgreSQL: transações, tipos, índices, contagens, integridade e rollback. Preservar SQLite se migração ainda não homologada; não trocar silenciosamente.
4. Preservar SIP/WebRTC; testar NAT, certificados, WSS e mídia bidirecional. SIP/RTP não roteia por proxy HTTP.
5. Integrar design e SSO somente nas fases definidas.

## Gate
Importação/exportação sem perdas, autenticação, chamada consentida em ambiente de teste, áudio bidirecional, ponte, encerramento e persistência. Validar limites do tronco e políticas de contato, consentimento e descadastramento aplicáveis antes de uso real.


## Phase 001 findings

Local source is ofertaativa-main/ofertaativa-main; destination apps/oferta-ativa is proposed only. Preserve SQLite and Asterisk now; PostgreSQL conversion is optional and separately approved. Python3.11, FastAPI0.111.0 and SIP/RTP ports were inventoried. Root proprietary rights and frontend ISC metadata differ and need review before public import. [Inventory](../fase-001/01-application-inventory.md)
