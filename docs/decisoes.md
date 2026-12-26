# Registro de decisões (ADRs)

| ADR | Decisão | Estado |
|---|---|---|
| 001 | Uma VPS e domínio por cliente; sem arquitetura de aplicação híbrida | Acordado |
| 002 | Monorepo único Suite-ImobOS, módulos independentes; preservar históricos de origem e mudanças mínimas | Acordado |
| 003 | Subdomínios crm, oa, dm, ads, studio, auth | Proposto; nomes confirmáveis |
| 004 | PostgreSQL compartilhado com bases e roles separados; migração OA condicionada | Direção acordada, detalhes pendentes |
| 005 | Traefik + Docker Swarm como alvo inicial | Proposto |
| 006 | Remover disparos em massa KLEAD; adicionar Zernio Meta Ads e preservar SDR | Acordado para planejamento |
| 007 | MailLead fora do escopo | Acordado |
| 008 | SSO via OIDC e theme tokens | Proposto |
| 009 | DNS Cloudflare API com token restrito; manual como alternativa | Proposto |
| 010 | Madison e Studio incluídos somente após avaliação | Proposto |
| 011 | Um instalador idempotente, versões fixadas, upgrade/rollback | Direção acordada |
| 012 | Ordem de navegação: Conteúdo, Anúncios, Automação, CRM, Prospecção | Acordado |
| 013 | Design System mestre na fundação; aplicação aos módulos após auditoria e aprovação | Acordado |
| 014 | Integrações opcionais via APIs/webhooks; não compartilhar tabelas | Acordado |

## Questões abertas
IdP e versão PostgreSQL comuns; mapping completo das páginas/contas Zernio e limites/custos atuais; repo Studio; recursos e tamanho mínimo de VPS; licença da distribuição; modelo de registro privado; política de suporte/backup offsite; versões dos módulos; portas de telefonia e estratégia de migração SQLite. Nenhuma decisão aberta deve ser tratada como implementação concluída.

## Modelo de ADR futuro
Contexto, opções, decisão, justificativa, riscos, impacto em compatibilidade/dados, validação, reversão, estado e data.
