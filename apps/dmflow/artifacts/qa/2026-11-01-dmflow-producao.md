# DmFlow — verificação da instalação publicada

Data: 2026-11-01. Agente: Codex. Acesso pelo navegador com sessão já autenticada.

Painel: https://dmflow.arkitekt.space/
Workspace observado: Minha Automação.

## Confirmado na instalação real

- Configurações: execução de **Testar chave salva** para as chaves Zernio 1 e 2. Ambas retornaram **A chave salva está funcionando no Zernio**. Isso comprova a autenticação/consulta usada pelo teste; não comprova entrega de DM.
- As contas @oricasoares e @ramon.imov aparecem vinculadas às chaves 1 e 2, respectivamente.
- Antes da validação não havia fluxos nem triggers; a Visão Geral mostrava 0 triggers ativos e 0 fluxos executados.
- Foi criado, editado, salvo e recarregado o fluxo **Diagnóstico Zernio — 01/11/2026**. Nome, texto e tag persistiram após recarregar.
- Fluxo criado: https://dmflow.arkitekt.space/flows/2c3005ca-26c3-456a-afb8-79c4c76a4602
- O fluxo ficou sem trigger associado. Não foi enviada mensagem a um contato.
- Evidência visual: [fluxo salvo](dmflow-fluxo-diagnostico.png).

## Correções locais adicionais

O editor publicado mostrou **Alterações não salvas** após carregar dados já persistidos. O estado local foi corrigido para comparar o conteúdo persistido, ignorar medições/seleção visual e preservar edições feitas durante uma gravação. A remoção de uma conexão também remove `next` na definição persistida. Três testes de regressão foram adicionados e aprovados.

Total automatizado disponível: 112 testes aprovados entre as execuções finais dos workspaces e integração. Build do frontend após a última alteração aprovado, incluindo lint e tipos.

## Pendente

As correções locais ainda não foram publicadas. A versão em produção mantém os indicadores antigos. Falta identificar o acesso de manutenção correto da instalação (SSH ou Portainer), solicitado ao usuário; o alias SSH existente não identifica por si só esta instalação. Não foi feito deploy nem comprovada entrega no Instagram. A saúde do worker da versão publicada continua sendo apenas o indicador antigo da aplicação, sem verificação independente do consumidor.
