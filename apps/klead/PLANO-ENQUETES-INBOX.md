# Plano de execução — enquetes reutilizáveis no Inbox

Status: implementação local em andamento. Nenhum deploy foi realizado.

## Objetivo e limites

Criar modelos reutilizáveis de enquete para uso em conversas do Inbox, preservando os fluxos existentes de texto, áudio, mídia, IA e confirmações do CRM. A aba **Enquete** administra modelos; ela não é um estágio de lead. Uma enquete enviada mantém uma cópia imutável da pergunta, opções e configuração, independentemente de mudanças posteriores no modelo.

O envio nativo só será oferecido quando o canal efetivo da instância suportá-lo. O KLEAD já possui envio de enquete pelo Evolution GO nas confirmações do CRM, atualmente limitado no código a três opções e uma resposta. A Meta Cloud API não deve ser apresentada como capaz de enviar enquete nativa sem confirmação de suporte. A leitura de votos depende de teste com a versão efetivamente instalada do Evolution GO.

## Regra de execução: um serviço por vez

Em cada wave: (1) inspecionar código, schema e comportamento existentes; (2) registrar a linha de base e os fluxos afetados; (3) alterar somente o serviço/área da wave; (4) rodar testes direcionados; (5) repetir as verificações dos fluxos existentes tocados; (6) revisar o diff e só então avançar. Se houver regressão, interromper a sequência e corrigir antes da próxima wave. Manter commits pequenos por serviço e não sobrescrever mudanças locais do usuário.

## Waves e critérios de avanço

### Wave 0 — Linha de base, somente leitura

- Verificar `git status`, instruções locais, árvore do projeto e diferenças locais em relação ao código analisado.
- Mapear o caminho real de criação, envio, persistência, recebimento e apresentação de mensagens no Inbox.
- Confirmar schema, escopo de tenant, versão instalada do Evolution GO e limites reais de sua API de enquetes.
- Executar a suite atual do backend, lint e build do frontend. Registrar falhas pré-existentes.

**Avanço:** linha de base documentada e nenhum trabalho local sobrescrito.

### Wave 1 — Serviço de persistência PostgreSQL

- Criar modelos de enquete com pergunta, nome interno, opções ordenadas, resposta única/múltipla, padrão, autoria e escopo de tenant.
- Garantir no banco, de forma transacional, no máximo um modelo padrão por tenant.
- Criar registro de cada envio com snapshot imutável, referência opcional ao modelo e ID da mensagem do provider. A exclusão do modelo não pode apagar envios antigos.
- Seguir os padrões de conexão, schema e isolamento já usados pelos serviços PostgreSQL do KLEAD.
- Validar pergunta não vazia, pelo menos duas opções não vazias e limites comprovados do provider no momento do envio.

**Avanço:** testes de isolamento, concorrência do padrão, edição, duplicação e exclusão sem alteração do histórico.

### Wave 2 — Serviço de roteamento e envio

- Reutilizar `send_outbound_poll` e o cliente Evolution GO existentes, ampliando-os apenas após confirmar limites de opções e `maxAnswer` na versão instalada.
- Determinar o canal efetivo pelas regras existentes de roteamento. Não criar fallback silencioso de enquete nativa para texto.
- Preservar os caminhos atuais de texto, áudio, mídia e confirmações do CRM.
- Capturar sucesso, falha e ID externo da enquete para correlacionar respostas futuras.

**Avanço:** testes de roteamento Evolution/Meta, falha de envio, limites do provider e regressão dos envios existentes.

### Wave 3 — API do Inbox

- Adicionar CRUD dos modelos, definição/remoção do padrão e endpoint de envio para uma conversa.
- Aplicar autenticação, acesso à instância e isolamento por tenant em todas as operações.
- Criar o snapshot do envio e sua representação no histórico sem vincular o conteúdo histórico ao modelo mutável.
- Tratar falhas parciais entre persistência e provider de forma explícita, sem indicar sucesso quando o envio falhou.
- Emitir atualização SSE compatível com o fluxo atual do Inbox.

**Avanço:** testes de permissões, validação, erro do provider, repetição da requisição e leitura do histórico.

### Wave 4 — Frontend do Inbox

- Adicionar a aba **Enquete** como área de gestão, sem convertê-la em filtro de estágio.
- Implementar listagem, estado vazio, criação, edição, duplicação, exclusão confirmada e padrão único.
- Adicionar ao compositor um seletor de modelos com o padrão primeiro, preview e envio. Oferecer ação rápida para o padrão somente se couber na interface existente.
- Mostrar enquetes enviadas no histórico com pergunta e opções do snapshot; mostrar respostas apenas quando verificadas.
- Preservar os controles atuais e verificar responsividade, acessibilidade básica, loading, sucesso e erro.
- Resolver explicitamente o destino do filtro atual **Iniciou conversa** ao aplicar a navegação solicitada.

**Avanço:** lint, build e revisão manual dos fluxos existentes do Inbox e dos estados da nova interface.

### Wave 5 — Recebimento de respostas, condicionado ao provider

- Enviar uma enquete de teste pela versão instalada do Evolution GO e registrar o payload real de voto e de mudança de voto, sem expor dados sensíveis.
- Verificar se o provider oferece opções decodificadas, identidade do contato e referência à enquete enviada. Não inferir voto a partir de payload criptografado.
- Se houver suporte comprovado, processar votos no webhook com associação por ID externo, idempotência e atualização de seleção, mantendo histórico consistente.
- Se não houver dados interpretáveis, documentar a limitação e entregar envio sem indicador fictício de resposta.

**Avanço:** testes de voto, alteração de voto, duplicidade de webhook, contato errado e associação a múltiplos envios da mesma enquete.

### Wave 6 — Regressão e preparação de entrega

- Executar a suite completa do backend, `npm run lint` e `npm run build` no frontend.
- Conferir manualmente Inbox, confirmações do CRM, texto, áudio, mídia, mensagens recebidas, SSE, permissões e histórico após edição/exclusão de modelo.
- Revisar diff, estado do Git, migração de schema e plano de rollback antes de qualquer deploy.
- Deploy, se solicitado posteriormente, deve seguir o procedimento do projeto, inclusive `docker build` para o frontend.

**Conclusão:** nenhum fluxo crítico existente regrediu; limitações do provider e verificações executadas constam no relatório final.

## Pontos de decisão antes da implementação correspondente

1. **Escopo do modelo:** usar o tenant como escopo para permitir reutilização em qualquer instância/conversa à qual o usuário tenha acesso; confirmar na Wave 0 se o padrão de permissões local exige escopo adicional.
2. **Quantidade e múltiplas respostas:** a interface não deve aceitar uma configuração que o canal efetivo não consiga enviar. A API documentada do Evolution GO expõe `maxAnswer`, mas o cliente atual do KLEAD fixa `1` e até três opções.
3. **Meta Cloud API:** manter indisponível o envio nativo até existir suporte confirmado; qualquer alternativa textual futura deve ser identificada como outro formato.
4. **Votos:** recebimento e exibição ficam condicionados a payload decodificado ou endpoint de resultados funcional na versão instalada.
5. **Filtro “Iniciou conversa”:** a navegação pedida o omite; verificar uso atual antes de removê-lo ou realocá-lo.

## Registro da execução local

- Wave 0: `git status` conferido. Arquivos não rastreados preexistentes em `.planning/` e `SEGURANCA.md` preservados. Linha de base: 466 testes do backend, lint e build do frontend passaram.
- Waves 1–4: serviço PostgreSQL próprio, extensão do envio Evolution GO, API do Inbox e interface de gestão/seletor implementados localmente. O caminho anterior de confirmação continua usando resposta única por padrão.
- Wave 5: a versão instalada anuncia `GET /polls/{pollMessageId}/results` com votos, identificador do votante e hashes das opções. Foi implementada consulta sob demanda em rota exclusiva de enquetes, conversão dos hashes SHA-256 pelo snapshot enviado e persistência dos votos por envio/contato. HTTP 404 do provider significa ausência de resultado disponível; não marca a conversa como respondida. A consulta ainda requer validação com uma enquete efetivamente votada na instância de produção. Nenhum webhook de texto, áudio ou mídia foi alterado.
- Verificação da VPS em 2026-09-27, somente leitura: serviço `evolution_go_evolution_go` com 1/1 réplica, imagem `klead-evolution-go:0.7.2-pr145-redacted`. O Swagger do container anuncia `GET /polls/{pollMessageId}/results`. O PR #145 público trata do ciclo de vida/QR da instância, não de votos. Não foi identificado código-fonte local do build na VPS; a existência da rota não comprova que resultados sejam decodificados. Nenhum voto ou mensagem de teste foi enviado.
- Wave 6: suíte do backend, lint e build do frontend executados localmente antes do commit. Nenhum deploy foi feito; o checkout na VPS contém alterações locais não relacionadas e precisa de reconciliação antes de qualquer atualização do serviço.
