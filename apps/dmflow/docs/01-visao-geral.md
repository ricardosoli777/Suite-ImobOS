# 01 — Visão geral do DMFlow

[Instalar localmente](21-instalacao-local.md) · [Instalar em VPS](08-reprodutibilidade-docker-github.md)

O DMFlow transforma interações no Instagram em conversas estruturadas: recebe eventos pelo Zernio, escolhe um gatilho e executa um fluxo visual.

## Jornada principal

1. A pessoa comenta em uma publicação ou envia uma DM compatível com um gatilho.
2. O evento chega à API pública e é colocado na fila.
3. O worker resolve conta, contato, gatilho e execução.
4. Mensagens, capturas, condições, tags e roteadores conduzem o fluxo, respeitando as regras de envio.
5. O operador consulta contatos, Inbox, execuções e diagnóstico.

Uma resposta privada inicial não equivale a autorização automática para todas as mensagens seguintes.

## Recursos da versão documentada

- Editor visual e templates.
- Mensagens, botões, mídia, captura, tags, espera, condição, roteador, webhook e encerramento.
- Roteador com primeira correspondência por ordem e saída padrão.
- Criação de rascunhos com IA, validação e configuração separada de gatilhos.
- Workspaces, membros e contas Instagram vinculadas pelo Zernio.
- Contatos, Inbox, links rastreados e métricas/diagnóstico.
- Upload privado de mídias e temas claro/escuro/sistema.

Disponibilidade de ações de Instagram depende do provedor e da conta conectada. Não apresente broadcast, WhatsApp ou integração nativa KLEAD como recursos concluídos apenas porque existem em um planejamento ou conversa.

## Instalações

| Ambiente | Como funciona |
|---|---|
| Computador | Docker Compose compila e executa os serviços localmente |
| VPS Linux de um nó | Imagens de release, Docker Swarm e Traefik com HTTPS |

A instalação local precisa de HTTPS público/túnel para receber eventos reais. Na VPS, painel e API usam domínios próprios.

## Documentação de referência

- [Inventário de ferramentas](20-instalacao-e-ferramentas.md)
- [Arquitetura](02-arquitetura.md)
- [Conexões e primeiro uso](22-conexoes-e-primeiro-uso.md)
- [Operação e recuperação](23-operacao-backup-e-diagnostico.md)
- [Verificação de automações](10-verificacao-automacoes.md)

Roadmaps e relatórios de entregas são referências históricas; o código e os guias operacionais atuais determinam o procedimento de instalação.
