# 08 — Instalação reproduzível: local e VPS

[README](../README.md) · [Ferramentas](20-instalacao-e-ferramentas.md) · [Operação e backup](23-operacao-backup-e-diagnostico.md)

## 1. Instalação local com Docker Compose

O caminho completo para Windows, Linux e macOS está em [Instalação local](21-instalacao-local.md). Esse guia cobre download, verificador, instalação assistida, .env, chaves, compilação, primeiro acesso e túnel de teste.

| Ambiente | Endereço padrão | Método |
|---|---|---|
| Local | http://localhost:3000 e API :4000 | Compilar com Compose |
| VPS Linux de um nó | Domínios HTTPS próprios | Imagens GHCR, Swarm e Traefik |

Não execute o setup local na VPS para depois publicar suas portas diretamente. O roteiro abaixo usa a stack de produção em infra/.

## 2. VPS própria com Docker Swarm e Traefik

### 2.1 Escopo e pré-requisitos

Este roteiro cobre **um único nó Linux**, com acesso SSH administrativo, domínio e internet. Volumes são locais ao nó; vários nós exigem outro planejamento de armazenamento.

Os exemplos usam app.seudominio.com e api.seudominio.com. Substitua todos os exemplos pelos seus valores. Não use domínios, chaves ou imagens frontend de outra instalação.

**VPS existente:** confira Docker, Swarm, proxy, portas e redes antes de instalar. Não remova pacotes nem inicie outro Traefik nas mesmas portas. Não altere o KLEAD ou outras stacks para instalar o DMFlow.

~~~bash
ssh SEU_USUARIO@IP_DA_VPS
~~~

Daqui em diante, execute os comandos na VPS, salvo as etapas identificadas como GitHub/DNS. Os comandos Docker pressupõem acesso ao daemon; use uma sessão administrativa aprovada.

### 2.2 Baixar código e verificar ferramentas

Em Ubuntu/Debian:

~~~bash
sudo apt update
sudo apt install -y git openssl ca-certificates curl nano
git clone https://github.com/ricardosoli777/DmFlow.git
cd DmFlow
bash setup.sh --check
~~~

Se vai publicar imagens em seu próprio fork, clone a URL **desse fork** em vez do repositório acima. O código local e a imagem publicada devem corresponder à mesma revisão.

Se faltar Docker em uma distribuição suportada:

~~~bash
bash setup.sh --install-prerequisites
~~~

O instalador mostra o plano e exige INSTALAR. Se detectar conflito, para sem substituir a instalação. Não execute o setup sem opções neste caminho: ele sobe o Compose local.

~~~bash
docker version
docker compose version
docker info
docker network ls
docker service ls
~~~

O último comando só funciona com Swarm ativo. Um erro informando Swarm inativo é esperado antes da inicialização. [Limites por distribuição](20-instalacao-e-ferramentas.md#instalação-assistida-e-limites).

### 2.3 DNS, firewall e Swarm

No DNS, crie dois registros A para o IPv4 da VPS:

| Nome | Destino |
|---|---|
| app.seudominio.com | IP da VPS |
| api.seudominio.com | IP da VPS |

Use AAAA somente com IPv6 realmente configurado. Para o primeiro diagnóstico, deixe registros em modo somente DNS caso use um proxy DNS/CDN. Na VPS:

~~~bash
getent ahostsv4 app.seudominio.com
getent ahostsv4 api.seudominio.com
~~~

Libere TCP 80 e 443 no firewall da VPS e do provedor; preserve a porta SSH realmente utilizada. Não habilite/reset um firewall sem revisar as regras atuais. Não exponha 5432, 6379, 9000, 9001 ou 4000 na internet.

~~~bash
docker info --format '{{.Swarm.LocalNodeState}}'
~~~

Se estiver inativo, inicialize com um endereço estável alcançável do servidor:

~~~bash
docker swarm init --advertise-addr IP_DA_INTERFACE
~~~

Não repita se já estiver ativo. Para VPS nova sem rede do proxy:

~~~bash
docker network create --driver overlay --attachable dmflow_proxy
~~~

Se já existe Traefik, identifique e reutilize sua rede overlay, provider Swarm, entrypoint HTTPS e resolver de certificados.

### 2.4 Publicar imagens no GitHub

No GitHub:

1. Faça fork ou publique o código em um repositório sob sua conta.
2. Habilite Actions.
3. Em Settings → Secrets and variables → Actions, crie DMFLOW_PUBLIC_API_URL com https://api.seudominio.com, sem barra final.
4. Faça push à main ou publique tag vX.Y.Z.
5. Aguarde o workflow Release completar os três builds.
6. Confira nos Packages o endereço e a tag exatos de cada imagem.

O workflow publica:

~~~text
ghcr.io/seu_usuario/dmflow-backend:sha-XXXXXXX
ghcr.io/seu_usuario/dmflow-worker:sha-XXXXXXX
ghcr.io/seu_usuario/dmflow-frontend:sha-XXXXXXX
~~~

Use o namespace real, em minúsculas. O build do frontend grava o domínio da API no JavaScript. Alterar somente .env na VPS não muda esse domínio na imagem.

Para pacotes privados, faça login na VPS com credencial de leitura dos pacotes:

~~~bash
docker login ghcr.io -u SEU_USUARIO
~~~

Informe o token no prompt. O script de deploy repassa a autenticação ao Swarm. GitHub Actions publica imagens; não atualiza a VPS automaticamente.

### 2.5 Configurar o .env

Na pasta do clone, **somente na primeira instalação**:

~~~bash
cp .env.example .env
chmod 600 .env
nano .env
~~~

Se .env já existe, preserve-o e compare as novas variáveis com .env.example; não execute cp por cima.

| Variável | Valor na VPS |
|---|---|
| POSTGRES_USER / POSTGRES_DB | dmflow |
| POSTGRES_PASSWORD | Senha alfanumérica longa e exclusiva |
| DATABASE_URL | postgresql://dmflow:SUA_SENHA@dmflow-postgres:5432/dmflow |
| MINIO_ROOT_USER | dmflow |
| MINIO_ROOT_PASSWORD | Outra senha longa |
| JWT_SECRET | Chave aleatória |
| META_CREDENTIALS_ENCRYPTION_KEY | Outra chave Base64 de 32 bytes; preservar após instalar |
| PUBLIC_APP_URL | https://app.seudominio.com |
| PUBLIC_API_URL | https://api.seudominio.com |
| NEXT_PUBLIC_API_URL | Mesmo endereço da API; só tem efeito ao compilar |
| DMFLOW_IMAGE_REPOSITORY | ghcr.io/seu_usuario |
| TRAEFIK_NETWORK | dmflow_proxy ou rede existente |
| TRAEFIK_ENTRYPOINT | websecure ou nome existente |
| TRAEFIK_CERTRESOLVER | letsencrypt ou nome existente |
| TRAEFIK_ACME_EMAIL | E-mail para o proxy de exemplo |

Gere duas chaves diferentes, executando duas vezes:

~~~bash
openssl rand -base64 32
~~~

Use a mesma senha em POSTGRES_PASSWORD e DATABASE_URL. Preserve a chave de criptografia. Configure [Resend ou Gmail](22-conexoes-e-primeiro-uso.md#e-mail-de-cadastro-login-e-convites). Sem e-mail, o acesso depende dos links nos logs.

Deixe DASHBOARD_ADMIN_EMAIL vazio para /register ou preencha antes do primeiro deploy para o seed criar a conta inicial; nesse caso use /login.

### 2.6 Subir ou reutilizar HTTPS

Se já usa Traefik compatível, confira as variáveis e pule a criação do proxy.

Em VPS nova, carregue somente um .env confiável do operador:

~~~bash
set -a
source .env
set +a
test -n "$TRAEFIK_ACME_EMAIL"
docker stack deploy -c infra/traefik-stack.yml traefik
docker service ls
docker service logs --tail=100 traefik_traefik
~~~

Resultado: proxy 1/1. Preserve seu volume de certificados. O proxy precisa das portas 80/443 e acesso ao Docker conforme o arquivo infra/traefik-stack.yml.

### 2.7 Implantação controlada: infraestrutura, migração e aplicação

O script infra/deploy.sh aplica a stack inteira; **não espera automaticamente a migração terminar para liberar API e worker**. Para primeira instalação e mudanças de schema, use esta sequência manual em janela de manutenção.

Na atualização, faça [backup](23-operacao-backup-e-diagnostico.md#backup-e-restauração) antes. O procedimento abaixo interrompe painel, API e worker temporariamente. Não presume que o provedor reentregará todos os eventos durante a pausa.

Defina a tag confirmada nos Packages e carregue configuração:

~~~bash
set -a
source .env
set +a
export DMFLOW_IMAGE_TAG=sha-XXXXXXX
export DMFLOW_APP_HOST="${PUBLIC_APP_URL#https://}"
export DMFLOW_API_HOST="${PUBLIC_API_URL#https://}"
~~~

Confirme que as três imagens existem e podem ser baixadas:

~~~bash
docker pull "$DMFLOW_IMAGE_REPOSITORY/dmflow-backend:$DMFLOW_IMAGE_TAG"
docker pull "$DMFLOW_IMAGE_REPOSITORY/dmflow-worker:$DMFLOW_IMAGE_TAG"
docker pull "$DMFLOW_IMAGE_REPOSITORY/dmflow-frontend:$DMFLOW_IMAGE_TAG"
~~~

Crie uma sobreposição temporária que deixa os serviços da aplicação parados:

~~~bash
dmflow_stage_file="$(mktemp /tmp/dmflow-stage.XXXXXX.yml)"
cat > "$dmflow_stage_file" <<'YAML'
version: "3.8"
services:
  migrate:
    deploy:
      replicas: 0
  backend:
    deploy:
      replicas: 0
  worker:
    deploy:
      replicas: 0
  frontend:
    deploy:
      replicas: 0
YAML
docker stack config -c infra/docker-stack.yml -c "$dmflow_stage_file" > /dev/null
docker stack deploy --with-registry-auth -c infra/docker-stack.yml -c "$dmflow_stage_file" dmflow
~~~

Confira que backend, worker e frontend chegaram a 0 réplicas antes de migrar:

~~~bash
docker stack services dmflow
docker service ps dmflow_backend --no-trunc
docker service ps dmflow_worker --no-trunc
docker service ps dmflow_frontend --no-trunc
~~~

Na primeira instalação, não há tarefas anteriores. Em atualização, aguarde o encerramento das tarefas antigas. Confira o banco:

~~~bash
docker service ps dmflow_dmflow-postgres --no-trunc
dmflow_pg_container="$(docker ps -q --filter label=com.docker.swarm.service.name=dmflow_dmflow-postgres)"
test -n "$dmflow_pg_container"
docker exec "$dmflow_pg_container" pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"
~~~

Só continue com banco aceitando conexões. Inicie uma nova tarefa de migração:

~~~bash
docker service update --image "$DMFLOW_IMAGE_REPOSITORY/dmflow-backend:$DMFLOW_IMAGE_TAG" --force --replicas 1 dmflow_migrate
docker service ps dmflow_migrate --no-trunc
docker service logs --tail=100 dmflow_migrate
~~~

Após a tarefa terminar, confira o resultado:

~~~bash
dmflow_migration_task="$(docker service ps --no-trunc -q dmflow_migrate | head -n 1)"
docker inspect --type task --format '{{.Status.State}} exit={{.Status.ContainerStatus.ExitCode}} {{.Status.Err}}' "$dmflow_migration_task"
~~~

**Só libere a aplicação com a tarefa em complete e exit=0**, além dos logs sem erro. Em falha, não rode o próximo comando: corrija a causa e repita a migração. Não altere tabelas ou apague volumes para contornar erro.

Depois do sucesso:

~~~bash
bash infra/deploy.sh "$DMFLOW_IMAGE_TAG"
rm -f "$dmflow_stage_file"
docker stack services dmflow
~~~

Se abandonar a instalação antes, remova apenas o arquivo temporário quando não precisar mais dele. Não remova a stack ou volumes.

O procedimento é específico de um nó. A sobreposição controla réplicas e não altera os manifests versionados. Uma futura automação poderá reunir essas verificações, mas não atribua esse comportamento ao deploy.sh atual.

### 2.8 Conferir e conectar

~~~bash
docker service logs --tail=100 dmflow_backend
docker service logs --tail=100 dmflow_worker
curl -f https://api.seudominio.com/health
curl -I https://app.seudominio.com
~~~

Backend/worker/frontend devem ficar 1/1; migrate conclui e fica sem tarefa ativa. Confira também banco, fila e armazenamento. Abra /register ou /login conforme a configuração inicial.

Siga [Zernio e primeiro uso](22-conexoes-e-primeiro-uso.md). **Não cadastre webhook direto da Meta:** o caminho atual configura /webhooks/zernio/<conexao> pelo painel.

## Atualizar e recuperar

Faça backup, registre a tag anterior, confirme imagens novas e use a mesma sequência controlada quando houver migração. Confira git status antes de git pull --ff-only. Não use docker stack rm dmflow para atualizar.

Rollback de imagem não desfaz migração; confirme compatibilidade ou restaure backup em ambiente isolado. [Operação e recuperação](23-operacao-backup-e-diagnostico.md).

## Limites de validação

Este é um procedimento documental baseado nos manifests, scripts e contratos atuais. A revisão de documentação não executa deploy ou restauração em produção. Valide em VPS descartável antes de distribuí-lo como instalação homologada.

Fontes: [Docker stack](https://docs.docker.com/engine/swarm/stack-deploy/), [Traefik Swarm](https://doc.traefik.io/traefik/v3.5/reference/install-configuration/providers/swarm/), [ACME](https://doc.traefik.io/traefik/v3.5/reference/install-configuration/tls/certificate-resolvers/acme/).
