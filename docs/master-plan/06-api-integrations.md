# Integrações de APIs e viabilidade técnica

Cada aplicativo continua útil individualmente. O escopo obrigatório preserva conectores DMFlow/Madison, adiciona entrada Zernio ao KLEAD e contratos mínimos de estado Core/módulos. Integrações de negócio opcionais começam desativadas.

## Matriz de integrações

| Par | Classe | Evidência e viabilidade | Limite proposto | Falha e aceite |
|---|---|---|---|---|
| Zernio ↔ KLEAD | M | Não há adaptador local; provedor oferece conexões Meta, formulários, leads e webhooks | Novo transporte/roteador, vínculo conta/página/formulário→instância, identidade persistente e pipeline atual | Preservar Meta/Evolution; testar duplicação, concorrência, Meta direto+Zernio, falhas e formulário real autorizado |
| Zernio ↔ DMFlow | M preservar | backend/routes/zernio.ts, webhooks.ts e parser/cliente Instagram existentes | Preservar contas/workspaces e tarefas de mensagens/fluxos; migrar versão isoladamente | Repetição/falha segue política; uma execução pretendida por entrega |
| Zernio ↔ Madison | M preservar | zernio-api, setup/connect e adaptadores agendador/agente existentes | Preservar escopos de anúncios e aprovação | Leitura/análise funcionais; alterações com aprovação; indisponibilidade não autoriza escrita |
| Madison ↔ KLEAD | O | Campos de origem/campanha e APIs CRM; sem API de atribuição homologada | Endpoint de agregados por campanha/período e leitor Madison/Core; sem SQL direto | Sem dados pessoais por padrão; atribuição incompleta sinalizada; desligar conector não quebra módulos |
| Oferta Ativa ↔ KLEAD | O | Chamadas/campanhas/agentes e APIs de leads; sem conector pronto | Encaminhamento de oportunidade aprovado pelo operador, com correlação/idempotência | Chamada independe do CRM; rejeitar vínculo incorreto e evitar contato/abordagem duplicados |
| Studio ↔ Zernio | O | Studio exporta; provedor publica; sem cliente Studio local | Rascunho/envio/validação e consentimento explícito; IDs externos e estados persistidos | Não publicar automaticamente ao renderizar; repetir com ID estável; revogação bloqueia novas escritas |
| Core ↔ todos | M saúde; O métricas | Há APIs de saúde parciais; manifesto/contrato unificado são novos | Adaptadores versionados somente leitura | Estado real com horário; indisponível quando não verificado; Core fora não bloqueia módulos |

Nenhuma integração cria uma cadeia obrigatória de aplicativos. Após homologação, cada associação KLEAD tem uma autoridade de recebimento; captura paralela de comparação não gera efeitos de negócio duplicados.

## Versão e congelamento do contrato Zernio

Novas integrações usam APIv2 em https://api.zernio.com/v2, atrás de adaptador. A migração documenta cursores, erros, tarefas e idempotência. A manutenção v1 termina em07/03/2027; isso não equivale a desligamento automático. Preservar comportamento atual e testar/congelar v2 separadamente nas MP-030/037. [Migração Zernio](https://docs.zernio.com/resources/migrations/migrating-from-v1)

Exemplos v1 da Fase001 são referências históricas, não autorização para aceitar assinaturas v1 em endpoint v2. V2 usa Standard Webhooks e envelope próprio; utilizar biblioteca mantida e contrato exato da versão. Horário do evento v1 não é horário fresco de tentativa; v2 assina o horário de entrega. Confirmar recebimento somente após validar e persistir. [Contratos de webhook](https://docs.zernio.com/webhooks)

MP-030 fixa schemas/endpoints v2 e sua relação com a identidade comprovada do formulário. Rotas internas abaixo são propostas, não APIs já implementadas. Nenhum acesso pago, chave, consentimento OAuth ou publicação foi usado no planejamento.

## KLEAD: preservação e nova entrada

Preservar SDR/IA/respostas/roleta/follow-up, Evolution, inbox, CRM/funil/histórico, métricas Meta e CAPI. Remoção de disparos e Zernio têm tarefas, commits, testes e reversão separados.

Formulários são vinculados à página. Verificar conexão elegível, página padrão/selecionada, acesso e permissão de leads. Uma conexão Instagram não comprova acesso Ads nem cobertura igual de todas as páginas. [Formulários Meta](https://docs.zernio.com/platforms/meta-ads/lead-forms)

Evento documentado fornece ID do lead, formulário/origem, receptor/perfil e identidade do evento. Preservar desconhecidos/nulos; mapear consentimento sem inventar telefone, anúncio ou campanha. [Evento de lead](https://docs.zernio.com/webhooks/ads/lead-received)

Pipeline proposto:

1. Validar tamanho, assinatura/versão, tipo, receptor/perfil/conta e vínculo explícito. Rejeitar assinatura inválida; associação ambígua fica pendente, sem escolher cliente arbitrário.
2. Persistir atomicamente identidade única de entrega (cliente/provedor/evento), resultado inserido/duplicado e tarefa pendente. Duplicata não dispara processamento seguinte.
3. Resolver submissão Meta canônica por cliente/página/leadgen ID, independentemente do transporte direto ou Zernio. Conta/perfil são aliases de vínculo; provedor não é a única chave de deduplicação.
4. Registrar processamento, tentativas e efeitos transacionalmente; recuperar concessão após reinício. Identidade de submissão é diferente de identidade de pessoa: vários formulários do mesmo telefone continuam distintos.
5. Encaminhar à política atual. A rota observada cria inbox pausado e atualiza leads CRM existentes. Isso não autoriza desativar SDR global ou iniciar contato automaticamente. Sem telefone/vínculo, reter para revisão.
6. Preservar CAPI e credenciais Meta diretas. Repetição não gera nova conversão/abordagem. Escrita local única não garante envio externo único após timeout; guardar IDs e resultado ambíguo para recuperação quando o provedor não oferece garantia.
7. Capturar/comparar sem efeito paralelo; mudar autoridade por vínculo após homologar cobertura/formulários. Consulta e reconciliação usam o mesmo pipeline, cursores, sobreposição e limites. Recuperação recente não garante histórico completo.

Rotas novas propostas: POST /integrations/zernio/webhook e operações autenticadas de conexão/estado/vínculos sob /integrations/zernio. Prefixo deve evitar colisão com /webhook/{instance_id}, proxy e callbacks OAuth. MP-030 fixa contrato versionado.

## Contratos entre aplicativos

Namespace proposto: /imobos/v1/health, /imobos/v1/version e /imobos/v1/metrics opcional. Reusar/adaptar /health com prontidão explícita; HTTP200 com postgres=false não significa pronto.

Payload: id/versão do módulo, versão do schema, observedAt, capacidades, disponibilidade e medições autorizadas. Ausência aparece como nulo/indisponível com motivo. Core não calcula conversão fictícia com contagens incompatíveis.

Madison/KLEAD: cliente/workspace/conta/campanha, fuso, intervalo, janela de atribuição e completude. Separar gasto/CPL de visitas/propostas/vendas; estágios comerciais precisam de tradução aprovada.

Oferta Ativa/KLEAD: operador escolhe chamada e instância autorizada; persistir ID de chamada e chave idempotente; verificar permissão; duplicata retorna resultado existente. Consentimento/follow-up permanecem iguais.

Studio/Zernio: exportar sem depender do provedor. Mídia via URL temporária autorizada ou upload suportado, sem abrir bucket privado ou credenciais duradouras. Rascunho e publicação são estados distintos.

## Confiabilidade e segurança

Timeout por operação, repetição limitada com espera progressiva e variação, Retry-After, orçamento persistente de tentativas, falha definitiva/revisão, correlação sem segredos e idempotência quando suportada. Não repetir publicação/alteração de anúncio às cegas após resposta ambígua.

Escopos mínimos por módulo/conexão. Reutilizar referências aprovadas apenas quando suportado; Core não guarda chave universal. Escrita/publicação/anúncio/chamada reais exigem autorização específica da conta. Cotas/custos/acesso são verificações reais pendentes.

Aceite inclui assinatura/schema/receptor inválidos, duplicação/concorrência, atraso, falha em cada etapa, revogação/429/5xx, ausência/ambiguidade de conta, mídia privada e recuperação. [Testes e reversão](09-testing-and-rollback.md).
## IA principal e descoberta dinâmica de modelos — decisão de Rica

Gemini por chave Google AI Studio será o provedor principal das novas configurações de IA. OpenAI e Anthropic permanecem opções. Não há modelo universal fixado nem lista dos cinco mais novos. Ao cadastrar ou substituir uma chave, consultar no backend o catálogo completo visível àquela credencial e permitir a escolha explícita do modelo. Preservar escolhas existentes, conversas, prompts, SDR e histórico.

## Protocolo do catálogo

| Provedor | Consulta oficial | Paginação | Normalização |
|---|---|---|---|
| Gemini | GET https://generativelanguage.googleapis.com/v1beta/models | pageSize/pageToken/nextPageToken | models[].name/displayName e supportedGenerationMethods; generateContent identifica geração textual |
| OpenAI | GET https://api.openai.com/v1/models | Seguir after/has_more/last_id quando retornados; ordem documentada | data[].id/created e metadados do contrato vigente |
| Anthropic | GET https://api.anthropic.com/v1/models | after_id/has_more/last_id | data[].id/display_name/created_at e capacidades fornecidas |

Contratos primários: [Gemini](https://aistudio.google.com/api-reference/models/list-models), [OpenAI](https://developers.openai.com/api/reference/resources/models/methods/list), [Anthropic](https://platform.claude.com/docs/en/api/models/list). Cabeçalhos/autenticação/versionamento seguem documentação e SDK compatíveis; não atualizar cabeçalho global de chamadas existentes sem testar.

- Consulta autenticada ao cadastrar/rotacionar chave e botão “Atualizar modelos”. Cache proposto de5min, isolado por instalação/workspace/provedor/ID e versão da credencial. Nada de chave na URL, logs ou resposta da API local; header seguro quando suportado.
- Percorrer páginas sem limite silencioso de cinco/primeira página. Se timeout/cota interromper, mostrar catálogo parcial e estado de atualização, sem declarar lista completa. Repetição limitada e retomável.
- Exibir todos os modelos retornados e identificar LLMs, modalidades, suporte a ferramentas/JSON e compatibilidade do recurso. Modelos de embeddings/áudio ou protocolo incompatível permanecem identificados, com motivo; uma lista fixa de nomes não pode bloquear novos LLMs compatíveis.
- Capacidade desconhecida aparece como desconhecida. Disponível no catálogo não comprova suporte no Gemini CLI/Codex/Agent SDK, em saída estruturada ou no caso de uso específico. Homologar adaptadores sem executar geração paga ao apenas cadastrar a chave.
- Ordenar por data quando fornecida, senão nome/ID; não inventar data pela grafia. Preservar aliases e IDs distintos. Escolha salva não muda automaticamente quando surge modelo novo.
- Credencial revogada/401/403, cota429, catálogo vazio, mais de uma página, mudança de permissão e modelo retirado geram estado explícito. Nenhuma troca automática para outro provedor ou modelo pago.
- Cadastro é de uma chave fornecida pelo responsável; a consulta retorna modelos associados ao acesso dessa credencial. Nunca procurar ou retornar chaves secretas de terceiros.

## Cota gratuita e custo

A API Gemini possui níveis gratuito e pago, com modelos/limites distintos. Não prometer que qualquer chave AI Studio ou qualquer modelo é gratuito. A listagem de modelos não comprova a situação de faturamento. Priorizar modelos elegíveis à cota gratuita e informar quando custo/elegibilidade forem desconhecidos. Não habilitar faturamento, comprar créditos ou mudar de plano automaticamente. [Preços oficiais](https://aistudio.google.com/docs/pricing)

Para uma instalação que exija custo zero, o responsável confirma projeto sem faturamento e modelo elegível; esgotar cota interrompe a operação, sem alternativa paga automática. Conta, cotas, tratamento de dados e uso real precisam de homologação autorizada. Os termos do nível gratuito e do pago diferem; dados reais de leads não serão enviados no planejamento.

## Aplicação por módulo

- **Madison:** preservar três ambientes existentes. Gemini CLI0.74.1 passa a ser a preferência em novas configurações, usando GEMINI_API_KEY/GEMINI_MODEL. OpenAI usa Codex0.179.0 e OPENAI_API_KEY/CODEX_MODEL; Anthropic usa Claude Agent SDK0.3.296 e ANTHROPIC_API_KEY/DEFAULT_MODEL/JOB_MODEL. Modelos dinâmicos substituem sugestões fixas; títulos, chats e rotinas respeitam o ambiente escolhido. Preservar chats antigos e aprovações; mostrar diferença entre provedor escolhido/em execução quando houver transição.
- **DMFlow:** availableModels já consulta os provedores, mas faz interseção com AI_MODELS estático. Planejar remoção dessa barreira nominal, paginação completa e validação por capacidade/protocolo no envio. Manter geração estruturada, validação de fluxos e sem gravação automática de resultado inválido.
- **KLEAD:** configuração atual por instância permanece. Suporte Gemini será adaptador aditivo separado, sem substituir prompts, qualificação, SDR, respostas, follow-up ou distribuição. OpenAI/Anthropic existentes continuam; Groq histórico não será excluído por não ser opção principal da suíte. Não aplicar Gemini automaticamente às instâncias já configuradas.
- **Studio:** preservar renderização/transcrição/voz locais. Gemini é preferência do assistente onde o adaptador já suporta a credencial; preservar demais assistentes e projetos. Modelos retornados pela API precisam ser aceitos pelo CLI selecionado. Não acrescentar geração paga externa de imagem/vídeo ou trocar os motores de mídia.
- **Core/Oferta Ativa:** login, navegação, métricas e telefonia não dependem de LLM. Core administra referências com escopo; não distribui uma chave global a todos os agentes.

O contrato e normalização são reutilizáveis sem criar um gateway obrigatório novo ou fundir bancos. Python e Node mantêm adaptadores próprios para a mesma especificação; segredos permanecem nos módulos responsáveis.
