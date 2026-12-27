# 02 — Arquitetura técnica

[README](../README.md) · [Inventário](20-instalacao-e-ferramentas.md)

## Recebimento e execução

O caminho atual é Instagram → Zernio → API HTTPS → Redis/BullMQ → worker. O worker consulta estado no PostgreSQL e utiliza o transporte configurado para executar ações. Mídias ficam no MinIO compatível com S3.

## Componentes

| Componente | Tecnologia | Responsabilidade |
|---|---|---|
| frontend | Next.js/React/React Flow | Painel, editor, Inbox e configurações |
| backend | Fastify/TypeScript | Login, autorização por workspace, CRUD, uploads e webhooks |
| worker | Node.js/BullMQ | Consumo de eventos, envios e retomadas |
| migrate | Prisma e seed | Atualizar schema e criar dados iniciais |
| postgres | PostgreSQL 16 | Contatos, fluxos, execuções, usuários e configurações |
| redis | Redis 7 | Filas e estado operacional de agendamentos |
| minio | S3 compatível | Objetos privados de mídia |
| proxy na VPS | Traefik/Let's Encrypt | Roteamento de painel/API e TLS |

O backend valida o corpo bruto dos callbacks Zernio com a integração correspondente. Novas conexões usam Zernio; endpoints diretos da Meta permanecem desativados. Campos legados no banco não representam um caminho de configuração atual.

## Pacotes compartilhados

- flow-core: definição de blocos, condições, roteador e catálogo IA.
- db: Prisma, migrações e utilitários de persistência/criptografia.
- media: validação, processamento, armazenamento e recuperação de mídias.

Consulte o schema Prisma e as migrações para a estrutura efetiva do banco; listas antigas de tabelas não substituem esse contrato.

## URLs e configuração

- PUBLIC_APP_URL: endereço usado em links de login.
- PUBLIC_API_URL: callbacks e links públicos gerados pelo backend.
- NEXT_PUBLIC_API_URL: endereço da API incorporado no JavaScript do frontend durante o build.

Mudar NEXT_PUBLIC_API_URL sem recompilar não altera o bundle. Uma imagem frontend publicada para outro domínio de API precisa ser recompilada.

## Persistência e segredos

Compose e Swarm criam serviços próprios de banco, fila e armazenamento. A stack Swarm usa nomes dmflow-postgres, dmflow-redis e dmflow-minio para reduzir colisões de DNS com outros aplicativos.

Volumes locais exigem planejamento específico se o Swarm tiver vários nós. Os guias operacionais deste repositório cobrem um único nó.

Credenciais de conexão cifradas dependem de META_CREDENTIALS_ENCRYPTION_KEY. O backup precisa preservar banco, objetos e essa chave, além das demais configurações privadas. Um volume Redis, sozinho, não define garantia de durabilidade de todas as filas.

As chaves de criação com IA ficam no IndexedDB do navegador e são enviadas ao backend para a solicitação; não são persistidas pelo backend. Veja [construtor IA](17-construtor-ia-e-temas.md).

## Publicação

- Local: Compose usa build e dependências/healthchecks.
- VPS: Swarm usa imagens GHCR; build não é feito pelo stack deploy.
- GitHub Actions publica imagens; não faz deploy automático na VPS.
- O deploy existente não fornece uma barreira automática entre migração e liberação da aplicação. Use o procedimento controlado do [guia VPS](08-reprodutibilidade-docker-github.md).

O endpoint /health confirma que a API atende HTTP. Para consumidores, provedores e execução, use diagnóstico e teste controlado.
