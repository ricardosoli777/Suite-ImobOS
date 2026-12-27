# Plano de homologação

> Current planning authority: [MP-1.0 master plan](master-plan/00-master-plan.md), proposed for owner approval. Existing audit facts remain valid; target decisions, task contracts and the restored mandatory Zernio workstream are consolidated there. No implementation is authorized.

## Registro
Para cada teste registrar: ambiente, commit/digest, dados de teste, execução, resultado real, evidência sem dados pessoais, responsável, incidente e reexecução. Estado inicial: todos pendentes.

| ID | Cenário | Aceite |
|---|---|---|
| H01 | Instalação limpa | todos módulos habilitados saudáveis, DNS e TLS válidos |
| H02 | Reexecutar instalador | sem duplicação, sem perda de estado |
| H03 | Login, acesso e logout | autorização backend por perfil; sessão e revogação corretas |
| H04 | Isolamento | falha de módulo não interrompe outros; bancos sem acesso cruzado |
| H05 | KLEAD | inbox, tags, funil, SDR e WhatsApp existentes; sem disparo em massa |
| H06 | Meta Lead Ads | registro de lead, origem, formulário, inbox e idempotência |
| H07 | Webhook inválido/repetido | rejeição segura, sem lead/SDR duplicado; retry recuperável |
| H08 | Oferta Ativa | importação, chamada de teste consentida, WebRTC, ponte, encerramento |
| H09 | DMFlow | comentário/DM em conta de teste, fluxo, tags, filas e persistência |
| H10 | Madison | consulta, análise, alertas; alterações só após aprovação autorizada |
| H11 | Studio | criação/exportação; recursos e arquivos persistentes |
| H12 | Design | navegação, tema, contraste, layout e regressão de formulários |
| H13 | Restore | bancos/arquivos restaurados em ambiente isolado |
| H14 | Update/rollback | versão anterior recuperável, validação de dados |
| H15 | Segurança | portas, secrets, RBAC, webhooks, scans e logs |
| H16 | Carga | medir CPU/RAM/disco/latência em operação simultânea |
| H17 | Dependência externa indisponível | degradação, retries, aviso, recuperação |

Gate de release: evidências de testes críticos aprovados, nenhuma falha crítica conhecida, riscos residuais aceitos, inventário/licenças/backup completos. Não testar com dados e contas produtivas sem aprovação.


## Phase 001 status

All runtime acceptance scenarios above remain pending. This audit verified file preservation and documentation consistency only; existing tests were inventoried, not executed. Preserve module-specific test suites under each imported app and add suite contracts/integration/install/restore tests. [Evidence index](fase-001/evidencias/README.md)
