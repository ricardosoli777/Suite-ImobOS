# Correções futuras de infraestrutura

Documento de trabalho com apenas os achados confirmados da auditoria de
infraestrutura. Nenhum item abaixo está autorizado automaticamente para
execução. Cada mudança deve ter backup, validação isolada e rollback.

## Princípios

- Não alterar o fluxo de discagem, roteamento, bridge ou atendimento junto com
  mudanças de infraestrutura.
- Confirmar zero campanhas e zero chamadas antes de reiniciar serviços.
- Atualizar apenas o serviço afetado.
- Não reiniciar o Asterisk em deploy exclusivo do backend ou frontend.
- Aplicar uma mudança sensível por vez.
- Testar chamada real e áudio bidirecional sempre que Asterisk, SIP, RTP, ARI,
  AMI, WebRTC, imagem ou permissões forem afetados.

## Prioridade 1 — baixo risco

### 1. Criar `backend/.dockerignore`

**Status:** `CONCLUÍDA`. `backend/.dockerignore` existe e exclui `.env`,
`.git`, `.pytest_cache`, `__pycache__`, `*.db`, `*.pyc` e `tests`.

**Problema:** o Dockerfile usa `COPY . .` e não existe `.dockerignore` no
contexto do backend.

**Objetivo:** evitar arquivos temporários, testes, bancos e artefatos
desnecessários dentro da imagem.

**Entradas mínimas sugeridas:**

```text
__pycache__/
*.pyc
.pytest_cache/
tests/
contacts/
.env
*.db
```

**Validação:**

- construir `ofertaativa-backend` com sucesso;
- confirmar que `main.py`, módulos e frontend montado continuam disponíveis;
- executar os testes automatizados;
- iniciar apenas o backend em ambiente de teste.

### 2. Versionar imagens do backend

**Status:** `CONCLUÍDA`. Produção usa tags imutáveis (ex.: `1.0.6-rc12`) e
`scripts/ofertaativa-deploy.sh` bloqueia `latest` explicitamente.

**Problema:** produção referencia somente `ofertaativa-backend:latest`, o que
dificulta identificar e restaurar uma versão exata.

**Objetivo:** manter uma tag imutável por commit ou release, além da tag
operacional quando necessário.

**Exemplo:**

```text
ofertaativa-backend:3bbb4df
```

**Validação:**

- confirmar o ID/digest da imagem construída;
- atualizar somente `ofertaativa_backend`;
- documentar a tag anterior para rollback;
- verificar serviço `1/1`, startup, ARI e acesso HTTPS.

### 3. Configurar rotação dos logs Docker

**Problema:** Compose e Stack não declaram limite de tamanho ou retenção dos
logs. Sem política global do daemon, logs podem ocupar o disco.

**Antes de alterar:** verificar a configuração efetiva do Docker daemon e o
driver usado pelos serviços.

**Configuração candidata:**

```yaml
logging:
  driver: json-file
  options:
    max-size: "10m"
    max-file: "5"
```

**Validação:**

- validar Compose e Stack;
- confirmar que logs novos continuam disponíveis;
- verificar rotação sem reiniciar o Asterisk durante chamadas;
- acompanhar uso de disco.

## Prioridade 2 — proteção de dados e disponibilidade

### 4. Criar backup consistente do SQLite

**Problema:** os backups de deploy protegem arquivos substituídos, mas não
constituem uma rotina de backup do banco `contacts/autodialer.db`.

**Requisitos:**

- usar a API de backup do SQLite, não copiar o arquivo durante escrita;
- gerar arquivo com data e hora;
- executar `PRAGMA integrity_check` na cópia;
- registrar sucesso, falha, tamanho e duração;
- definir retenção;
- armazenar cópia fora do próprio VPS;
- testar restauração periodicamente.

**Condições de segurança:**

- preferir horário sem campanha;
- o job não pode bloquear o fluxo por período relevante;
- nunca substituir automaticamente o banco ativo;
- restauração deve exigir ação administrativa explícita.

**Validação:**

- abrir a cópia em modo somente leitura;
- confirmar tabelas e integridade;
- restaurar em ambiente isolado;
- comparar contagens essenciais.

### 5. Adicionar healthcheck real ao backend

**Problema:** o serviço pode estar com processo ativo, mas indisponível para
requisições, sem um healthcheck explícito.

**Objetivo:** criar endpoint leve e independente do fluxo de chamadas.

**Escopo sugerido:**

- processo FastAPI responde;
- banco abre em modo somente leitura;
- resposta não expõe versões, caminhos, credenciais ou dados internos.

**Não fazer inicialmente:**

- marcar o backend como unhealthy por uma reconexão transitória do ARI;
- originar chamadas;
- escrever no banco;
- consultar serviços externos demorados.

**Validação:**

- resposta rápida;
- falha controlada quando o banco está indisponível;
- nenhum restart em loop;
- backend e Asterisk permanecem `1/1`.

### 6. Definir limites de recursos com medição

**Problema:** não há limites declarados de CPU e memória para os serviços.

**Risco da correção:** limites arbitrários podem provocar reinícios, atraso no
roteamento ou degradação de áudio.

**Procedimento:**

1. medir CPU, memória e picos em chamadas simultâneas;
2. estabelecer margem operacional;
3. aplicar primeiro no backend;
4. observar antes de considerar limites no Asterisk.

**Validação:**

- teste com os dois canais;
- ausência de throttling relevante;
- zero restarts por falta de memória;
- áudio bidirecional estável.

## Prioridade 3 — mudanças sensíveis

### 7. Reduzir a faixa permitida no AMI

**Problema:** `manager.conf` permite toda a rede `10.0.0.0/8`.

**Estado confirmado:** o backend foi observado em `10.0.1.x`. A sugestão
genérica `172.16.0.0/12` não corresponde à rede atual e quebraria o reload do
PJSIP.

**Procedimento:**

1. identificar a subnet real da rede overlay `Arkitekt`;
2. confirmar o endereço de origem visto pelo Asterisk;
3. considerar que tarefas Swarm mudam de IP;
4. restringir à menor subnet estável possível;
5. testar o comando AMI usado pelo backend.

**Validação obrigatória:**

- criar ou renovar uma posição de atendimento;
- confirmar regeneração de `pjsip_agents.conf`;
- confirmar `pjsip reload`;
- verificar registro WebRTC;
- realizar chamada completa.

### 8. Executar o backend como usuário não-root

**Problema:** o backend roda como root dentro do container.

**Dependências:** o processo precisa escrever no SQLite e em configurações
geradas do Asterisk. Apenas adicionar `USER 10001` pode impedir startup,
persistência e reload do PJSIP.

**Procedimento:**

1. mapear todos os arquivos e diretórios graváveis;
2. ajustar proprietário e permissões no host e na imagem;
3. testar volumes bind do Swarm;
4. aplicar em ambiente separado;
5. preparar rollback para a imagem anterior.

**Validação obrigatória:**

- inicialização e migração do banco;
- criação e edição de posição;
- salvamento do trunk;
- geração das configurações PJSIP;
- chamada e áudio bidirecional.

### 9. Fixar a imagem do Asterisk

**Problema:** `andrius/asterisk:latest` é uma tag mutável de imagem de terceiro.

**Objetivo:** registrar o digest da imagem atualmente validada e impedir troca
silenciosa de versão.

**Antes de alterar:**

- registrar imagem e digest atuais;
- exportar ou garantir disponibilidade da imagem validada;
- confirmar módulos, codecs, ARI, AMD, PJSIP e caminhos;
- preparar rollback.

**Validação obrigatória:**

- trunk e posição registrados;
- três assinaturas globais do aplicativo ARI;
- AMD;
- bridge;
- áudio bidirecional;
- encerramento sem canais presos.

Não substituir a imagem por outra distribuição no mesmo trabalho.

## Itens que não devem ser executados como propostos

### Não remover diretamente a porta `8088` do Compose local

O softphone local usa `ws://localhost:8088/ws`. Primeiro seria necessário criar
um proxy local equivalente e validar SIP.js. Em produção, `8088` já não é
publicada diretamente; o Traefik encaminha somente `/ws`.

### Não tornar `/app/asterisk_conf` somente leitura

O backend gera `pjsip.conf` e `pjsip_agents.conf`. Aplicar `:ro` quebraria
configuração do trunk e gestão dinâmica das posições. Qualquer isolamento exige
redesenho arquitetural.

### Não restringir AMI para `172.16.0.0/12`

A rede observada em produção está em `10.0.1.x`. A faixa deve ser descoberta e
validada no ambiente real.

### Não limitar SIP ao único IP conhecido

O IP de registro conhecido pode não representar sinalização, contingência e
mídia completas da operadora. Confirmar todas as faixas oficiais antes.

### Não agrupar mudanças sensíveis

Usuário não-root, imagem do Asterisk, AMI, volumes, limites e healthchecks devem
ser tratados separadamente. Isso preserva diagnóstico e rollback.

## Ordem recomendada

```text
1. .dockerignore (CONCLUÍDA)
2. tags versionadas do backend (CONCLUÍDA)
3. inspeção e rotação de logs
4. backup e restauração do SQLite
5. healthcheck do backend
6. medição e limites de recursos
7. restrição AMI
8. backend não-root
9. digest validado do Asterisk
```

## Critério de conclusão por item

- backup criado antes da mudança;
- diff sem credenciais ou artefatos;
- testes automatizados passando;
- Compose/Stack validados quando afetados;
- serviço alterado convergido em `1/1`;
- Asterisk não reiniciado sem necessidade;
- rollback disponível;
- chamada real validada quando houver impacto em telefonia.
