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
## Cenários adicionais: Gmail e catálogo dinâmico

| ID | Cenário | Resultado exigido | Tarefas |
|---|---|---|---|
| T23 | Três catálogos, mais de5 modelos e várias páginas | Todos os IDs retornados preservados, sem lista estática; parcialidade explícita e cache isolado por credencial/workspace | MP-085/087–090 |
| T24 | Chave inválida/revogada, troca de chave,429, modelo removido ou sem capacidade | Sem vazamento, sem geração ao cadastrar chave, sem mudar escolha anterior ou usar provedor pago automaticamente | MP-085/087–090 |
| T25 | Gmail de instalação, cadastro/link/SMTP e IdP | Sem Resend no alvo; remetente próprio, token único/expirado/replay/reinício/scanner/negação entre usuários e SSO aceitos | MP-086/087 |
| T26 | Gemini principal com preferências anteriores | Novos cadastros usam preferência Gemini; instâncias/chats existentes e regras não alterados; custos/quotas não presumidos | MP-088–090 |

Voltar adaptador de catálogo não apaga chaves/configurações/eventos. Retirar um modelo do catálogo não apaga histórico. Reversão do transporte de e-mail restaura apenas configuração anterior autorizada; não reativa Resend no alvo sem decisão de Rica. Falha de autenticação não autoriza desativar validações ou tornar login local público.
