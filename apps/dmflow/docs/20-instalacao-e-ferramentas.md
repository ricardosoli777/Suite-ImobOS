# Instalação e inventário de ferramentas

O caminho atual é o [instalador guiado](29-instalador-guiado.md), disponível para Windows, macOS e Linux/VPS. Ele registra inventário, gera credenciais, pede dados do administrador/e-mail, configura .env e sobe Compose com verificação. O guia detalha modos de consulta, instalação e retomada, DNS/HTTPS e limitações.

Os verificadores anteriores scripts/doctor.ps1 e scripts/doctor.sh continuam disponíveis para consulta de pré-requisitos e instalação isolada do Docker. Suas confirmações e códigos de saída são diferentes do novo modo de inventário.

## Ferramentas e responsabilidades

As versões abaixo identificam a base declarada do projeto, não garantem que sejam as versões mais recentes disponíveis. `package-lock.json` registra as resoluções npm; os Dockerfiles e arquivos Compose/Swarm registram imagens. No Compose atual, MinIO é compilado de fonte oficial fixada por commit/checksum em `infra/minio/Dockerfile`; o Swarm histórico usa configuração própria.

| Camada | Ferramentas utilizadas | Para quê / onde |
|---|---|---|
| Host | Docker Engine/Desktop, Compose; Bash ou PowerShell | Compilar, executar, verificar e persistir os serviços. Scripts `setup.*` e `scripts/doctor.*`. |
| Runtime | Node.js 22 nas imagens; npm workspaces; TypeScript | Monorepo, compilação e execução de API/worker/painel. Host de desenvolvimento aceita Node >=20. |
| Painel | Next.js 15.5.28, React/React DOM 18, React Flow 11 | Rotas, interface e editor visual existente. |
| Estado e formulários | Zustand, TanStack Query, React Hook Form, Zod | Editor, cache da API, formulários e validação. |
| Aparência | Tailwind CSS, PostCSS, Autoprefixer, Radix Slot/Tabs, Lucide, clsx, class-variance-authority, tailwind-merge | Componentes, ícones, classes e temas claro/escuro/sistema. |
| API | Fastify 5, plugins JWT/CORS/multipart, Zod | Autenticação, workspace, uploads, endpoints e webhooks. |
| Dados | PostgreSQL 16, Prisma 5.22, OpenSSL | Persistência e migrações. OpenSSL é incluído nas imagens que usam Prisma. |
| Filas | Redis 7, BullMQ 5, ioredis | Eventos, envios manuais, esperas e retomadas do motor. |
| Mídias | MinIO/S3, AWS SDK S3, Sharp, FFmpeg e ffprobe | Armazenamento privado, processamento e inspeção de uploads. FFmpeg/ffprobe estão na imagem backend. |
| Contratos | `@dmflow/flow-core`, `@dmflow/db`, `@dmflow/media` | Definições, regras/roteador, operadores, limites, catálogo IA, acesso ao banco e mídias compartilhados. |
| Instagram | Zernio | Contas, callbacks, mensagens e verificação de seguidor conforme suporte do provedor. Configurado no painel. |
| Login por e-mail | Nodemailer/Gmail ou Resend HTTP | Links de cadastro, login e convites. Sem provedor, envio falha e o login fica pendente; links não aparecem nos logs. |
| Criação com IA | OpenAI, Anthropic, Google Gemini por HTTPS | Geração estruturada e correção limitada de rascunhos. Chave por usuário/workspace/provedor no IndexedDB; não faz parte do `.env`. |
| Publicação | Docker Swarm, Traefik, Let's Encrypt, GitHub Actions, GHCR, Docker Buildx | Imagens de release e roteamento HTTPS na VPS. Não são necessários para Compose local. |
| Qualidade | Vitest, jsdom, fake-indexeddb, ESLint, tsc, tsx | Testes de motor/API/interface/armazenamento, lint, tipos e desenvolvimento. |
| Manutenção opcional | Git, OpenSSL no host; Python/Paramiko quando usados por operador | Atualização do código, geração de chaves e operações SSH específicas. Python executa o novo assistente; Paramiko não é necessário. Ambos ficam fora do runtime do DMFlow. |

Arquivos de referência: [raiz](../package.json), [frontend](../frontend/package.json), [backend](../backend/package.json), [worker](../worker/package.json), [mídias](../packages/media/package.json), [banco](../packages/db/package.json), [Compose](../docker-compose.yml), [Swarm](../infra/docker-stack.yml), [CI](../.github/workflows/ci.yml), [Release](../.github/workflows/release.yml).

## Processo completo

Siga [o assistente e a lista de resultados esperados](29-instalador-guiado.md). Para operação, veja [backup e diagnóstico](23-operacao-backup-e-diagnostico.md).

## Portas e dados

| Serviço | Compose local | Persistência |
|---|---|---|
| Painel | host 3000 | Código e bundle; chaves IA/tema ficam no navegador. |
| API | host 4000; `/health` | Dados no PostgreSQL e arquivos no MinIO. |
| Console MinIO | host 9001 | Volume MinIO; não publicar console indiscriminadamente. |
| PostgreSQL | 5432 interno | Volume PostgreSQL. |
| Redis | 6379 interno | Volume Redis e filas. |
| S3 MinIO | 9000 interno | Uploads privados. |
| VPS/Traefik | 80/443 públicos, SSH do operador | Certificados e configuração do proxy; serviços de dados internos. |

Uploads de imagem: **8 MB**; áudio e vídeo: **25 MB**, em bytes decimais. O editor usa upload, sem exigir URL de mídia. A integração pode transportar a mídia ao provedor na execução.

## Desenvolvimento e verificação

Para desenvolvimento fora das imagens, instale Node >=20, npm e FFmpeg/ffprobe no PATH do backend; configure PostgreSQL, Redis e MinIO e exporte as variáveis do `.env` no processo. Os servidores `tsx`/Next não substituem o provisionamento desses serviços. `setup` é o caminho completo para instalação; os comandos abaixo pressupõem esse ambiente configurado.

```bash
npm install
npm run db:generate
npm run build
npm run lint
npm test
# servidores separados, com ambiente configurado:
npm run dev:backend
npm run dev:worker
npm run dev:frontend
```

O CI compila, verifica tipos/lint e executa testes. Release publica imagens, mas não atualiza a VPS automaticamente. Para Swarm, configure `DMFLOW_PUBLIC_API_URL` no GitHub antes de compilar a imagem frontend e siga o guia de VPS para tag, migrações e verificação. `infra/deploy.sh` carrega `.env` como shell; use apenas arquivo confiável criado pelo operador.

## Diagnóstico por sintoma

- **Verificador falha sem Docker:** use o modo de instalação assistida ou instale pelo guia oficial. Não basta ter Node no host.
- **Docker existe, mas inacessível:** inicie Desktop/daemon e revise acesso com o administrador. O script não adiciona usuários ao grupo Docker.
- **Porta ocupada:** verifique se é uma instância do próprio DMFlow antes de mudar mapeamento. O inventário não encerra processos.
- **Frontend chama outra API:** reconstrua com `NEXT_PUBLIC_API_URL` correto. Mudar `.env` sem build não muda o bundle.
- **Banco rejeita senha:** o volume mantém a senha com que o banco foi criado. Não apague volume para corrigir configuração.
- **Tela IA informa pendência:** acrescente o dado pedido, por exemplo URL da landing page. Nenhum rascunho é salvo quando não é possível gerar estrutura válida.
- **Erro de tela:** use Tentar novamente/Voltar aos fluxos. O acompanhamento usa o mesmo ID da geração. A interface declara que não deve ser traduzida automaticamente para evitar conflito de manipulação do DOM.

## Histórico — verificador de 02/11/2026

1. **Inspeção:** comparar scripts, manifests, Dockerfiles, CI, persistência e docs existentes.
2. **Contrato:** inventário somente leitura por padrão; instalação apenas após plano e `INSTALAR`; preservar software, `.env`, volumes e serviços existentes.
3. **Implementação:** rotinas Bash/PowerShell e opções no setup; guia central e README navegável.
4. **Loop de validação:** testar sintaxe, inventário real somente leitura e cenários simulados de ausência/cancelamento; corrigir e repetir os casos afetados. Instalações reais em máquinas novas exigem UAT por sistema operacional e ficam explicitamente separadas de testes simulados.

### Evidências históricas do verificador anterior

- 69 testes de integração/interface aprovados, incluindo três testes do verificador com PATH isolado: Docker ausente, Docker existente consultado sem comandos de alteração e instalação recusada sem chamar o gerenciador de pacotes.
- Sintaxe de `setup.sh` e `scripts/doctor.sh` validada com Bash.
- Windows/PowerShell real: inventário detectou ferramentas presentes, Docker ausente e WinGet inacessível nesta sessão; retornou falha de requisito sem criar `.env`. Instalação cancelada também foi exercitada sem instalar nada.
- VPS Linux real: cópia temporária do verificador executada apenas em modo de consulta; detectou Docker/Compose, daemon Linux e Swarm ativo. Não houve instalação de pacotes ou alteração de serviços por esse teste.
- **Pendente de UAT:** instalação real em máquinas novas Windows, Ubuntu/Debian e macOS. O caminho de instalação foi implementado com base nas fontes oficiais, mas não foi executado nesta entrega para evitar modificar os ambientes existentes.
