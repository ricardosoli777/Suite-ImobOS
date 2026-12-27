# Checklist de liberação da suíte completa

Itens operacionais começam **PENDENTES**. Aprovar o plano não autoriza liberar, implantar ou publicar. Omitir módulo ou critério obrigatório impede chamar a suíte de completa.

| Critério | Evidência exigida | Estado |
|---|---|---|
| Escopo | Versão/hash do plano aprovados e tarefas autorizadas separadamente | PENDENTE |
| Origem | Referências/históricos verificados, diferenças preservadas e importação permitida | PENDENTE |
| Direitos/privacidade | Código/modelos/fontes/mídia/licenças/avisos/históricos liberados para distribuição | PENDENTE |
| Compilações | KLEAD/Oferta Ativa/DMFlow/Madison/Studio/Core independentes e testados | PENDENTE |
| Manifesto | Plataforma/digest/fonte/correções/SBOM exatos; sem latest ou digest inventado | PENDENTE |
| PostgreSQL comum | Mesma imagem18.7/digest aprovado; migrações/restaurações homologadas | PENDENTE |
| Dados separados | Bancos/perfis/buckets independentes; SQLite preservado até tarefa própria | PENDENTE |
| Evolution Go | Fonte/correções originais, sessões restauradas e envio/recebimento autorizados | PENDENTE |
| KLEAD | Disparos indisponíveis; SDR/IA/roleta/respostas/follow-up/inbox/CRM/histórico preservados; Zernio separado | PENDENTE |
| Meta/Zernio | Conta/página/formulário autorizados, contrato v2, assinatura/deduplicação/recuperação/comparação e contingência | PENDENTE |
| DMFlow | Fluxos/DM/comentários/tarefas/inbox/mídia/workspace/recuperação preservados | PENDENTE |
| Oferta Ativa | SIP/WSS/RTP/NAT/áudio/transferência/desligamento/limites/perfis/sessões/SQLite | PENDENTE |
| Studio | Exportações, modo servidor, credenciais, tarefas persistentes e limites de recursos | PENDENTE |
| Madison | SSO servidor, análise/agendador/restauração da empresa, aprovações e agente isolado | PENDENTE |
| SSO | Login direto/RBAC/sessão/logout/desativação/rotação/recuperação; cookies e cabeçalhos restritos | PENDENTE |
| Design/idioma | Tokens v0.2, proposta visual aprovada, pt-BR principal e telas/componentes com regressões verificadas | PENDENTE |
| Navegação | Conteúdo → Anúncios → Automação → CRM → Prospecção; URLs e acesso independente | PENDENTE |
| Domínio/TLS | Uma raiz controlada, Core na raiz, subdomínios, DNS/renovação e administração privada | PENDENTE |
| Opcionais | Decisão explícita de ativação; consentimento/idempotência/falhas testados quando habilitados | PENDENTE |
| Instalador | Limpo/repetido/retomada/adoção/conflito/falha/atualização/reversão/entrega sem segredos | PENDENTE |
| Backup | Restaurar bancos/arquivos/segredos/IdP/Evolution/SQLite/empresa em VPS isolada; medir RPO/RTO | PENDENTE |
| Segurança/operação | Alertas/backup/TLS/filas/recursos, segredos restritos, isolamento e revisão de imagens | PENDENTE |
| Capacidade | Telefonia/inbox/renderização/filas simultâneos com recursos e limites registrados | PENDENTE |
| Guias | Operação, entrada de usuários, escopos/custos, parada/recuperação/atualização/incidentes | PENDENTE |
| Publicação | Arquivos/artefatos/direitos revisados e autorização explícita de Rica | PENDENTE |

## Condições de interrupção

Não liberar com digest obrigatório desconhecido, troca principal PG sem teste, perda de fonte/histórico, vazamento de segredos/clientes, login local inseguro público, telefonia/SDR/roleta/exportação quebrados, anúncio/post/mensagem automáticos não aprovados, módulo obrigatório ausente, restauração falha ou dependência obrigatória oculta.

Permissão/plano do provedor que bloqueie Zernio obrigatório precisa ser resolvido com o responsável autorizado ou gerar revisão explícita de escopo; não transformar integração obrigatória em opcional silenciosamente.

## Pacote de aprovação

Apresentar versão do plano, tarefas concluídas, fontes/digests, testes/restauração/capacidade, capturas visuais aprovadas, riscos, opcionais ativos, domínio/serviços/recursos e instruções de suporte/recuperação. Solicitar a próxima tarefa ou ação de liberação exata.

Entrega atual:11 capítulos Markdown, review.html e catálogos de evidências. Aplicativos/operação/liberação continuam pendentes. [Verificação documental](_evidence/verification.json).
## Complemento de liberação MP-1.1

- PENDENTE: Gemini principal, OpenAI/Anthropic opcionais e escolha explícita de modelo por conta/recurso.
- PENDENTE: catálogos completos paginados, atualização/rotação, capacidades e erros; nenhuma limitação de cinco ou lista fixa.
- PENDENTE: Gmail com senha de aplicativo, cadastro/link central e SSO homologados; Resend retirado do alvo DMFlow.
- PENDENTE: origem/licença/versão da extensão de login central revisadas; Keycloak26.8.4 e clientes homologados.
- PENDENTE: cotas/custo identificados sem promessa de API Gemini universalmente gratuita e sem alternativa paga automática.
- PENDENTE: MP-085–090 e T23–T26 com evidências; funções existentes e escolhas anteriores preservadas.
