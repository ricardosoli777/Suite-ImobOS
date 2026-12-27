# DMFlow — adaptação

Estado documentado: Next.js, React Flow, Fastify/TS, PostgreSQL/Prisma, Redis/BullMQ, MinIO, FFmpeg e Zernio. Possui automações Instagram, inbox e contatos. Verificar versões e implementação.

## Preservar
Automação de comentário e DM, fluxos existentes, tags, inbox, arquivos, jobs, integrações, histórico e tratamento de erros.

## Plano
- Inventário de webhook Zernio, conexão Instagram, quotas, filas, buckets e variáveis.
- Validar isolamento de Redis, Postgres e storage; preservar jobs e mídias em reinício.
- Usar mesma central de configuração Zernio somente via contrato seguro; não remover o conector existente até equivalência.
- Manter a base de leads/contatos própria; não fundir automaticamente com KLEAD.
- Adaptar subdomínio dm.<domínio>, redirects, HTTPS e identidade visual; SSO em fase dedicada.

## Gate
Conta de teste autorizada recebe comentário/DM, executa fluxo previsto sem duplicidade, registra histórico; mídia acessível somente por quem tem permissão. Reinício e restore validados. Logs sem PII desnecessária.


## Phase 001 findings

Keep the complete current npm workspace nested inside proposed apps/dmflow. Node22 containers, Next15.5.28/React18, PG16/Prisma5.22, Redis7/BullMQ and MinIO are present in declarations. Compose migrate also seeds; Caddy and Swarm/Traefik are alternative deployment paths, not simultaneous suite ingress. Existing connections/data/jobs remain independent from KLEAD. [Inventory](../fase-001/01-application-inventory.md)
