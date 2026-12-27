# Entradas Instagram e construtor de fluxos IA

Pesquisa e implementação em 03/11/2026. A referência é usada para entender os padrões de conversa; nomes de concorrentes não entram nos textos gerados para os contatos.

## O que dispara uma conversa

| Situação | Comportamento da referência | DMFlow nesta entrega |
|---|---|---|
| Comentário com palavra/frase | Filtra comentários e abre resposta privada | Disponível, em post/reel escolhido; comparação CONTÉM sem distinguir maiúsculas |
| Qualquer comentário | Dispensa palavra-chave | Disponível; keyword vazia/null, no post/reel escolhido |
| Palavra/frase na DM | Responde à mensagem que chegou | Disponível; não pede repetir a palavra |
| DM livre / resposta padrão | Atende mensagens sem outra correspondência | Implementado dm_default; prioridade para keyword e para execução em andamento |
| Resposta/reação a Story | Texto ou reação, com contexto próprio | Sem gatilho dedicado; mensagem pode ser tratada como DM comum se o provedor a entregar assim, sem garantia de separação por Story |
| Menção em Story | Acionado ao mencionar o perfil em Story público | Disponível (`story_mention`), sem palavra-chave, resposta por DM; ver [docs/31](31-gatilhos-live-anuncio-story-spec.md) |
| Comentário em Live | Automação específica durante a transmissão | Disponível (`live_comment`), sem escolher post; ver [docs/31](31-gatilhos-live-anuncio-story-spec.md). Resposta privada só enquanto a Live está no ar |
| Anúncio para Direct | Entrada associada a anúncio e interação da pessoa | Sem gatilho dedicado. Comentário em post/anúncio impulsionado: disponível (`ad_comment`) |
| URL de referência | Abre Direct com referência; há condições para novos contatos/mobile | Sem gatilho dedicado |
| Iniciadores/FAQ do perfil | Pergunta escolhida no início da conversa | Sem publicação desses iniciadores pelo DMFlow |
| Novo seguidor | Follow to DM, sujeito à elegibilidade/conexão | Sem gatilho dedicado; não prometer DM universal a todo seguidor |
| Compartilhar post/reel em Story | Share to DM, dependente de conexão/recursos | Sem gatilho dedicado |

Fontes oficiais por situação: [comentários](https://help.manychat.com/en/articles/17741897-instagram-post-and-reel-comments-trigger), [keywords](https://help.manychat.com/en/articles/17742064-how-to-use-keywords-trigger-in-manychat), [resposta padrão](https://help.manychat.com/en/articles/17742069-default-reply-in-manychat), [Story reply](https://help.manychat.com/en/articles/17741939-instagram-story-reply-trigger), [Story mention](https://help.manychat.com/en/articles/17741949-instagram-story-mention-reply-trigger), [Live](https://help.manychat.com/en/articles/17741969-instagram-live-comments-trigger), [anúncios](https://help.manychat.com/hc/en-us/articles/14281321942428-Instagram-Ads-Trigger), [referência](https://help.manychat.com/en/articles/17741984-instagram-ref-url-trigger), [iniciadores](https://help.manychat.com/en/articles/17741994-conversation-starters-for-instagram), [Follow to DM](https://help.manychat.com/en/articles/17741911-follow-to-dm-on-instagram-say-hi-to-new-followers-beta), [Share to DM](https://help.manychat.com/en/articles/17741919-share-to-dm-trigger).

O catálogo da referência também tem escopo para todos/próximo post, regras de exclusão e variações de resposta. Isso não significa que tais opções existam no DMFlow. Recursos disponíveis no painel e no executor definem o que a IA pode oferecer.

## Comentário, primeira DM e interação

A referência permite botões/quick replies na primeira resposta privada: portanto “Instagram nunca permite botão no primeiro contato” não é uma regra universal. Contudo, o [endpoint Zernio de resposta privada](https://docs.zernio.com/comments/send-private-reply-to-comment) documenta que botões/anexos podem ser recusados para não seguidores em algumas contas, consumindo a única resposta privada ao comentário. Por isso, o DMFlow mantém a abertura padrão textual: convida a responder na DM e só depois continua o fluxo com botões/captura/mídia.

Resposta pública ao comentário é separada da DM inicial. O comentário permite uma resposta privada inicial, não uma sequência livre de mensagens. A janela de continuação depende da interação privada; um botão de abrir site não equivale a resposta. O motor preserva a espera e a janela privada de 24h. Não há retentativa automática que envie outra abertura após resultado incerto.

## Palavras-chave e E/OU

O DMFlow armazena uma palavra/frase literal por gatilho. `quero` corresponde a “eu quero saber mais”; não é uma comparação de palavra inteira. Uma vírgula ou os textos E/OU não criam regras automaticamente. Para `QUERO OU PREÇO`, crie dois gatilhos, um por palavra, ligados ao mesmo fluxo. O motor escolhe uma correspondência; não dispara dois fluxos simultâneos para o mesmo contato.

Conjunções/exclusões/regex em gatilhos exigem implementação própria. O `router` já suporta `and/or` entre condições de texto, número, campo e tag, avaliadas em ordem; a primeira rota válida vence. Isso é diferente da palavra-chave que iniciou a automação. Em DM livre, `last_message` guarda a última DM e pode alimentar um roteador textual; não equivale a classificador semântico com LLM em cada mensagem. Para usar outras respostas, capture um campo antes de avaliá-lo.

## Melhoria do construtor e frontend

O formulário oferece identificação automática e quatro entradas explícitas, com exemplos e dicas. `entryMode` segue para o backend e os três provedores, integra o hash de idempotência e é conferido na resposta gerada. Comentários exigem abertura textual mesmo se o modelo omitir a sugestão de gatilho; entradas livres rejeitam keyword inventada. A sugestão é apenas metadado de construção: conectar gatilhos continua sendo outra etapa.

A base de conhecimento distingue entradas disponíveis das ainda não implementadas. Pedidos exclusivos de Story/Live/anúncio/etc. recebem uma limitação objetiva e alternativa suportada, sem inventar tipos de bloco/gatilho. Fluxos continuam editáveis; salvar com recursos pendentes mantém draft, enquanto salvar uma estrutura tecnicamente completa a deixa ready para conexão posterior. Isso evita exigir uma aprovação separada que já não aparecia no editor.

A DM livre recebe mensagens não cobertas por keyword e não inicia outra execução sobre conversa ativa, agendada ou pausada. A pausa de automação do contato continua respeitada. Se existirem múltiplos padrões, o motor prefere vínculo específico da conta e mantém desempate estável; recomenda-se um por conta.

## Copy e estrutura

As instruções pedem português natural, contexto de entrada, benefício real, uma pergunta/objetivo por mensagem e CTA específico. Rótulos de botão devem ser curtos; texto de comentário pede resposta textual. A IA não deve inventar preços, descontos, resultados, depoimentos, urgência ou escassez. Mensagens coletam dados necessários com propósito claro e preservam alternativa neutra para dúvidas sem correspondência.

Estrutura recomendada: entrada → abertura adequada → menu/captura → condição/router → resposta/entrega → encerramento ou próxima resposta. `delay` representa tempo, não espera de input ou autorização para enviar fora da janela. Tags segmentam; webhooks integram; um router determina caminhos. Randomizer, subfluxos e agente de IA contínuo não são criados como blocos inexistentes.

Material audiovisual oficial consultado como referência de estrutura: [Flow Builder Breakdown](https://manychat.com/resources/video-course/how-to-use-instagram-automation-by-manychat/instagram-feature-flow-builder-breakdown), [Flow Builder Basics](https://manychat.com/resources/video-course/how-to-use-instagram-automation-by-manychat/instagram-feature-flow-builder-basics), [tutorial de automação inicial](https://www.youtube.com/watch?v=aGqK67lXw6M) e [automações com Flow Builder](https://www.youtube.com/watch?v=D7Tz7uCwWfs). A análise se baseia nas descrições/documentação acessíveis; não é uma transcrição ou alegação de ter assistido integralmente aos vídeos.

## Gmail no instalador

O [guia de Gmail](22-conexoes-e-primeiro-uso.md#gmail) inclui conta, verificação em duas etapas, link direto para Senhas de app, SMTP smtp.gmail.com, 587/STARTTLS e 465/TLS. O assistente mostra os links, pede senha protegida, remove espaços e salva a porta. Instalações antigas sem porta explícita preservam 465; novas instalações oferecem 587. São testados transporte/configuração com mocks; não foi enviado e-mail em nome do usuário sem autorização.
