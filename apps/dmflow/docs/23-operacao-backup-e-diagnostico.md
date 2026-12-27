# Operação, backup e diagnóstico

[README](../README.md) · [Local](21-instalacao-local.md) · [VPS](08-reprodutibilidade-docker-github.md)

Os exemplos Swarm usam a stack dmflow em um único nó. Execute no nó que contém os volumes. Não use nomes de serviços ou bancos de outra aplicação.

## Operação local

~~~bash
docker compose ps -a
docker compose logs --tail=100 backend
docker compose logs --tail=100 worker
docker compose logs --tail=100 migrate
docker compose logs -f backend worker
~~~

Ctrl+C sai do acompanhamento de logs sem parar os serviços.

| Ação | Comando |
|---|---|
| Parar, preservando containers e dados | docker compose stop |
| Voltar a iniciar | docker compose start |
| Reiniciar API e worker | docker compose restart backend worker |
| Remover containers preservando volumes | docker compose down |
| Subir novamente | docker compose up -d |

Não use down -v para manutenção normal. Isso remove volumes. Reiniciar não importa mudanças de ambiente: para novas variáveis use up -d --force-recreate no serviço; NEXT_PUBLIC_API_URL exige recompilar frontend.

## Operação na VPS

~~~bash
docker stack services dmflow
docker service ps dmflow_backend --no-trunc
docker service logs --tail=100 dmflow_backend
docker service logs --tail=100 dmflow_worker
docker service logs --tail=100 dmflow_migrate
~~~

Para um reinício pontual, sem mudanças de ambiente/imagem:

~~~bash
docker service update --force dmflow_backend
docker service update --force dmflow_worker
~~~

Isso reinicia tarefas e pode interromper processamento; use uma janela adequada. Não cria backup nem reaplica .env.

## Atualização

1. Registre a tag/commit anterior e faça backup.
2. Confira alterações locais; não sobrescreva trabalho do operador.
3. Leia migrações e notas da versão.
4. Atualize o código ou baixe um ZIP em pasta separada, preservando .env e volumes.
5. Recompile localmente ou publique/confirme imagens GHCR.
6. Execute migrações e verifique o resultado.
7. Valide login, fluxo, mídia, diagnóstico e teste controlado.

Com Git:

~~~bash
git status
git pull --ff-only
~~~

**Compose:** depois de backup e conforme a janela da versão:

~~~bash
docker compose up --build -d
docker compose ps -a
docker compose logs --tail=100 migrate
~~~

Para alterações incompatíveis de schema, interrompa antes os serviços que acessam o banco, garantindo migrate concluído antes da retomada. O Compose não é um procedimento de migração sem indisponibilidade.

**Swarm:** siga a [sequência controlada](08-reprodutibilidade-docker-github.md#27-implantação-controlada-infraestrutura-migração-e-aplicação). O deploy.sh simples não espera a migração.

Rollback para imagem anterior só é seguro com schema compatível. Não use prisma migrate dev/reset em produção.

## Backup e restauração

### O que preservar

| Dado | Motivo |
|---|---|
| PostgreSQL | Contatos, mensagens, fluxos, versões e configurações |
| MinIO | Objetos referenciados pelo banco |
| .env e chave de criptografia | Recuperar configuração e credenciais cifradas |
| Tag/commit e manifests | Reconstruir a mesma versão |
| Redis | Filas, retomadas e estado operacional |
| Traefik ACME, se gerenciado por você | Certificados do proxy |
| Chaves de IA no navegador | Não fazem parte do banco do backend; manter acesso ao provedor para reconfigurar |

Os exemplos guardam arquivos em ../dmflow-backups, fora do clone. Use nomes datados e não reutilize a única cópia anterior. Guarde uma cópia criptografada fora do servidor e teste recuperação. Não comite dumps, .env ou arquivos de backup. Pare os escritores durante o backup para obter banco e mídias coerentes. Revise perda/retentativa de eventos no período.

### Backup local do banco — Bash ou PowerShell

Na pasta do projeto:

~~~bash
mkdir ../dmflow-backups
docker compose stop backend worker
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/dmflow-backup.dump'
docker compose cp postgres:/tmp/dmflow-backup.dump ../dmflow-backups/dmflow-backup.dump
docker compose exec -T postgres rm /tmp/dmflow-backup.dump
~~~

Use pasta/arquivo diferente para cada execução; não sobrescreva o único backup anterior. Usar pg_dump dentro do container e docker cp evita redirecionar um dump binário pelo PowerShell.

Confira a leitura do arquivo antes de considerá-lo válido:

~~~bash
docker compose cp ../dmflow-backups/dmflow-backup.dump postgres:/tmp/dmflow-check.dump
docker compose exec -T postgres pg_restore --list /tmp/dmflow-check.dump
docker compose exec -T postgres rm /tmp/dmflow-check.dump
~~~

Esse teste verifica o catálogo, não comprova restauração completa.

### Volumes locais: MinIO e Redis

Antes de copiar volumes, interrompa os serviços correspondentes. Backend/worker devem continuar parados.

~~~bash
docker compose stop minio redis
docker volume ls --filter label=com.docker.compose.project=dmflow
~~~

Confirme os nomes reais com docker inspect no container ou docker volume inspect. Com os nomes padrão do Compose atual:

~~~bash
docker run --rm --mount type=volume,src=dmflow_dmflow_minio_data,dst=/data,readonly --mount type=bind,src=CAMINHO_ABSOLUTO_BACKUPS,dst=/backup alpine:3.20 tar -czf /backup/minio.tgz -C /data .
docker run --rm --mount type=volume,src=dmflow_dmflow_redis_data,dst=/data,readonly --mount type=bind,src=CAMINHO_ABSOLUTO_BACKUPS,dst=/backup alpine:3.20 tar -czf /backup/redis.tgz -C /data .
~~~

Substitua CAMINHO_ABSOLUTO_BACKUPS pela pasta absoluta existente; coloque o argumento completo de mount entre aspas se houver espaços. Confirme os volumes antes: um nome errado pode criar um volume vazio e produzir backup sem dados.

Copie .env para armazenamento privado, separado do repositório. Em Bash, por exemplo:

~~~bash
cp .env ../dmflow-backups/dmflow.env
chmod 600 ../dmflow-backups/dmflow.env
~~~

No PowerShell:

~~~powershell
Copy-Item .env ..\dmflow-backups\dmflow.env
~~~

Ao terminar e conferir arquivos:

~~~bash
docker compose start minio redis backend worker
~~~

Presença de volume Redis não comprova que todos os jobs recentes foram persistidos. Não prometa recuperação completa das filas sem verificar a política de persistência e testar reinício/restauração.

### Backup na VPS — Bash

Registre réplicas e tag antes. Pause API/worker e aguarde as tarefas terminarem; avalie também o recebimento de eventos.

~~~bash
mkdir -p ../dmflow-backups
chmod 700 ../dmflow-backups
docker service scale dmflow_backend=0 dmflow_worker=0
docker stack services dmflow
~~~

Carregue um .env confiável e faça o dump no container PostgreSQL correto:

~~~bash
set -a
source .env
set +a
dmflow_pg_container="$(docker ps -q --filter label=com.docker.swarm.service.name=dmflow_dmflow-postgres)"
test -n "$dmflow_pg_container"
docker exec "$dmflow_pg_container" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/dmflow-backup.dump
docker cp "$dmflow_pg_container:/tmp/dmflow-backup.dump" ../dmflow-backups/dmflow-backup.dump
docker exec "$dmflow_pg_container" pg_restore --list /tmp/dmflow-backup.dump
docker exec "$dmflow_pg_container" rm /tmp/dmflow-backup.dump
cp .env ../dmflow-backups/dmflow.env
chmod 600 ../dmflow-backups/dmflow.env
~~~

Para MinIO/Redis, identifique volumes nos containers antes de pará-los:

~~~bash
docker ps --filter label=com.docker.swarm.service.name=dmflow_dmflow-minio
docker ps --filter label=com.docker.swarm.service.name=dmflow_dmflow-redis
docker inspect ID_DO_CONTAINER --format '{{range .Mounts}}{{.Name}} -> {{.Destination}}{{println}}{{end}}'
docker service scale dmflow_dmflow-minio=0 dmflow_dmflow-redis=0
~~~

Após as tarefas encerrarem, use os mesmos comandos de arquivo de volume apresentados acima, substituindo nomes reais e pasta absoluta. O arquivo de certificados do Traefik exige backup próprio do proxy; não interrompa proxy compartilhado sem avaliar os demais aplicativos.

Restaure as réplicas originais após concluir o backup. Na stack padrão:

~~~bash
docker service scale dmflow_dmflow-minio=1 dmflow_dmflow-redis=1
docker service scale dmflow_backend=1 dmflow_worker=1
docker stack services dmflow
~~~

### Ensaio de restauração — sempre isolado

Não execute os passos de restauração sobre a única cópia dos dados em produção.

1. Prepare ambiente separado, mesma versão das imagens/Prisma e volumes novos.
2. Restaure o .env privado com a chave original; adapte URLs para o ambiente isolado.
3. Mantenha API/worker sem execução e sem conexões externas ativas.
4. Suba somente PostgreSQL, Redis e MinIO.
5. Restaure PostgreSQL e objetos MinIO do mesmo ponto de backup.
6. Revise jobs antigos no Redis antes de iniciar worker: retomá-los pode disparar envios.
7. Valide banco, referências de mídia e credenciais antes de conectar provedores.

Exemplo Compose em **máquina/daemon separado**, com configuração já preenchida:

~~~bash
docker compose up -d postgres redis minio
docker compose cp ../dmflow-backups/dmflow-backup.dump postgres:/tmp/dmflow-restore.dump
docker compose exec -T postgres sh -c 'pg_restore --exit-on-error --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB" /tmp/dmflow-restore.dump'
docker compose exec -T postgres rm /tmp/dmflow-restore.dump
~~~

O banco de destino deve estar vazio de tabelas do aplicativo. Não execute migrate/seed antes dessa restauração. Em conflito, pare e revise: não acrescente --clean ao banco de produção como atalho.

Para objetos, com MinIO parado e **volume de destino novo/vazio**:

~~~bash
docker compose stop minio
docker run --rm --mount type=volume,src=VOLUME_MINIO_NOVO,dst=/data --mount type=bind,src=CAMINHO_ABSOLUTO_BACKUPS,dst=/backup,readonly alpine:3.20 tar -xzf /backup/minio.tgz -C /data
docker compose start minio
~~~

Confira que VOLUME_MINIO_NOVO é o volume que o serviço de teste monta. Arquivos de Redis, se necessários, devem ser restaurados com Redis parado e versão compatível, depois de decidir explicitamente sobre reexecução de jobs.

O ensaio completo precisa ser executado e registrado pelo operador. Esta documentação não declara um restore já homologado.

## Diagnóstico por sintoma

| Sintoma | Conferir | Próximo passo |
|---|---|---|
| Docker não responde | docker info | Iniciar daemon/Desktop e revisar permissão |
| Porta ocupada | Verificador e containers existentes | Identificar serviço antes de mudar portas |
| Banco rejeita senha | DATABASE_URL, usuário e volume | Volume mantém senha original; não apagar para corrigir |
| Painel chama outra API | URL gravada no frontend | Recompilar com NEXT_PUBLIC_API_URL correto |
| Login não chega | Provedor e EMAIL_FROM | Consultar logs e solicitar novo link |
| Link aponta para localhost | PUBLIC_APP_URL | Corrigir e recriar/redeployar backend |
| Conexão Zernio inválida | Chave, conta e callback remoto | Testar/reconectar no painel |
| Comentário não executa | Conta, publicação, palavra-chave e fluxo pronto | Usar Verificar e conferir evento/fila |
| Fluxo para após primeira DM | Resposta do usuário e elegibilidade | Não presumir abertura da conversa por comentário |
| Upload falha | Limite, MinIO e logs backend | Conferir acesso e processamento |
| IA falha | Chave/modelo/saldo/rede | Verificar acesso; chave fica no navegador |
| Swarm 0/1 | service ps --no-trunc e logs | Identificar imagem, configuração ou migração |
| migrate 0/1 após terminar | Estado da tarefa e exit code | Complete/exit 0 é esperado para tarefa concluída |

Não cole .env, tokens ou links de login em chamados. Compartilhe logs redigidos e identifique commit/tag e método de instalação.
