<p align="center">
  <img src="docs/assets/readme-banner.png" alt="DMFlow — automação de mensagens no Instagram com editor visual, comentários, inbox e workspaces. Instalação local com Docker Compose; eventos do Zernio exigem API com URL pública HTTPS." width="100%" />
</p>

# DMFlow

Automatize conversas no Instagram com editor visual, gatilhos de comentário e DM, captura de dados, tags, condições, roteador e criação de rascunhos com IA. Gerencie contatos, Inbox e contas em workspaces.

**Escolha como instalar:**

| Seu objetivo | Caminho |
|---|---|
| Instalar no computador ou VPS pelo assistente | [Instalador guiado](docs/29-instalador-guiado.md) |
| Instalar em VPS com domínio e HTTPS automático | [VPS pelo assistente](docs/29-instalador-guiado.md#domínio-e-https-na-vps) |
| Operar um deploy avançado com Swarm/Traefik | [Guia avançado de VPS](docs/08-reprodutibilidade-docker-github.md#2-vps-própria-com-docker-swarm-e-traefik) |
| Conferir as ferramentas antes de instalar | [Inventário e verificador](docs/20-instalacao-e-ferramentas.md) |
| Conectar Instagram, e-mail e IA | [Conexões e primeiro uso](docs/22-conexoes-e-primeiro-uso.md) |
| Atualizar, fazer backup ou recuperar uma instalação | [Operação e recuperação](docs/23-operacao-backup-e-diagnostico.md) |

## Instalar com o assistente

O instalador verifica ferramentas, instala as dependências que faltam com sua autorização, gera as senhas e chaves internas, pede nome/celular/e-mail do administrador e configura o provedor de e-mail. Salva tudo no `.env` e em um documento privado de credenciais, compila e inicia o aplicativo. Git e Node não precisam estar instalados no computador.

### Windows - PowerShell

~~~powershell
Invoke-WebRequest -UseBasicParsing https://raw.githubusercontent.com/ricardosoli777/DmFlow/main/installer/install.ps1 -OutFile "$env:TEMP\dmflow-install.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\dmflow-install.ps1" -Mode local
~~~

### macOS ou Linux - Terminal

~~~bash
curl --fail --location --proto '=https' https://raw.githubusercontent.com/ricardosoli777/DmFlow/main/installer/install.sh -o dmflow-install.sh
bash dmflow-install.sh --mode local
~~~

### VPS Linux - conectado por SSH

~~~bash
curl --fail --location --proto '=https' https://raw.githubusercontent.com/ricardosoli777/DmFlow/main/installer/install.sh -o dmflow-install.sh
bash dmflow-install.sh --mode vps
~~~

**Antes de executar:** tenha internet, acesso administrativo para instalar dependências e seu e-mail. O assistente oferece preparar Python e Docker; Windows pode exigir WSL 2 e reinicialização, e Docker Desktop exige concluir termos/permissões. Para receber links de login, informe Gmail com senha de aplicativo ou Resend com remetente verificado; pode deixar pendente e completar depois.

**Na VPS:** tenha dois subdomínios (painel/API) apontados ao IPv4 do servidor e portas TCP 80/443 livres/permitidas. Cloudflare é opcional; comece com Somente DNS. O instalador configura HTTPS automático com Caddy. Se já existe outro proxy, ele é preservado e o assistente gera os encaminhamentos pendentes.

A pasta padrão é `~/DmFlow`. O documento fica em `.dmflow-install/credenciais.txt`, ao lado de inventário, instruções e pendências. Esses arquivos privados e o `.env` não vão para o GitHub. Repetir o comando retoma uma instalação existente sem trocar senhas. Banco, Redis, MinIO, Node e FFmpeg rodam nos containers.

[Passo a passo completo, requisitos e limites do instalador](docs/29-instalador-guiado.md).

Se já baixou o ZIP ou clonou o repositório, execute na pasta:

~~~powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
~~~

~~~bash
bash setup.sh
~~~

Para conferir sem instalar: `-CheckOnly` no PowerShell ou `--check` no Bash. Para revisar respostas: `-Reconfigure` / `--reconfigure`. Para adotar um `.env` manual existente, faça backup e use `-ImportEnv` / `--import-env`.

## Antes de colocar em uso

1. [Configure e-mail e Instagram](docs/22-conexoes-e-primeiro-uso.md).
2. Crie um fluxo manualmente, por template ou [com IA](docs/17-construtor-ia-e-temas.md).
3. Complete pendências e valide o rascunho para uso. Criar com IA não ativa gatilhos nem envia mensagens.
4. Configure o gatilho separadamente e faça um teste controlado.
5. Confira [execuções e diagnóstico](docs/10-verificacao-automacoes.md). Conexão válida não comprova entrega de mensagem.
6. Prepare [backup e recuperação](docs/23-operacao-backup-e-diagnostico.md#backup-e-restauração).

## Envio dos links por e-mail

Configure [Resend ou Gmail](docs/22-conexoes-e-primeiro-uso.md#e-mail-de-cadastro-login-e-convites). Sem provedor configurado, o envio falha explicitamente e o cadastro fica preservado para nova tentativa.

## Ferramentas principais

| Área | Ferramentas |
|---|---|
| Painel/editor | Next.js, React, React Flow, Zustand, TanStack Query, React Hook Form |
| Interface | Tailwind, Radix, Lucide, PostCSS |
| API/motor | Node.js, TypeScript, Fastify, Zod, JWT |
| Dados e filas | PostgreSQL, Prisma, Redis, BullMQ, ioredis |
| Mídias | MinIO/S3, AWS SDK S3, Sharp, FFmpeg/ffprobe |
| Integrações | Zernio, Resend ou Gmail; OpenAI, Anthropic ou Gemini opcionais |
| Publicação | Docker Compose, Swarm, Traefik, Let's Encrypt, GitHub Actions/GHCR |
| Qualidade | Vitest, jsdom, fake-indexeddb, ESLint e TypeScript |

Consulte [versões, responsabilidades e limites](docs/20-instalacao-e-ferramentas.md#ferramentas-e-responsabilidades). Chaves de IA ficam no navegador por usuário/workspace/provedor; o backend as recebe para consultar o provedor sem persistir a chave.

## Estrutura do projeto

| Pasta | Responsabilidade |
|---|---|
| `frontend/` | Painel e editor |
| `backend/` | API, login, uploads e recebimento de eventos |
| `worker/` | Filas e execução de fluxos |
| `packages/flow-core/` | Contratos, condições, roteador e catálogo IA |
| `packages/db/` | Banco e migrações |
| `packages/media/` | Processamento e armazenamento |
| `scripts/` | Verificadores e rotinas de QA |
| `infra/` | Deploy Swarm e proxy HTTPS |

## Documentação

- [Visão geral](docs/01-visao-geral.md) · [Arquitetura](docs/02-arquitetura.md) · [Motor de fluxos](docs/03-motor-de-fluxos.md)
- [Instalação local](docs/21-instalacao-local.md) · [VPS](docs/08-reprodutibilidade-docker-github.md) · [Ferramentas](docs/20-instalacao-e-ferramentas.md)
- [Conexões e primeiro uso](docs/22-conexoes-e-primeiro-uso.md) · [Zernio](docs/11-conexoes-zernio.md) · [IA, roteador e temas](docs/17-construtor-ia-e-temas.md)
- [Operação, backup e diagnóstico](docs/23-operacao-backup-e-diagnostico.md) · [Verificação de automações](docs/10-verificacao-automacoes.md)
- [Dashboard](docs/05-dashboard.md) · [Design system](docs/09-design-system.md) · [Requisitos](PROJECT-SPEC.md)
- Planejamento: [roadmap histórico](docs/06-roadmap.md), [waves](docs/07-plano-waves-spec-driven.md), [melhorias internas](docs/12-evolucao-motor-crm-spec.md), [roteador/IA](docs/14-roteador-ia-spec.md), [plano](docs/15-roteador-ia-plano-waves.md).
- Planejamento atual: [gatilhos de Live, anúncio e Story](docs/31-gatilhos-live-anuncio-story-spec.md) (ondas 1 e 2 publicadas; 3 adiada; 4 não iniciada).
- Evidência de entrega anterior: [motor](docs/13-melhorias-internas-verificacao.md). Relatórios antigos de deploy, hotfix e verificação do roteador foram removidos; ficam no histórico do Git.

Guias de operação descrevem os arquivos atuais; relatórios históricos não comprovam o estado da instalação de outra pessoa. A revisão documental não substitui o teste de instalação em uma máquina nova.
