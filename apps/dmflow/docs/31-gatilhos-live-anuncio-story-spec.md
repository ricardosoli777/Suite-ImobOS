# Gatilhos de Live, anúncio e Story — especificação e ondas

Criado em 03/11/2026. Base: documentação de webhooks do Zernio (`message.received`, `comment.received`, `referral.received`) e código atual (`worker/src/engine/resolve-event.ts`, `parse-zernio-payload.ts`, `backend/src/routes/triggers.ts`). A integração única de conexões continua sendo o Zernio ([docs/11](11-conexoes-zernio.md)); as tabelas de webhooks da Meta em [docs/03](03-motor-de-fluxos.md) são históricas.

## Princípios de compatibilidade

1. Os gatilhos `comment`, `dm_keyword` e `dm_default` não mudam de comportamento. Tipos novos entram como ramos adicionais e só são consultados quando o evento os indica.
2. `PostTrigger.type` é `String`: tipos novos não exigem migração. Campos novos, quando necessários, serão colunas opcionais, validadas antes pelo `scripts/qa_migrations.py` em banco descartável.
3. Uma onda por entrega, com CI, deploy e verificação antes da seguinte.
4. A base de conhecimento da IA ([`instagram-flow-knowledge.ts`](../backend/src/lib/instagram-flow-knowledge.ts)) só afirma o que está implementado.

## O que o Zernio entrega

| Caso | Evento | Campo | Situação |
|---|---|---|---|
| Comentário em Live | `comment.received` | `comment.isLive: true` (só Instagram) | Onda 1 |
| Comentário em conteúdo impulsionado | `comment.received` | `comment.ad` (`id`, `title`, `originalMediaId`) | Onda 1 |
| Menção em Story | `message.received` | `attachments[].type="share"`, `originalType="story_mention"` | Onda 2 |
| Clique em anúncio / link com `ref` | `message.received` (`metadata.referral`) ou `referral.received` | `ref`, `source`; `ad_id` só no Messenger | Onda 3 (adiada) |
| Resposta a Story | `message.received` | não documentado (talvez `metadata`) | Onda 4 (não iniciada; precisa de payload real) |
| Novo seguidor | — | sem evento | Fora de escopo |

## Resumo do estado

| Onda | Escopo | Estado |
|---|---|---|
| 0 | Spec e testes de regressão | Concluída |
| 1 | Comentário em Live e em anúncio | Publicada em 03/11/2026 (`63d45dd`), sem teste real |
| 2 | Menção em Story | Publicada em 03/11/2026 (`ee1c4aa`), sem teste real |
| 3 | Clique em anúncio / link com `ref` | Adiada por decisão do Rica |
| 4 | Resposta a Story | Não iniciada; precisa de payload real |

Testes reais pendentes: Live e anúncio de verdade; marcar o perfil em um Story público.

## Onda 1 — comentário em Live e em anúncio (implementada)

- `parseZernioComment` acrescenta `isLive` e `adId` ao evento somente quando o Zernio os envia; comentário comum mantém o formato anterior.
- Dois tipos de gatilho: `live_comment` e `ad_comment`. Não escolhem post (o ID da transmissão ou do anúncio não existe antes do evento). Palavra-chave opcional, com a mesma regra de "contém"; palavra-chave vence "qualquer comentário"; palavra vazia não vale como universal.
- Ordem: primeiro o gatilho do post/reel (comportamento anterior); só se nenhum corresponder, os de Live e anúncio. Assim, um post com gatilho que depois é impulsionado continua usando o mesmo gatilho.
- A primeira DM segue a regra do comentário no Zernio: texto sem botões, uma resposta privada inicial. A API recusa fluxo que comece com botões. O Instagram só aceita resposta privada a comentário de Live enquanto a transmissão está no ar.
- Painel: dois botões novos em Triggers, textos de ajuda, rótulos e edição de palavra-chave e resposta pública.
- Construtor IA: `suggestedTrigger.type` aceita os dois tipos; o modo explícito de entrada continua com os quatro anteriores (Live e anúncio só em "identificar pela descrição").
- Diagnóstico de gatilho reconhece os tipos novos (entrada sempre configurada; confere abertura sem botões).

### Critérios de aceite

- Comentário comum não consulta gatilhos de Live nem de anúncio (teste no resolver).
- Gatilho do post prevalece sobre Live e anúncio.
- Comentário com `isLive` dispara `live_comment`; com `ad.id` dispara `ad_comment`; o contexto leva `pendingPrivateReply`.
- Rotas recusam post fixo nesses tipos, fluxo que começa com botões e tipos desconhecidos.
- Não testado com tráfego real: exige uma Live e um anúncio da conta de teste.

## Onda 2 — menção em Story (implementada)

- O Zernio entrega a menção como `message.received` com `attachments[].originalType="story_mention"` e sem texto. Antes, o parser descartava essa mensagem em silêncio.
- `parseZernioPayload` gera o evento `story_mention` somente quando não há texto nem clique de botão. Mensagem com texto continua sendo DM comum e botão continua sendo postback, como antes.
- Tipo de gatilho `story_mention`: sem palavra-chave e sem post fixo (a API recusa os dois). Resposta por DM, então a abertura pode ter botões (diferente de comentário). A menção renova a janela privada de 24h.
- A menção nunca usa a resposta padrão de DM, não altera `last_message` e não interrompe nem alimenta uma conversa em andamento (o evento é registrado no histórico e nada mais acontece). Gatilho específico da conta vence o geral.
- O webhook já assina `message.received`: nenhuma mudança no registro do Zernio nem migração.
- Não testado com tráfego real: exige marcar o perfil de teste em um Story público. Ponto a confirmar nesse teste: se o `sender.id` do evento é de fato quem fez a menção.

## Onda 3 — clique em anúncio e link com `ref` (adiada, 03/11/2026)

**Decisão do Rica:** não implementar por enquanto. Motivos: as ondas 1 e 2 ainda não foram vistas com tráfego real; o formato do `ref` no Instagram não está documentado pelo Zernio (`ad_id` só no Messenger); e a onda mexe no registro do webhook das contas já conectadas, a única parte que hoje funciona em produção.

**Para que serve:** o anúncio (ou link `ig.me`) que abre o Direct. A pessoa clica e já cai na conversa, e o DMFlow ainda não distingue essa conversa de uma DM comum. Com a onda, cada código `ref` do link ou anúncio seria ligado a um fluxo próprio, para ter uma abertura por campanha.

**Plano, quando for retomada:**
1. Capturar o payload bruto de `metadata.referral` / `referral.received` em uma conta de teste (sem iniciar fluxo) e registrar o formato real aqui.
2. Reconhecer o `ref` em `message.received` e tratar `referral.received`. Mapear `ref` para fluxo guardando o código no campo `keyword` do gatilho (sem migração).
3. Se nenhum gatilho de `ref` corresponder, o evento segue o caminho de DM de hoje (nunca perder a DM). Teste obrigatório.
4. Assinar `referral.received` em `ensureZernioWebhook` e reaplicar nas contas, uma por vez, mantendo as assinaturas atuais. Escrita em produção: confirmar antes. O `zernio-status.ts` não deve exigir o evento novo (senão contas antigas aparecem desconectadas).
5. Dedupe: `referral.received` só dispara sem mensagem junto; o dedupe por `zernio:<id>` e a regra de uma execução ativa por contato impedem fluxo duplicado. Confirmar com evento real.

**Condição para retomar:** o Rica usar anúncio ou link que abre o Direct, e existir uma forma de testar com uma conta real.

## Onda 4 — resposta a Story (não iniciada)

O que seria: alguém responde (texto ou reação) a um Story publicado pela conta. Hoje o Zernio pode entregar isso como DM comum (`message.received` com texto, talvez com contexto em `metadata`), sem campo documentado que diga que veio de um Story. Por isso, a pessoa que responde a um Story pode estar disparando hoje, sem saber, a resposta padrão ou uma palavra-chave de DM.

Pré-requisito: capturar um payload real de resposta a Story e registrar aqui como identificá-la. Sem isso, qualquer detecção seria suposição, e uma detecção errada poderia desviar DMs comuns. Se o formato permitir, o gatilho teria o mesmo desenho da menção (sem palavra-chave, resposta por DM, sem interromper conversa ativa) e continuaria caindo no caminho de DM quando não houver gatilho.

## Fora de escopo

Novo seguidor (sem evento), iniciadores de conversa e Share to DM.
