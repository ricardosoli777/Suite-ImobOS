# KLEAD — ordem de trabalho KL-001

**Status:** planejamento; nenhuma mudança no repositório original. Escopo: eliminar disparos em massa e adicionar Zernio para Meta Ads, sem prejudicar CRM e atendimento.

## Baseline documentado
Next.js/React, FastAPI/Python, PostgreSQL, Evolution Go, integração Meta Lead Ads direta e SDR/Inbox. Versões e dependências exatas devem ser capturadas a partir da branch e commit auditados.

## Fase A — auditoria somente leitura
- Mapear menus, páginas, API, jobs, filas, modelos, migrações, testes e dependências do disparo em massa. Identificar componentes compartilhados com SDR, WhatsApp, follow-up e inbox.
- Registrar como o Meta webhook atual valida, processa e persiste leads, atualiza métricas e aciona atendimento. Inspecionar API de conversões separadamente.
- Levantar variáveis de ambiente por nome, não valor; caminhos relevantes e baseline de testes.
- Entregar matriz remover/preservar/adaptar e proposta de PRs. Aguardar autorização para alteração.

## Fase B — alterações após aprovação
| ID | Trabalho |
|---|---|
| KL-001 | auditar e estabelecer baseline |
| KL-002 | desativar disparo em massa de forma reversível; bloquear acesso ao backend |
| KL-003 | retirar menus e código exclusivamente de campanhas de disparo após regressão; preservar histórico |
| KL-004 | adicionar adapter Zernio com configuração segura e estado da conexão |
| KL-005 | conexão Meta Ads autorizada e seleção de contas/páginas/formulários |
| KL-006 | endpoint webhook isolado, validar assinatura e formato vigente |
| KL-007 | normalizar evento lead.received e encaminhar ao pipeline existente |
| KL-008 | idempotência persistente, reconciliação e retry |
| KL-009 | homologação em staging e plano de cutover |
| KL-010 | desativar recebimento direto somente se equivalência comprovada |

### Preservar
Inbox, CRM, funil, SDR com IA, conversas e históricos, transcrição, usuários, tags, qualificação, integração WhatsApp/Evolution Go, atendimento e follow-up individual. Não confundir campanhas de marketing em massa com automações operacionais individuais. Não apagar tabelas antigas sem decisão explícita. Métricas e conversões Meta são fluxos independentes: auditar antes de desativar.

### Contrato de ingestão
Receber evento Zernio, verificar autenticidade, identificar conta/página/formulário/anúncio e timestamp quando disponíveis, normalizar dados conforme contrato existente, deduplicar por identificador estável do lead, persistir e chamar processamento atual. Retentativas não acionam mensagens repetidas. Campos ausentes não geram dados fictícios; registrar fonte/erro com minimização de PII. Consulta periódica como contingência se necessária e permitida; medir quotas e cobertura real.

### Aceite
- Nenhum acesso a disparos em massa; nenhum outro fluxo quebrado.
- Conexão Meta Ads e seleção de contas autorizadas validadas.
- Formulário de teste chega ao CRM/inbox com origem correta.
- Webhook repetido e concorrente não duplica cadastro nem SDR.
- Falha de API e assinatura inválida tratadas; segredos protegidos.
- Histórico preservado, regressão e rollback demonstrados.
- Branch feature/imobos-integration após autorização; mudanças pequenas e revisadas.

Não mudar design system, SSO ou esquema global nesta etapa. Após aceite, registrar versão para futura composição ImobOS.
