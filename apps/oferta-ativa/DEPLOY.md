# Oferta Ativa — Deploy e atualização

Este documento separa o ambiente local da produção atual. Produção utiliza
Docker Swarm e Traefik; Cloudflare Tunnel não faz parte do caminho atual.

## Pré-requisitos

- VPS Debian com Docker Engine e Swarm inicializado.
- Rede overlay externa `Arkitekt`.
- Traefik com entrypoint `websecure` e resolver
  `letsencryptresolver`.
- DNS de `ofertaativa.arkitekt.space` apontando para a VPS.
- Tronco SIP com credenciais e limite de canais conhecidos.
- Certificado e chave DTLS no host, fora do Git.

## Arquivos sensíveis

Nunca versionar:

- `.env`;
- `contacts/*.db`;
- `.backups/`;
- `asterisk/certs/*.pem`;
- `asterisk/pjsip.conf`;
- `asterisk/pjsip_agents.conf`.

Use valores longos e exclusivos para `ARI_PASS`, `ADMIN_PASSWORD` e
`ARI_WEBHOOK_SECRET`. O arquivo `.env.example` contém apenas placeholders.

## Certificados DTLS

Gere no ambiente de destino quando ainda não existirem:

```bash
mkdir -p /root/ofertaativa/asterisk/certs
openssl req -x509 -newkey rsa:2048 \
  -keyout /root/ofertaativa/asterisk/certs/dtls-key.pem \
  -out /root/ofertaativa/asterisk/certs/dtls-cert.pem \
  -days 3650 -nodes -subj "/CN=ofertaativa-webrtc"
chmod 600 /root/ofertaativa/asterisk/certs/dtls-key.pem
chmod 644 /root/ofertaativa/asterisk/certs/dtls-cert.pem
```

Não remova ou substitua certificados em produção sem testar registro WebRTC e
áudio.

## Configuração

Variáveis principais:

```env
SIP_HOST=HOST_FORNECIDO_PELA_OPERADORA
SIP_USER=USUARIO_FORNECIDO
SIP_PASS=SENHA_FORNECIDA
CALLER_ID=NUMERO_DID
ASTERISK_PUBLIC_IP=IP_PUBLICO_DA_VPS

ARI_USER=ofertaativa
ARI_PASS=CHANGE_ME_WITH_A_LONG_RANDOM_SECRET
ARI_WEBHOOK_SECRET=CHANGE_ME_WITH_A_LONG_RANDOM_SECRET

ADMIN_NOME=Administrador
ADMIN_EMAIL=admin@example.invalid
ADMIN_PASSWORD=CHANGE_ME_WITH_A_LONG_RANDOM_SECRET
```

Parâmetros operacionais podem ser ajustados pelo painel. A senha SIP não é
retornada pela API: campo vazio preserva a senha atual.

## Primeiro deploy em Swarm

O `docker-stack.yml` referencia uma versão explícita da imagem local. Defina
`IMAGE_VERSION` no ambiente de deploy e construa o backend antes do deploy:

```bash
export IMAGE_VERSION=VERSAO_NOVA_E_IMUTAVEL
cd /root/ofertaativa/backend
docker build -t ofertaativa-backend:${IMAGE_VERSION} .

cd /root/ofertaativa
docker stack deploy -c docker-stack.yml ofertaativa
docker service ls --filter name=ofertaativa
```

Resultado esperado:

```text
ofertaativa_backend    1/1
ofertaativa_asterisk   1/1
```

## Firewall

O firewall externo deve bloquear tudo por padrão e aceitar somente:

| Protocolo | Porta | Uso |
|---|---:|---|
| TCP | 22 | SSH |
| TCP | 80 | redirecionamento HTTP |
| TCP | 443 | HTTPS e WSS |
| TCP | 5060 | SIP durante a fase atual de testes |
| UDP | 5060 | SIP do trunk |
| UDP | 10000–10100 | áudio RTP |

As portas de Swarm `2377`, `7946`, `4789` e o registro `5000` não precisam ser
aceitas da internet em um nó único. O firewall da Contabo atua antes da VPS,
enquanto UFW/iptables continuam como segunda camada.

Não restrinja SIP ou RTP a um único IP até confirmar com a operadora todos os
endereços de sinalização, contingência e mídia.

## Atualização da produção atual

O diretório `/root/ofertaativa` pode não ser um clone Git. Nesse caso, não use
`git pull` no servidor. Imagens são construídas e validadas em uma etapa
anterior. O deploy não deve reconstruir, sobrescrever tags ou copiar código para
o diretório ativo.

Use `scripts/ofertaativa-deploy.sh`, versionado no repositório, para toda troca
do backend. O script:

- confere os IDs completos das imagens candidata e de rollback;
- bloqueia `latest`;
- exige backend/Asterisk `1/1`, trunk registrado e zero chamadas/campanhas;
- testa a API atual;
- cria backup online consistente do SQLite e valida `quick_check`;
- grava metadados sanitizados e SHA-256, sem exportar segredos;
- atualiza somente `ofertaativa_backend`, com `stop-first`;
- executa rollback explícito se a candidata não convergir.

O fluxo adotado é:

1. `git pull --rebase origin main` e `git push origin main` na estação local;
2. auditar e construir uma tag nova sem sobrescrever releases anteriores;
3. testar a candidata isoladamente;
4. copiar o script aprovado para a VPS somente com autorização;
5. executar `preflight`;
6. executar `deploy --execute`, que também cria o backup;
7. verificar saúde, logs e chamadas reais.

Exemplo para a candidata já construída e validada `1.0.4-rc1`:

```bash
SCRIPT=/root/ofertaativa/scripts/ofertaativa-deploy.sh
CANDIDATE_IMAGE=ofertaativa-backend:1.0.4-rc1
CANDIDATE_ID=sha256:3b8b75fcc5b73c624eaa59cfc982e63ac6ec81b6ea026d210f63d1870fc6b6be
ROLLBACK_IMAGE=ofertaativa-backend:1.0.3
ROLLBACK_ID=sha256:e65ee7c14e1dec3934e3398d1ebbaeb837aa828e0a13e4979cbbf0cc7cbf2f32

bash "$SCRIPT" preflight \
  --candidate-image "$CANDIDATE_IMAGE" --candidate-id "$CANDIDATE_ID" \
  --rollback-image "$ROLLBACK_IMAGE" --rollback-id "$ROLLBACK_ID"

# Somente após conferir o preflight e receber autorização específica:
bash "$SCRIPT" deploy --execute \
  --candidate-image "$CANDIDATE_IMAGE" --candidate-id "$CANDIDATE_ID" \
  --rollback-image "$ROLLBACK_IMAGE" --rollback-id "$ROLLBACK_ID"
```

Não use `docker service update --force` para trocar versão. Não use/reconstrua
`latest`. Não atualize `ofertaativa_asterisk` em deploy exclusivo do backend.

## Verificação antes do deploy

O modo `preflight` do script executa as verificações obrigatórias e não altera a
VPS. Qualquer falha cancela o deploy. Confirme também no painel que nenhuma
operação será iniciada durante a janela.

## Verificação depois do deploy

```bash
docker service ls --filter name=ofertaativa
docker service ps ofertaativa_backend
docker service logs ofertaativa_backend --since 5m --timestamps
docker exec "$ASTERISK_CID" asterisk -rx "pjsip show registrations"
docker exec "$ASTERISK_CID" asterisk -rx "pjsip show contacts"
docker exec "$ASTERISK_CID" asterisk -rx "core show channels count"
```

Procure no backend:

```text
Application startup complete
conectado ao ARI
próxima execução=
```

Depois de alterações de telefonia, faça uma chamada real e confirme toque,
atendimento, áudio bidirecional, encerramento, persistência e retorno para
disponível.

## Rollback

O deploy configura rollback do Swarm em falha de task e também executa rollback
explícito se a nova imagem/API não convergir. Para rollback manual autorizado:

```bash
bash "$SCRIPT" rollback --execute \
  --candidate-image "$CANDIDATE_IMAGE" --candidate-id "$CANDIDATE_ID" \
  --rollback-image "$ROLLBACK_IMAGE" --rollback-id "$ROLLBACK_ID"
```

O rollback usa a imagem `1.0.3` já validada e confere seu ID completo. Ele não
reconstrói imagem, não restaura código sobre o diretório ativo e não reinicia o
Asterisk. Backups consistentes ficam em
`/root/deploy-backups/ofertaativa-deploy-AAAAMMDD-HHMMSS/`, com permissão
restrita, metadados e SHA-256.

Reiniciar Asterisk é último recurso e interrompe a telefonia.

## Ambiente local

O `docker-compose.yml` é destinado a desenvolvimento:

```bash
copy .env.example .env
docker compose up --build -d
docker compose ps
```

Ele inclui Cloudflare Tunnel opcional e publica portas convenientes para teste.
Não trate o compose local como descrição idêntica da produção em Swarm.
