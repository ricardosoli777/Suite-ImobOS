"""Tradução dos capítulos e catálogos da revisão, preservando identificadores."""
from localize_pt_br import documento, root, repo
import json

documento('06-api-integrations.md', '''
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
''')

documento('07-installer-spec.md', '''
# Especificação do instalador único

Especificação, sem comando de instalação publicado. Um instalador configura a suíte completa em uma VPS sob um domínio raiz. Orquestra adaptadores dos módulos, sem executar indiscriminadamente instaladores antigos. Interface, ajuda, diagnóstico e entrega principais em pt-BR.

## Pré-requisitos e entradas

Homologação inicial: Ubuntu24.04 LTS amd64, Docker Engine>=28 em correção fixada, Swarm de nó único, referência8vCPU/16GiB/160GiBSSD. Outras distribuições/ARM ficam futuras até testes. Instalações existentes exigem análise de adoção; não substituir Docker/firewall/DNS/configuração/dados silenciosamente.

Entradas sem segredo: domínio raiz, IP/acesso administrativo da VPS, identificação, contato, módulos, fuso, recursos/armazenamento/retenção, registro de imagens, modo DNS e manifesto aprovado. Core na raiz; studio/ads/dm/crm/oa/auth em subdomínios dessa mesma raiz. Sem compra por módulo.

Entradas secretas: token DNS restrito ou DNS manual, acesso de leitura a registro privado se necessário, mecanismo de segredos, canal inicial de administrador e credencial de backup externo. Chaves de provedores são opcionais na instalação de módulos não relacionados; não exigir todas para mostrar o dashboard.

## Estados e recuperação

| Estado técnico | Ação/resultado | Em caso de falha |
|---|---|---|
| discover | Ler OS/Docker/Swarm/redes/portas/volumes/aplicativos e distinguir recursos próprios | Parar com propriedade ambígua; sem alterações |
| preflight | Validar plataforma/recursos/disco/DNS/imagens/conflitos/direitos/relógio | Diagnóstico sem segredos; sem instalação parcial |
| plan | Mostrar rotas/digests/dados/mudanças/pré-requisitos e irreversibilidades | Aprovação para aplicar; leitura não exige aprovação |
| prepare | Trava, estado privado, segredos e cópia de configuração/dados próprios | Preservar estado anterior; permitir retomada |
| dns | Inventariar e criar apenas registros ausentes aprovados, guardando IDs/valores anteriores | Preservar conflitos/terceiros; sem sobrescrita automática |
| platform | Inicializar/reusar Swarm aprovado, labels/redes/segredos/entrada | Reverter apenas recursos próprios novos sem dados, quando seguro |
| data | Criar perfis/bancos/buckets/volumes e executar migração controlada por módulo | Registrar etapa; bloquear dependentes; não apagar bancos |
| identity | Keycloak/realm/clientes/callbacks exatos, início e vínculos locais | Preservar login/recuperação originais |
| applications | Implantar imagens por dependência e prontidão; trabalhadores após schemas | Promover apenas módulos aceitos; sem sucesso global falso |
| ingress/tls | Conferir Host/caminhos e ACME de teste antes de produção | Restaurar apenas rotas/certificados próprios quando seguro |
| verify | Testes de módulo/login/RBAC/banco/mídia/fila/TLS/persistência | Distinguir falhou, ignorado e não testado |
| handover | URLs/versões/guias/backup/diagnóstico sem segredos | Credenciais por canal protegido |
| resume | Comparar estado real e hash do plano; retomar marco aceito | Replanejar se ambiente/entradas/fonte mudaram |
| update/rollback | Fixar versão, verificar backup/schema e promover com testes | Voltar código só com schema compatível; senão manutenção/restauração |

Estado versionado fora do código, por exemplo /var/lib/imobos/installer/state.json com acesso restrito; segredos separados. Trava e ID da operação impedem aplicação concorrente. Simulação não provisiona recursos. Mudança material em plano/imagem/entrada invalida aprovação anterior.

## DNS e SSL

Adaptador padrão Cloudflare com token restrito à zona; modo manual para demais provedores. Confirmar zona/raiz; listar antes de criar A/AAAA/CNAME; preservar MX/TXT/CAA/NS e registros existentes. CNAME não coexiste com A/AAAA no mesmo nome. Guardar IDs criados e valores próprios anteriores; não excluir registros alheios. [API DNS Cloudflare](https://developers.cloudflare.com/api/dns/records/methods/create/)

A para raiz/subdomínios habilitados no IPv4 validado. AAAA somente com IPv6/TLS comprovados. Nome SIP/mídia usa DNS sem proxy quando necessário; proxy HTTP não transporta UDP/RTP. Curingas DNS/certificado são opcionais e não expõem módulos desativados.

Traefik controla80/443, prioridades e certificados persistentes. HTTP-01 padrão; primeiro ACME de homologação, depois produção com DNS/rotas verificados e aplicação autorizada. DNS-01 somente justificado e com token restrito. Monitorar renovação/validade. [ACME Traefik](https://doc.traefik.io/traefik/reference/install-configuration/tls/certificate-resolvers/acme/)

## Ordem de dados e serviços

Redes/segredos → PG → schemas/inicialização por módulo → Redis/MinIO/Evolution/Asterisk → Keycloak → backends/trabalhadores/frontends → Core → rotas finais/verificação. Dependências independentes podem iniciar em paralelo técnico; promoção depende de prontidão/registro, sem esperas fixas ou depends_on do Compose no Swarm.

Adoção PostgreSQL exige MP-008/009, backups próprios e pausa de escritores. Criação de usuário/perfil/banco é idempotente, sem redefinir senhas/dados. Separar seed DMFlow; conter efeitos de inicialização KLEAD. SQLite com escritor único e backup consistente.

Não sobrescrever .env existente. Mapear nomes conhecidos e preservar chaves de criptografia/sessão. Perguntar somente sobre conflito/ausência material. Templates sem valores reais; adaptadores *_FILE testados por módulo. Segredo inválido bloqueia o serviço, sem chave vazia como alternativa.

## Falhas e desinstalação

Persistir etapas, resultados, recursos e hash de aprovação. Ao falhar, interromper dependentes novos, manter logs sem segredos, dados bem-sucedidos e recursos externos; oferecer retomada segura. Não reverter bancos automaticamente, duplicar DNS, apagar volumes ou redefinir administradores.

Desinstalação futura deve parar serviços próprios preservando volumes/backups/configuração/histórico DNS. Exclusão definitiva exige autorização explícita separada e fica fora do aceite básico.

## Diagnóstico e testes

Pacote sem segredos: versões/digests/plataforma/prontidão/etapa/IDs de recursos/schemas/contagens ou checksums não pessoais/filas/backup. Excluir .env, chaves/tokens, payload bruto de leads, contatos e mídia de clientes.

Aceite: instalação limpa; repetição sem duplicar recursos/senhas; interrupção/retomada em cada estado; plano alterado; conflito DNS; token/TLS/registro/imagem inválidos; falha de migração; falta de recursos; restauração; atualização/reversão; recuperação de login original. Nenhuma chamada/post/mensagem/anúncio/custo real sem autorização específica.
''')

documento('09-testing-and-rollback.md', '''
# Testes, homologação e reversão

Nenhum teste/compilação/migração de aplicativo foi executado nesta fase. Há894 arquivos reconhecidos de teste no [inventário](../fase-001/evidencias/test-files.json). A matriz define evidências futuras, sem resultados aprovados.

## Registro de evidências

Cada tarefa registra ID, escopo aprovado, fonte/imagem/tokens imutáveis, ambiente/plataforma/recursos, dados sintéticos, comando/ação, resultado, evidência mínima, falha/reteste e reversão. Segredos, contatos reais e payloads brutos não entram em relatórios públicos.

Preparar testes também pode alterar schemas ou chamar provedores: usar bancos sintéticos isolados, contas de teste separadas e envio externo desabilitado. Não importar módulos KLEAD casualmente: inicialização pode executar DDL, webhooks e tarefas.

## Matriz de testes

| ID | Cenário | Resultado exigido | Tarefas |
|---|---|---|---|
| T01 | Importação/histórico/manifesto | Preservar snapshots e histórico; origem/exclusões aprovadas | MP-002–006 |
| T02 | Compilações/dependências independentes | Cada aplicativo testa no próprio ambiente, sem atualização forçada | MP-004/007 |
| T03 | PG14/16→18.7 e schema18 | Restauração, contagens, restrições, drivers e regressão por banco; volume antigo preservado | MP-008/009 |
| T04 | Isolamento banco/rede | Negar banco alheio e privilégios de aprovação/superusuário a agentes | MP-010/012/018 |
| T05 | Bloqueio de disparos KLEAD | Negar interface/início/repetição/geração/envio em todos os perfis; manter cancelamento/histórico | MP-028/029 |
| T06 | Funções preservadas KLEAD | SDR/IA/respostas/roleta/follow-up/WhatsApp/inbox/CRM/funil/histórico equivalentes | MP-027–035 |
| T07 | Nova entrada de leads | Formulário autorizado no vínculo certo, política atual, campos/origem/consentimento | MP-030–035 |
| T08 | Deduplicação de entrega/submissão | Repetição/concorrência/Meta direto+Zernio/falha/reinício com efeito único; submissões distintas preservadas | MP-032/033 |
| T09 | Provedor/segurança/falhas | Assinatura/versão/receptor inválidos, atraso, sem telefone, conta ambígua, revogação/429/5xx tratados | MP-030–035/037 |
| T10 | DMFlow | Gatilho/comentário/DM, RBAC, filas, mídia e recuperação preservados | MP-036–039 |
| T11 | Telefonia Oferta Ativa | Chamada autorizada, áudio bidirecional, WSS/registro/NAT/transferência/desligamento/pontes/sessão/RTP | MP-040–043 |
| T12 | Exportação Studio | Edição/animação/carrossel/transcrição/exportação equivalentes; sem vazamento de caminhos/comandos/credenciais | MP-044–050 |
| T13 | Tarefas persistentes Studio | Reinício por fase, concessão, cancelamento, conclusão idempotente e limites de temporários/cota | MP-047/050 |
| T14 | Madison | Login servidor, relatórios/chat/regras/brain/agendador; agente sem autoaprovação | MP-051–055 |
| T15 | SSO por módulo | Login direto, vínculo seguro, callbacks exatos, RBAC, validade/logout/revogação/rotação | MP-019–026 |
| T16 | Visual/componentes/idioma | Cobrir85 telas e262 unidades, pt-BR principal, teclado/contraste/responsividade/temas e regressão | MP-056–061 |
| T17 | Core/estado | Ordem/URLs/permissões corretas, horário de observação, métricas ausentes como indisponíveis | MP-062–065 |
| T18 | Integrações opcionais | Desligar/falhar não quebra origem; escrita consentida e encaminhamento idempotente | MP-066–068 |
| T19 | Instalador | Limpo/repetido/retomada/conflito/adoção/falha/segredo/TLS/digest/atualização | MP-069–074 |
| T20 | Restauração | Banco/SQLite/arquivos/credenciais/Evolution/empresa/IdP coerentes em host isolado | MP-016/078 |
| T21 | Carga concorrente | Telefonia/inbox estáveis durante renderização/Ads/filas; limites CPU/RAM/IO/disco documentados | MP-077 |
| T22 | Liberação segura | Direitos/avisos/SBOM/imagens/manifestos e revisão de segurança; sem segredos/clientes | MP-079/080 |

Usar valores esperados e fluxos concretos, reutilizando testes relevantes. Evitar testes triviais que só repetem implementação. Novos testes cobrem persistência, vínculo OIDC, portabilidade, DNS e recuperação.

## Comparação com a referência

KLEAD: capturar estados e efeitos sem disparos com provedores simulados; comparar após cada tarefa de remoção, Zernio, autenticação, tema e PG. Não reinterpretar estágios CRM/CAPI.

DMFlow: fluxos/tags/tarefas/IDs/mídia. Oferta Ativa: contatos/relatórios/sessões/perfis e mídia em tronco autorizado. Studio: dimensões/codecs/quadros/texto/sincronia de áudio e metadados; tema não altera mídia exportada. Madison: entradas/regras/aprovações/resultados agendados, sem exigir igualdade literal de texto não determinístico de IA.

## Unidades de reversão

| Mudança | Reversão | Cuidado |
|---|---|---|
| Tema/navegação | Adaptador/tokens/imagem anteriores | Preservar dados/histórico |
| Remoção de disparos | Código/configuração anteriores apenas com decisão explícita | Não reabilitar disparos automaticamente |
| Zernio | Sinalizador por vínculo e adaptador anterior | Manter deduplicação/eventos; Meta direto sem repetir contato |
| SSO | Configuração/imagem anteriores e login original preservado | Revogar sessões; sem tornar modo local público |
| Imagem de aplicativo | Digest/configuração compatíveis anteriores | Conferir compatibilidade do schema |
| Schema aditivo | Reverter app e manter tabelas/colunas novas | Não apagar registros automaticamente |
| Versão principal PG | Cluster/cópia congelada com binários originais | Não montar volume18 em14/16; reconciliar escritas posteriores |
| SQLite | Arquivo original e aplicativo compatível com contagens verificadas | Sem escritores divergentes; preservar dados novos para conciliação |
| DNS/TLS | Estado anterior de registros/rotas/certificados próprios | Preservar registros alheios e certificados em uso |
| Falha parcial instalador | Retomar estado verificado ou parar serviços novos sem estado | Sem apagar dados ou recursos externos |
| Tarefa/exportação Studio | Trabalhador anterior e estados persistentes | Conciliar conclusão ambígua, sem renderizar/publicar às cegas |
| Publicação/anúncio/chamada | Compensação específica ou revisão humana | Voltar código não desfaz efeito externo |

## Troca controlada e restauração

Preparar backup verificado e imagem/configuração anterior; manutenção só onde necessária; drenar/parar escritores; copiar schema/dados; restaurar em destino isolado; verificar contagens, restrições, IDs, permissões e comportamento; trocar rota/vínculo controlado; observar; promover ou interromper para recuperar. Nunca sobrescrever a única cópia de origem.

Novas escritas podem ser perdidas por restauração simples. Exigir conciliação de diferenças ou ponto de recuperação explicitamente aceito antes de reversão destrutiva. Downgrade lógico PG não é presumido. Perda de dados/compensação externa exigem autorização separada.

## Conclusão

Tarefa concluída somente com evidência aceita e reversão verificada ou limite irreversível documentado. Não executado é NÃO TESTADO. Prontidão é diferente de processo HTTP vivo. Checklist reflete evidência real, sem presumir sucesso pelo cronograma.
''')

documento('10-release-checklist.md', '''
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
''')

documento('04-design-system-plan.md', '''
# Aplicação do Design System existente e proposta visual

**A fundação canônica já existe.** Reutilizar [packages/design-system oficial](https://github.com/ricardosoli777/Suite-ImobOS/tree/49ead060c65d8682716732fd8cf2407927d6c9c5/packages/design-system), tokens.json v0.2 e a [fonte verificada](_evidence/official-source.json). Não criar biblioteca, pacote ou metodologia paralelos. Idioma principal de interfaces e documentação: pt-BR.

## Tokens e exportações

| Família existente | Fundação | Estratégia |
|---|---|---|
| Tipografia | Inter, system-ui, sans-serif | Preservar alternativas; empacotar fonte somente com direitos/disponibilidade verificados |
| Cores semânticas | background/surface/border/text/muted/primary/onPrimary claro/escuro | Alias para variáveis locais; não alterar significados de estados de negócio |
| Acentos | Studio rosa/Ads laranja/DMFlow roxo/KLEAD azul/Oferta Ativa verde | Identificação de navegação; nunca único indicador de estado |
| Espaçamento | xs4/sm8/md16/lg24/xl32 | Adaptar escalas localmente |
| Raios | sm4/md8/lg12 | Variantes das primitivas existentes |
| Navegação | overview/studio/ads/dmflow/klead/oferta-ativa/connections/settings | Categorias na ordem oficial, sem confundir com cronograma técnico |

Complementar o mesmo pacote com CSS gerado, metadados tipados e adaptadores opcionais. Novos tokens de perigo/sucesso/aviso/foco/elevação exigem mapear significados e aprovação; não substituir v0.2 por paleta arbitrária. Saída gerada identifica versão/hash da fonte e não é editada manualmente.

## Adaptação por framework

| Aplicativo | Primitivas atuais | Adaptação | Limite |
|---|---|---|---|
| KLEAD | AppHeader/AppShell/PageHeaderShell/ErrorBoundary; globals.css --wz-*; Tailwind4 | Mapear --wz-bg/surface/text/border; manter @theme; retirar valores fixos por tela | Sem reescrever DOM/eventos/SDR/CRM; páginas públicas/legais/checkout com regras próprias |
| DMFlow | components/ui cva/Radix, globals.css, Tailwind3, lib/theme.ts | Variáveis HSL/RGB compatíveis; preservar variantes/ajuda/refs | Manter React18; sem binários React19 |
| Madison | Tokens product/legacy e CSS gerado; ui/ai-elements | Mapear semântica no seletor visual existente e regenerar pelo fluxo original | Preservar gráficos/chat/aprovações/editores e avisos |
| Oferta Ativa | index.html/atendimento.html/agent.js e CSS estático | CSS leve/tokens/navegação, preservando seletores e eventos SIP | Sem impor React; testar teclado/áudio |
| Studio | interface/publico/*.css/*.js e data-tela | Alias tema/programa/editor/mídia/ferramentas; nome Studio e estados seguros servidor | Preservar canvas/WebGL/geometria/texto/exportação/motores |
| Core | Aplicativo novo | Consumir CSS oficial; reutilizar primitivas com direitos verificados | Sem Design System duplicado ou métricas inventadas |

## Inventário de telas e componentes

85 telas/visões:27 páginas KLEAD,14 DMFlow,16 Madison,2 HTML Oferta Ativa e26 data-tela Studio. Foram encontrados262 arquivos de componentes/módulos/estilos; isso não equivale a262 widgets distintos em execução. Há793 símbolos de funções candidatas no levantamento estático, sem alegação de componentes únicos ou cobertura funcional.

Catálogos individuais: [telas](_evidence/screens.json), [unidades](_evidence/components.json), [símbolos](_evidence/inline-components.json). Rotas podem ter aliases, proteção e estado dinâmico. Studio usa seções de interface/publico/index.html; Oferta Ativa concentra estados em dois HTMLs. Grupos Next são retirados das URLs exibidas, mantendo caminho original.

## Famílias reutilizáveis

| Família | Reutilização | Adaptação/evidência |
|---|---|---|
| Estrutura/menu/cabeçalho/caminho | Componentes atuais e metadados oficiais | Recolhimento responsivo/foco de rota; exceções em login/páginas legais |
| Botão/campo/seletor/diálogo | Primitivas locais | Tokens, desabilitado/ocupado/erro, foco/teclado |
| Tabelas/listas/cartões | Listagem/paginação existentes | Densidade/contraste/refluxo; filtros/ações preservados |
| Fluxos/canvas/editores | Implementação integral | Tema fora do canvas quando possível; não alterar arraste/coordenadas/mídia exportada |
| Inbox/chat/áudio | Conversas/compositor/reprodutor atuais | Contraste/rolagem; não quebrar não lidos/envio/respostas automáticas |
| Funil/CRM/roleta | Arraste/estado/permissões | Somente tokens/estrutura; comparação comportamental |
| Relatórios/gráficos | Componentes atuais | Rótulos consistentes; sem dados/atribuição inventados |
| Avisos/vazio/erro | Padrões de mensagens atuais | Texto pt-BR, erro sem segredo e indisponibilidade explícita |
| Login/configurações | Propriedade/RBAC e OIDC novo | Tarefa de segurança separada; estilo não remove proteção |
| Telefonia | SIP/WebRTC existentes | Preservar permissões de microfone/dispositivo e ciclo da chamada |
| Prévia/exportação | Motor/saída atuais | Tema da interface não altera paleta/fonte/layout da mídia do cliente |

## Dashboard e navegação

[review.html](review.html) contém proposta interativa exclusiva de planejamento com tokens oficiais claros/escuros, troca de tema e categorias. Ordem: **Conteúdo → Anúncios → Automação → CRM → Prospecção**. Conteúdo Studio; Anúncios Madison; Automação DMFlow; CRM KLEAD; Prospecção Oferta Ativa.

Estrutura proposta: menu persistente, identificação de domínio/módulo/workspace, acesso ordenado aos cinco módulos, área de estado inicialmente não verificado, referências de conexões e revisão. Produto usa subdomínios, sem iframes permanentes. A proposta não acessa hosts não configurados nem envia requisições a provedores.

Indicadores mostram indisponibilidade até existir fonte verificada. Sem contagens fictícias de leads/vendas/gastos/usuários/saúde, ou conexão/instalação presumida. Textos principais em pt-BR; identificadores técnicos originais preservados.

## Acessibilidade e regressão

Teclado, foco visível, leitores de tela, zoom/refluxo, movimento reduzido, erros claros e contraste WCAG AA. Texto normal4,5:1 e grande3:1; componentes/estados exigem avaliação própria. [Orientação W3C](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

Calcular combinações reais. Usar rótulos/ícones junto às cores; preservar avisos de marca/provedor e licenças de fontes/mídia. Aprovar proposta, adaptar por família, registrar antes/depois e testar regressões. Reverter tema restaura adaptador/versão anteriores sem tocar dados.
''')

traducao = {
 'Preserve workflow; adapt existing tokens/shell after approval; do not replace framework':'Preservar fluxo; adaptar tokens e estrutura após aprovação; manter framework',
 'Reuse current view/engine; Studio branding and token adapter; map desktop-only interactions to explicit server workflows':'Reutilizar visão/motor; nome Studio e adaptador de tokens; mapear ações desktop para fluxos servidor explícitos',
 'Preserve existing component/module; apply local token/shell adapter':'Preservar componente/módulo; aplicar adaptador local de tokens e estrutura',
 'Reuse existing primitive; map semantic CSS tokens; retain props/events':'Reutilizar primitiva; mapear tokens CSS semânticos; preservar propriedades/eventos',
 'Reuse static module/styles; bind shared tokens locally; preserve handlers/render engine':'Reutilizar módulo/estilos; associar tokens localmente; preservar eventos/motor de renderização',
 'Sensitive workflow: functional regression required':'Fluxo sensível: verificar regressão funcional',
 'Verify local-device, credentials and process-control assumptions before server exposure':'Verificar premissas de dispositivo local, credenciais e controle de processos antes de expor no servidor',
 'Visual/interaction regression required':'Verificar regressão visual e de interação',
 'Preserve props/events/business behavior; semantic token/shell adaptation only':'Preservar propriedades/eventos/regras; adaptar somente tokens semânticos e estrutura'
}
catalogos={}
for nome in ['screens','components','inline-components']:
    p=root/f'_evidence/{nome}.json';rows=json.loads(p.read_text('utf-8-sig'))
    for row in rows:
        for k in ['treatment','review']:
            if row.get(k) in traducao:row[k]=traducao[row[k]]
    p.write_text(json.dumps(rows,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');catalogos[nome]=rows

mapa={'UI-STUDIO':'MP-057','UI-ADS':'MP-058','UI-DMFLOW':'MP-059','UI-KLEAD':'MP-060','UI-OA':'MP-061'}
p=root/'04-design-system-plan.md'
with p.open('a',encoding='utf-8') as f:
    f.write('\n## Telas individuais\n\n“Adaptar” preserva o fluxo; remoção de disparos pertence somente à tarefa própria KLEAD.\n\n| Aplicativo | Rota/visão | Fonte existente | Tarefa | Tratamento |\n|---|---|---|---|---|\n')
    for r in catalogos['screens']:f.write(f'| {r["app"]} | `{r["route"]}` | `{r["path"]}` | {mapa.get(r["task"],r["task"])} | {r["treatment"]} |\n')
    f.write('\n## Arquivos de componentes, módulos e estilos\n\n| Aplicativo | Arquivo | Tratamento | Revisão exigida |\n|---|---|---|---|\n')
    for r in catalogos['components']:f.write(f'| {r["app"]} | `{r["path"]}` | {r["treatment"]} | {r["review"]} |\n')
    f.write('\n## Símbolos de componentes incorporados\n\nCandidatos estáticos, sem afirmar execução ou unicidade de componentes. Os nomes e linhas mantêm a fonte original.\n\n| Aplicativo | Fonte | Símbolo | Linha | Tarefa | Tratamento |\n|---|---|---|---|---|---|\n')
    for r in catalogos['inline-components']:f.write(f'| {r["app"]} | `{r["path"]}` | `{r["symbol"]}` | {r["line"]} | {r["task"]} | {r["treatment"]} |\n')
