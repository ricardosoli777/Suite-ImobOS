# Inventário técnico inicial

Legenda: **D** = descrito na documentação consultada, **P** = proposto, **?** = verificar código/versões. Nenhum item foi homologado nesta fundação.

| Componente | KLEAD | Oferta Ativa | DMFlow | Madison | Studio | Core |
|---|---|---|---|---|---|---|
| Frontend | Next.js/React D | HTML/CSS/JS + SIP.js D | Next.js/React Flow D | Next.js D | ? | Next.js P |
| Backend | Python/FastAPI D | Python/FastAPI D | Node/Fastify D | Node/TS D | ? | ? |
| DB atual | PostgreSQL D | SQLite D | PostgreSQL/Prisma D | PostgreSQL D | ? | PostgreSQL P |
| Redis | ? | — | D | ? | ? | ? |
| BullMQ | — | — | D | ? | ? | — |
| MinIO/S3 | ? | — | D | ? | ? | — |
| FFmpeg | ? | — | D | — | ? | — |
| WhatsApp | Evolution Go D | Futuro P | — | — | — | — |
| Telefonia | — | Asterisk/SIP/WebRTC D | — | — | — | — |
| Zernio | P | — | D | D | ? | Central de conexão P |
| IA | D | — | D | D | ? | — |
| SMTP | D | — | D | ? | — | ? |
| Deploy | Swarm/Traefik D | Swarm D | Compose/Swarm D | Compose D | ? | Swarm P |

## Serviços alvo (uma instância lógica por VPS quando compatível)
| Serviço | Uso | Validação |
|---|---|---|
| Docker Engine/Swarm | Orquestração | inventário de imagens, volumes, portas |
| Traefik | HTTP/HTTPS | TLS, WebSocket, callback, rotas |
| PostgreSQL | Bases separadas | KLEAD 14 e DMFlow 16 documentados: escolher versão após compatibilidade/restore |
| Redis | Fila DMFlow | separar prefixos e ACLs; não expor publicamente |
| MinIO | Mídia DMFlow | buckets, políticas, retenção |
| Evolution Go | WhatsApp do KLEAD | persistência, sessão, versão, locks |
| Asterisk | Oferta Ativa | SIP/RTP, NAT, WebRTC, disponibilidade |
| FFmpeg | Mídia | binário dentro do container que precisa |
| IdP | SSO | OIDC, RBAC, logout |
| Backup/monitoramento | Operação | restore, alertas, capacidade |

## Auditoria por módulo (preencher antes de build)
| Campo | Evidência exigida |
|---|---|
| Origem | repositório, branch, commit e versão |
| Runtime | package/lockfile, Python/Node, sistema base |
| Build | comandos testados, imagem e digest |
| Rede | porta interna, ingress, websocket, callbacks, egress |
| Dados | schemas, migrações, volumes, ownership |
| Secrets | somente nomes, origem e rotação |
| Jobs | workers, cron, retry, shutdown |
| APIs | escopos, quotas e contratos |
| Licenças | código, bibliotecas, assets e distribuição |
| Recursos | CPU/RAM/disco em carga representativa |
| Testes | baseline, erros conhecidos, restore e rollback |

Portas, versões finais e sizing de VPS não são fixados até o inventário real. Não publicar credenciais ou referências de infra privada.
