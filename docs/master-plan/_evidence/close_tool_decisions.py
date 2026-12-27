"""Consolida decisões de ferramentas no plano; nenhuma alteração de aplicativo."""
from pathlib import Path
from datetime import datetime,timezone
import json

root=Path(__file__).resolve().parent.parent
repo=root.parents[1]
version='MP-1.1-pt-BR'

def secao(nome,titulo,texto):
    p=root/nome;s=p.read_text('utf-8')
    marker='\n## '+titulo+'\n'
    if marker in s:s=s[:s.index(marker)]
    p.write_text(s.rstrip()+marker+'\n'+texto.strip()+'\n',encoding='utf-8')

def trocar(nome,a,b):
    p=root/nome;s=p.read_text('utf-8');assert a in s,(nome,a);p.write_text(s.replace(a,b),encoding='utf-8')

decisoes=[
 ('FT-001','Todos','Execução','Docker Swarm + Traefik','Docker>=28 a fixar; Traefik3.5.3','PRESERVAR/ADAPTAR','MP-007/011/012'),
 ('FT-002','Todos os serviços PG','Bancos','PostgreSQL, mesma imagem/digest; bancos e perfis próprios','18.7-bookworm proposto','HOMOLOGAÇÃO PENDENTE','MP-007–010'),
 ('FT-003','Identidade','SSO','Keycloak; sessões e autorização locais','26.8.4 proposto','PROPOSTA TÉCNICA','MP-019–026'),
 ('FT-004','KLEAD/Oferta Ativa','Cliente OIDC','Authlib/HTTPX assíncrono com sessões atuais','Authlib1.7.0 proposto','DEPENDÊNCIA NOVA A HOMOLOGAR','MP-019/021/023'),
 ('FT-005','DMFlow/Studio','Cliente OIDC','openid-client; adaptar sessão atual','6.9.1 proposto','DEPENDÊNCIA NOVA A HOMOLOGAR','MP-019/022/025'),
 ('FT-006','Madison/Core','Cliente OIDC','Better Auth e Generic OAuth, preservando mecanismo do Madison','1.7.30 existente no Madison; Core a homologar','REUTILIZAR/ADAPTAR','MP-019/024/062'),
 ('FT-007','DMFlow','Filas e mídia','Redis/BullMQ/ioredis + MinIO já existentes','Redis7.4; BullMQ5.81.4; ioredis5.11.1; MinIO fonte fixada','PRESERVAR/ADAPTAR','MP-014/015/038'),
 ('FT-008','KLEAD','WhatsApp','Evolution Go e Meta Cloud API existentes','Evolution0.7.3-klead1 e correções originais','PRESERVAR','MP-008/027–035'),
 ('FT-009','Oferta Ativa','Telefonia','Asterisk + SIP.js + operador SIP configurável','Imagem Asterisk por digest existente; verificar SIP.js fornecido','PRESERVAR','MP-040–043'),
 ('FT-010','Studio','Renderização','FFmpeg/Playwright/three.js; CPU inicial, sem serviço pago obrigatório de geração de mídia','ffmpeg-static5.2.0/Playwright1.48.2/three0.170.0','PRESERVAR/ADAPTAR LINUX','MP-044–050'),
 ('FT-011','Studio','Transcrição e voz','Whisper local/Transformers/ONNX e Supertonic3 existentes','Transformers3.8.1; revisão Supertonic original','PRESERVAR; LICENÇAS E LINUX PENDENTES','MP-002/045/050'),
 ('FT-012','IA da suíte','Provedores','Gemini por chave Google AI Studio como principal; OpenAI e Anthropic opcionais; configurações anteriores preservadas','Modelos descobertos pela API de cada chave, sem lista fixa','DECISÃO EXPLÍCITA DE RICA','MP-085/087–090'),
 ('FT-013','Madison','Agentes','Gemini CLI principal em novas configurações; Codex e Claude Agent SDK preservados','Gemini CLI0.74.1; Codex0.179.0; Claude Agent SDK0.3.296 do lock','ADAPTAR SELEÇÃO/CATÁLOGO','MP-088'),
 ('FT-014','DMFlow/identidade','E-mail de acesso','Gmail SMTP com senha de aplicativo; retirar Resend do alvo DMFlow','Nodemailer existente; smtp.gmail.com465 TLS ou587 STARTTLS','DECISÃO EXPLÍCITA DE RICA: OPÇÃO2','MP-086/087'),
 ('FT-015','Identidade','Link de acesso central','Fluxo de link de uso único no IdP, integrado a OIDC; SMTP é apenas transporte','Candidato sky-cloak/keycloak-magic-link0.3.0; fonte Apache2 declarada','CANDIDATO; REVISÃO/HOMOLOGAÇÃO OBRIGATÓRIAS','MP-002/019/086'),
 ('FT-016','KLEAD/DMFlow/Madison','Meta e redes','Zernio; preservar conectores atuais até homologar','v2 para contratos novos, migração existente isolada','SELECIONADO; ACESSO REAL PENDENTE','MP-030–037/055'),
 ('FT-017','Todos','E-mail e IA: credenciais','Credenciais próprias por instalação/workspace, separadas por finalidade; Core mantém referências','Swarm secrets/cofre local compatível','SEM CHAVE UNIVERSAL NA DISTRIBUIÇÃO','MP-013/064/085/086'),
 ('FT-018','Infraestrutura','Backup','Restic com destino externo S3 compatível fornecido na instalação; SQLite/bancos/arquivos coordenados','Restic0.20.0 proposto','FERRAMENTA ESCOLHIDA; DESTINO PENDENTE','MP-016/078'),
 ('FT-019','Infraestrutura','Monitoramento','Prometheus + node-exporter + rotação de logs','3.17.0/1.13.1 propostos','SELECIONADO PARA HOMOLOGAÇÃO','MP-017/077'),
 ('FT-020','Instalador','DNS/SSL','Cloudflare DNS automatizado ou modo manual; Traefik ACME','Adaptadores e digests fixados na implementação','SELECIONADO; DOMÍNIO/VPS PENDENTES','MP-069–074'),
 ('FT-021','Core/Oferta Ativa','IA obrigatória','Nenhuma chamada LLM obrigatória para dashboard, login ou telefonia','Não se aplica','PRESERVAR INDEPENDÊNCIA','MP-043/062–065')
]
cols=['id','application','purpose','selection','version','status','tasks']
sources=[
 {'url':'https://aistudio.google.com/api-reference/models/list-models','finding':'Gemini lista modelos com paginação e métodos suportados.'},
 {'url':'https://developers.openai.com/api/reference/resources/models/methods/list','finding':'OpenAI lista modelos visíveis à organização, com metadados e paginação documentados.'},
 {'url':'https://platform.claude.com/docs/en/api/models/list','finding':'Anthropic lista modelos e capacidades; cursores after_id e has_more.'},
 {'url':'https://aistudio.google.com/docs/pricing','finding':'Gemini possui níveis gratuito e pago; listar modelo não comprova gratuidade.'},
 {'url':'https://support.google.com/accounts/answer/185833?hl=pt-BR','finding':'Senha de aplicativo Gmail depende de verificação em duas etapas e disponibilidade na conta.'},
 {'url':'https://docs.authlib.org/en/v1.7.0/oauth2/client/web/starlette.html','finding':'Cliente OIDC assíncrono Starlette; compatibilidade com cada app ainda não testada.'},
 {'url':'https://raw.githubusercontent.com/authlib/authlib/v1.7.0/LICENSE','finding':'Licença BSD3 declarada para Authlib1.7.0.'},
 {'url':'https://github.com/panva/openid-client/releases/tag/v6.9.1','finding':'Versão candidata openid-client6.9.1; ESM e Node>=20 documentados no projeto.'},
 {'url':'https://better-auth.com/docs/plugins/generic-oauth','finding':'Generic OAuth permite clientes OIDC como Keycloak; validar versão1.7.30 existente.'},
 {'url':'https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html','finding':'Backend S3 compatível; conta/bucket/retomada/restauração dependem de validação.'},
 {'url':'https://github.com/sky-cloak/keycloak-magic-link','finding':'Candidato de link central; não é recurso presumido na imagem padrão Keycloak.'},
 {'url':'https://raw.githubusercontent.com/sky-cloak/keycloak-magic-link/main/pom.xml','finding':'Fonte declara0.3.0, Apache2 e base Keycloak26.0.7; compatibilidade26.8.4 não demonstrada.'},
 {'url':'https://raw.githubusercontent.com/p2-inc/keycloak-magic-link/main/COPYING','finding':'Alternativa PhaseTwo declara Elastic License2; não selecionar automaticamente para distribuição pública.'}
]
record={'updatedAt':datetime.now(timezone.utc).isoformat(),'version':version,'authorization':'Fechamento documental autorizado por Rica; código/instalação/migrações/publicação não autorizados.','ownerDecisions':['Gemini principal','OpenAI/Anthropic opções','Catálogo dinâmico completo ao cadastrar chave; sem limite de cinco','Retirar Resend do DMFlow','Gmail com senha de aplicativo para links de acesso','Idioma pt-BR'],'selections':[dict(zip(cols,r)) for r in decisoes],'pendingInputs':['Domínio e VPS reais','Conta Gmail remetente e senha de aplicativo por canal protegido na ativação','Chaves de IA por instalação, modelo escolhido e política de cota/custo','Contas/escopos Zernio','Operador/tronco SIP','Destino externo de backup'],'sources':sources,'qualification':'NÃO EXECUTADA; somente leitura e documentação.'}
(root/'_evidence/tool-selection.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

secao('03-infrastructure-matrix.md','Fechamento das ferramentas por finalidade — MP-1.1', '''
Gemini principal e Gmail com senha de aplicativo são decisões explícitas de Rica. Bibliotecas novas e integrações servidor são propostas técnicas sujeitas a direitos, versão fixa e testes, sem instalação realizada. Os catálogos de dependências existentes permanecem a referência completa; a tabela abaixo define escolhas funcionais, sem atualizar dependências indiscriminadamente.

| ID | Aplicativo | Finalidade | Ferramentas e estratégia | Versão/base | Estado | Tarefas |
|---|---|---|---|---|---|---|
'''+ '\n'.join('| '+' | '.join(r)+' |' for r in decisoes)+'''

Retirar Resend é mudança futura de código do DMFlow; a presença atual no inventário é fato histórico. Gmail da instalação envia os links; o usuário recebe no e-mail cadastrado, sem exigir que todo destinatário seja Gmail. A senha de aplicativo não é chave AI Studio nem senha comum da Conta Google.

Domínio/VPS, conta remetente, operadores e destino de backup são entradas operacionais do instalador, sem fornecedor obrigatório universal. A instalação continua única, com um domínio raiz e uma VPS. Backup externo não hospeda aplicativos. Tokens e senhas não são incluídos no repositório.

Authlib1.7.0 e openid-client6.9.1 são adições delimitadas para adaptadores OIDC, não substituições de sessões/RBAC. Better Auth1.7.30 é reutilização do Madison, com Core novo a homologar. Imagens/digests e compatibilidade permanecem MP-007/019; as versões propostas não representam pacotes instalados.

Fontes: [Authlib](https://docs.authlib.org/en/v1.7.0/oauth2/client/web/starlette.html), [openid-client](https://github.com/panva/openid-client/releases/tag/v6.9.1), [Better Auth](https://better-auth.com/docs/plugins/generic-oauth), [Restic](https://restic.readthedocs.io/en/stable/030_preparing_a_new_repo.html), [registro estruturado](_evidence/tool-selection.json).
''')

secao('06-api-integrations.md','IA principal e descoberta dinâmica de modelos — decisão de Rica', '''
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
''')

secao('05-authentication.md','Cadastro e link de acesso com Gmail — opção2 confirmada', '''
Decisão de Rica: depois da instalação/cadastro, enviar link de acesso pelo Gmail com senha de aplicativo. Gmail é transporte de e-mail; OIDC continua estabelecendo identidade e sessões independentes. Não substituir esse pedido por “Entrar com Google”.

Fluxo planejado:

1. Instalador conclui infraestrutura e entrega início protegido ao primeiro responsável por canal local/SSH. O segredo de configuração inicial é temporário e de uso único, sem publicação ou log aberto.
2. Responsável cadastra seu e-mail e configura remetente Gmail/senha de aplicativo em canal HTTPS protegido. Isso ocorre na ativação, sem exigir chaves de IA ou de outros aplicativos para instalar a base.
3. Enviar confirmação de acesso ao e-mail cadastrado. Falha SMTP preserva cadastro pendente e permite nova tentativa; não ativa administrador público nem imprime link nos logs.
4. Link autenticador com validade proposta de15min, consumo único, resposta sem enumerar contas, limites de tentativas e callback exato. Vínculos existentes nunca são unidos apenas por e-mail. Administração e associações a módulos exigem permissões explícitas.
5. Após autenticar no provedor de identidade, módulos recebem código OIDC e criam suas sessões locais. Abrir módulo diretamente continua permitido sem Core.

Gmail usa smtp.gmail.com465/TLS ou587/STARTTLS com verificação de certificado, usuário remetente e senha de aplicativo guardada como segredo. A Conta Google precisa oferecer senha de aplicativo e ter verificação em duas etapas; políticas de conta/Workspace podem restringir. A senha comum da conta não é solicitada. [Documentação Google](https://support.google.com/accounts/answer/185833?hl=pt-BR)

**Lacuna de implementação explicitada:** configurar SMTP no Keycloak não comprova login por link. O fluxo central requer extensão de autenticação compatível e revisada. Candidato técnico: [sky-cloak/keycloak-magic-link](https://github.com/sky-cloak/keycloak-magic-link), cuja fonte declara0.3.0/Apache2 e base26.0.7. Isso não comprova compatibilidade com Keycloak26.8.4, segurança ou direitos de todos os artefatos. MP-002/019/086 bloqueiam liberação até revisar fonte/licença, fixar referência/checksum e testar.

Não selecionar automaticamente a alternativa PhaseTwo: sua fonte declara Elastic License2 e precisa de avaliação específica para distribuição/uso. Não substituir Keycloak, desativar suas proteções ou usar link de recuperação de senha como login improvisado para contornar essa lacuna. Se candidato não passar, apresentar solução revisada antes de implementar.

Testes obrigatórios: expiração, repetição concorrente, reinício, scanner/prévia de e-mail sem consumo indevido, CSRF/state/callback, destinatário/usuário errado, limite de envio, SMTP revogado, cadastro interrompido, sessão SSO e recuperação administrativa. Nenhum envio real foi efetuado nesta fase.

O DMFlow mantém temporariamente o login próprio e Gmail existentes até homologar SSO e o novo fluxo, preservando AuthSession/jti. Retirar Resend é tarefa própria, sem apagar dados de cadastro ou credenciais antigas; configurações anteriores podem ser arquivadas privadamente, sem uso como alternativa no alvo novo.
''')

secao('01-scope-matrix.md','Complemento explícito de escopo: Gmail e catálogo de IA', '''
A instrução posterior de Rica acrescenta mudanças delimitadas, sem autorizar implementação nesta fase:

| Aplicativo | Mudança obrigatória planejada | Preservação | Arquivos afetados |
|---|---|---|---|
| DMFlow | Retirar Resend, manter Gmail/senha de aplicativo e integrar acesso central; Gemini principal e catálogo completo | Cadastro, tokens de uso único, sessões/jti, workspaces e fluxos | backend/src/lib/email.ts, env.ts, routes/auth.ts, lib/flow-ai-provider.ts; packages/flow-core/src/ai-models.ts; telas de IA/conexões, documentação e testes |
| Madison | Preferência Gemini em novas configurações, catálogo dinâmico para3 provedores | CLI/SDK existentes, conversas, brain, agendador e aprovação humana | packages/core/madison/providers/providers.ts; apps/server/src/model-choice.ts e runtime; configuração/env schema; libs/setup/model-status e telas model-provider |
| KLEAD | Adaptador Gemini e seleção dinâmica em tarefa separada | Instâncias existentes, Groq histórico, prompts e todas as regras SDR/IA/roleta/CRM | services/responder_service.py, main.py, formulários de IA e contrato de catálogo novo |
| Studio | Preferência Gemini/catálogo onde compatível com assistente | Motores/voz/transcrição locais, outros assistentes/projetos e autorização de arquivos | interface/ias.mjs, contas-ia.mjs, código servidor e interface de seleção; sem reescrever motor |
| Core/IdP | Ativação do Gmail, cadastro/link e referências de modelos com escopo | Independência dos módulos e perfis locais | apps/core/connections e setup novos; infrastructure/identity, secrets e instalador |

Não remover Groq, opções de assistentes ou funções não mencionadas. Modelos selecionados em configurações existentes não são substituídos automaticamente. As tarefas MP-085–090 tornam esse complemento rastreável, com testes e reversão próprios.
''')

secao('07-installer-spec.md','Ativação após instalar: Gmail e IA por instalação', '''
Separar instalação técnica de ativação: criar início protegido para o primeiro responsável, concluir cadastro, configurar Gmail com senha de aplicativo e enviar link de confirmação. Sem Gmail válido, estado pendente e recuperação por canal administrativo; sem autenticação pública insegura ou link sensível impresso. Remetente é configurado uma vez por instalação; cada destinatário recebe em seu próprio e-mail.

Resend sai da configuração-alvo do DMFlow. Mapear GMAIL_USER/GMAIL_APP_PASSWORD/GMAIL_SMTP_PORT existentes, preservando compatibilidade e sem revelar valores. Não instalar servidor de e-mail adicional nem alterar MX alheio. Gmail é independente da chave Google AI Studio.

Depois do acesso, o responsável cadastra chave Gemini, escolhe um modelo do catálogo consultado e, se desejar, cadastra OpenAI/Anthropic. Sem chave/modelo, somente funcionalidades dependentes de IA ficam pendentes. Não consultar contas, listar modelos ou enviar mensagem real com credencial sem autorização durante o planejamento.

Pré-verificação futura registra disponibilidade da conta Gmail/senha de aplicativo, transporte TLS, quotas do remetente, catálogo completo/compatibilidade do modelo, estado do plano Google e política de custos. Nunca configurar faturamento ou substituir chave/modelo silenciosamente. Instalação repetida preserva escolhas e registros.
''')

secao('09-testing-and-rollback.md','Cenários adicionais: Gmail e catálogo dinâmico', '''
| ID | Cenário | Resultado exigido | Tarefas |
|---|---|---|---|
| T23 | Três catálogos, mais de5 modelos e várias páginas | Todos os IDs retornados preservados, sem lista estática; parcialidade explícita e cache isolado por credencial/workspace | MP-085/087–090 |
| T24 | Chave inválida/revogada, troca de chave,429, modelo removido ou sem capacidade | Sem vazamento, sem geração ao cadastrar chave, sem mudar escolha anterior ou usar provedor pago automaticamente | MP-085/087–090 |
| T25 | Gmail de instalação, cadastro/link/SMTP e IdP | Sem Resend no alvo; remetente próprio, token único/expirado/replay/reinício/scanner/negação entre usuários e SSO aceitos | MP-086/087 |
| T26 | Gemini principal com preferências anteriores | Novos cadastros usam preferência Gemini; instâncias/chats existentes e regras não alterados; custos/quotas não presumidos | MP-088–090 |

Voltar adaptador de catálogo não apaga chaves/configurações/eventos. Retirar um modelo do catálogo não apaga histórico. Reversão do transporte de e-mail restaura apenas configuração anterior autorizada; não reativa Resend no alvo sem decisão de Rica. Falha de autenticação não autoriza desativar validações ou tornar login local público.
''')
secao('10-release-checklist.md','Complemento de liberação MP-1.1', '''
- PENDENTE: Gemini principal, OpenAI/Anthropic opcionais e escolha explícita de modelo por conta/recurso.
- PENDENTE: catálogos completos paginados, atualização/rotação, capacidades e erros; nenhuma limitação de cinco ou lista fixa.
- PENDENTE: Gmail com senha de aplicativo, cadastro/link central e SSO homologados; Resend retirado do alvo DMFlow.
- PENDENTE: origem/licença/versão da extensão de login central revisadas; Keycloak26.8.4 e clientes homologados.
- PENDENTE: cotas/custo identificados sem promessa de API Gemini universalmente gratuita e sem alternativa paga automática.
- PENDENTE: MP-085–090 e T23–T26 com evidências; funções existentes e escolhas anteriores preservadas.
''')

trocar('00-master-plan.md','MP-1.0-pt-BR','MP-1.1-pt-BR')
secao('00-master-plan.md','Fechamento de ferramentas e decisões posteriores de Rica', '''
Rica autorizou iniciar o fechamento documental e definiu: Gemini/Google AI Studio principal, OpenAI/Anthropic opcionais, catálogo completo consultado por chave ao cadastrá-la, retirada do Resend do DMFlow e Gmail com senha de aplicativo (opção2) para links de acesso. Não há teto dos cinco modelos nem substituição automática de configurações antigas. Custos/cotas Google exigem confirmação; uma chave não garante gratuidade.

A [matriz de ferramentas](03-infrastructure-matrix.md) inclui todos os módulos e as bibliotecas OIDC propostas; o [contrato de IA](06-api-integrations.md) define paginação/compatibilidade e a [autenticação](05-authentication.md) explicita o trabalho do link central. Imagens, direitos, portabilidade e integrações reais continuam sujeitos a homologação.

O backlog passa a90 tarefas:83 obrigatórias,6 opcionais e1 futura. MP-085–090 registram o complemento. IDs anteriores permanecem estáveis; a ordem de execução é topológica, pelas dependências, e não uma simples ordenação numérica. A integração/instalação/liberação inclui essas tarefas antes de ser considerada completa.

Autorização desta etapa: leitura e documentação. “Então comece” iniciou o fechamento de ferramentas proposto na conversa; não foi interpretado como permissão de instalar dependências, editar todos os aplicativos, migrar, contratar ou publicar. Implementação continua por tarefa autorizada.
''')

def arq(estado,caminho):return {'state':estado,'path':caminho}
def novo(n,app,desc,deps,files,risco,aceite,testes,volta):
    return {'id':f'MP-{n:03}','application':app,'description':desc,'priority':'P0','classification':'M','dependencies':deps,'files':files,'complexity':'L','risks':risco,'acceptance':aceite,'tests':testes,'rollback':volta,'status':'PLANNED_AWAITING_TASK_AUTHORIZATION'}

p=root/'_evidence/backlog.json';tasks=json.loads(p.read_text('utf-8'))
assert len(tasks)==84
tasks += [
 novo(85,'IA da suíte','Fixar catálogo dinâmico completo e contrato de credenciais/modelos',['MP-001','MP-007','MP-013'],[arq('planned','docs/contracts/ai-catalog-v1.md'),arq('planned','tests/contracts/ai-catalog/'),arq('existing','DmFlow-main/DmFlow-main/backend/src/lib/flow-ai-provider.ts'),arq('existing','madison-main/madison-main/packages/core/madison/providers/providers.ts')],'Lista parcial/fixa ou modelo incompatível; vazamento de chave/custo inesperado','Gemini principal,3 provedores, paginação completa sem teto5, seleção explícita/capacidades/custo desconhecido; cache por credencial/workspace; sem geração ao cadastrar','Mais de5 modelos, páginas repetidas/interrompidas, chave inválida/rotacionada/revogada,429, modelo retirado e nenhuma alternativa paga automática','Reverter contrato/adaptador sem apagar credenciais, escolhas ou histórico'),
 novo(86,'Identidade/Gmail','Homologar cadastro e link central via Gmail com senha de aplicativo',['MP-002','MP-019','MP-020'],[arq('planned','infrastructure/identity/Dockerfile'),arq('planned','infrastructure/identity/auth-flows/'),arq('planned','apps/core/app/setup/'),arq('planned','tests/integration/auth-magic-link/'),arq('existing','DmFlow-main/DmFlow-main/backend/src/routes/auth.ts')],'SMTP isolado não implementa login; extensão incompatível/licença ou consumo repetido do link','Fonte/extensão/digest aprovados, Gmail por senha de app, primeiro cadastro protegido, link15min/uso único e SSO; sem publicação/contorno de login local','Envio autorizado, token expirado/repetido/concorrente, reinício/scanner, SMTP falho, usuário/callback errado, recuperação e sessões','Preservar identidade/logins; desativar fluxo novo com recuperação privada auditada; sem tornar modo local público'),
 novo(87,'DMFlow','Retirar Resend e integrar Gmail/SSO e modelos dinâmicos',['MP-022','MP-036','MP-085','MP-086'],[arq('existing','DmFlow-main/DmFlow-main/backend/src/lib/email.ts'),arq('existing','DmFlow-main/DmFlow-main/backend/src/env.ts'),arq('existing','DmFlow-main/DmFlow-main/backend/src/routes/auth.ts'),arq('existing','DmFlow-main/DmFlow-main/backend/src/lib/flow-ai-provider.ts'),arq('existing','DmFlow-main/DmFlow-main/packages/flow-core/src/ai-models.ts'),arq('planned','apps/dmflow/tests/contracts/provider-catalog/')],'Remover Resend quebra cadastro; whitelist estática permanece; fluxos/sessões alterados','Alvo sem Resend, Gmail/senha de app configurado na ativação, cadastro/AuthSession/jti preservados, catálogo completo e validação estruturada sem teto nominal','SMTP ausente/inválido, link único/expirado, cadastro preservado em falha, workspace,3 catálogos/paginação/JSON e fluxos atuais','Imagem/configuração compatíveis anteriores com permissão explícita de transporte; preservar cadastros, tokens e preferências'),
 novo(88,'Madison','Adotar Gemini principal e catálogo dinâmico preservando os três ambientes',['MP-024','MP-051','MP-085'],[arq('existing','madison-main/madison-main/packages/core/madison/providers/providers.ts'),arq('existing','madison-main/madison-main/apps/server/src/model-choice.ts'),arq('existing','madison-main/madison-main/apps/server/src/config.ts'),arq('existing','madison-main/madison-main/packages/config/.env.schema'),arq('planned','apps/madison/tests/contracts/dynamic-models/')],'Modelo listado não funciona no CLI; troca silenciosa de provedor/chats ou cobrança','Gemini padrão só em novas configurações; catálogos3 provedores e modelo explícito; SDK/CLIs fixados; chats anteriores/aprovação/brain/agendador preservados','Chave/modelo por provedor, troca/reinício, catálogo com novas IDs, CLI incompatível,401/429 e negação de alteração externa não aprovada','Adaptador/imagem anterior preservando escolhas/chats; não ativar outro provedor pago automaticamente'),
 novo(89,'KLEAD','Adicionar suporte Gemini e catálogo sem alterar regras SDR existentes',['MP-021','MP-027','MP-085'],[arq('existing','KLEAD-main/KLEAD-main/dashboard/backend/services/responder_service.py'),arq('existing','KLEAD-main/KLEAD-main/dashboard/backend/main.py'),arq('planned','apps/klead/dashboard/backend/services/model_catalog_service.py'),arq('planned','apps/klead/dashboard/backend/tests/test_gemini_catalog.py')],'Nova opção interfere em qualificação, distribuição, respostas ou configurações antigas','Adaptador aditivo Gemini/catálogo; instâncias atuais/modelos/prompts/Groq preservados; principal somente em novas escolhas; sem regra SDR/CRM nova','Regressão SDR/IA/resposta/follow-up/roleta/CRM e3 catálogos com simulação, falhas/JSON/sem envio externo','Desativar opção nova, manter instâncias/segredos/histórico e mecanismo anterior; sem perda de dados'),
 novo(90,'Studio','Integrar preferência Gemini e catálogo mantendo motores locais',['MP-025','MP-046','MP-085'],[arq('existing','volktra-editor-main/interface/ias.mjs'),arq('existing','volktra-editor-main/interface/contas-ia.mjs'),arq('planned','apps/studio/interface/modelos-ia.mjs'),arq('planned','apps/studio/interface/testes/modelos-ia.test.mjs')],'Catálogo API não é compatibilidade CLI; credenciais/processos entre projetos ou mudança de mídia','Gemini preferido em novas configurações, modelos dinâmicos por chave, CLIs/projetos preservados, motores locais e nenhum gerador pago novo de imagem/vídeo','IDs novos/indisponíveis, conta/CLI ausente, isolamento de credenciais/projetos, exportações e nenhuma alteração automática de escolha','Preferência/adaptador anterior, credenciais/projetos intactos; tarefas não são apagadas nem refeitas automaticamente')
]
by={t['id']:t for t in tasks}
by['MP-072']['dependencies']+=['MP-086','MP-087','MP-088','MP-089','MP-090']
by['MP-075']['dependencies']+=['MP-085','MP-086','MP-087','MP-088','MP-089','MP-090']
p.write_text(json.dumps(tasks,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

p=repo/'docs/decisoes.md';s=p.read_text('utf-8');s+='''
## ADR-020 — ferramentas, Gmail e catálogo dinâmico (26/12/2026)

Fonte: Rica autorizou iniciar o fechamento e definiu Gemini por chave AI Studio como principal, OpenAI/Anthropic opções e consulta completa de modelos por chave; descartou o limite de cinco. Definiu retirada do Resend do DMFlow e confirmou opção2, Gmail/senha de aplicativo para links após cadastro. Requisito confirmado; implementação não iniciada. Contas/planos não foram contratados nem consultados com segredo.

MP-1.1-pt-BR incorpora90 tarefas, com6 contratos adicionais e dependências topológicas. Banco comum/SSO/monorepo/domínio/idioma/regras de negócio permanecem. Custos/cotas Google não são presumidos. A extensão para link central e bibliotecas OIDC são propostas sujeitas a origem/licença/compatibilidade; não equivalem a recursos instalados. Histórico em docs/master-plan/_evidence/before-tool-selection.json.
''';p.write_text(s,encoding='utf-8')

print('MP-1.1:21 seleções funcionais e90 tarefas documentadas; sem código de aplicativos alterado.')
