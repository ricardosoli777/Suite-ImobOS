# Arquitetura

## Modelo alvo
Suites self-hosted: um deployment por cliente, um domínio, serviços isolados e orquestrador comum. Todos os aplicativos vivem no monorepo oficial, em apps/<modulo>, com suas fontes e releases independentes. O Core não importa a lógica interna dos demais.

```mermaid
flowchart TD
  U[Corretor] --> T[Traefik HTTPS]
  T --> C[ImobOS Core]
  T --> S[Identidade SSO]
  T --> K[KLEAD]
  T --> O[Oferta Ativa]
  T --> D[DMFlow]
  T --> A[Imob Ads]
  T --> V[Studio]
  C --> S
  K --> P[(PostgreSQL)]
  O --> P
  D --> P
  A --> P
  C --> P
  D --> R[Redis e filas]
  D --> M[MinIO]
  K --> E[Evolution Go]
  O --> PB[Asterisk]
  PB --> SIP[Operadora SIP]
  K --> Z[Zernio]
  D --> Z
  A --> Z
```

Setas representam dependências alvo, não topologia homologada. Studio depende de auditoria. A migração de SQLite para PostgreSQL no Oferta Ativa é uma proposta, não pré-condição para o primeiro teste.

## Roteamento
| Host | Serviço |
|---|---|
| exemplo.com.br | Core |
| auth.exemplo.com.br | IdP |
| crm.exemplo.com.br | KLEAD |
| oa.exemplo.com.br | Oferta Ativa |
| dm.exemplo.com.br | DMFlow |
| ads.exemplo.com.br | Madison |
| studio.exemplo.com.br | Studio |

Traefik é o único ingress HTTP/HTTPS. Evitar duplicação de proxies e não expor PostgreSQL, Redis, MinIO admin ou Docker na Internet. Asterisk exige rota SIP/RTP específica, não proxy HTTP. DNS/proxy Cloudflare conforme protocolo; apenas DNS para serviços incompatíveis com proxy HTTP.

## Contratos
- Cada módulo oferece health/readiness (especificação futura; não supor endpoints existentes), versão, escopo de permissões e métricas agregadas autorizadas.
- Core consome APIs, não consulta tabelas internas dos módulos. Integrações opcionais, versionadas e autenticadas entre módulos; falhas de integrações não devem impedir funções individuais.
- Webhooks possuem autenticação, validação de esquema, deduplicação, retries e observabilidade.
- Navegação usa URLs de subdomínios; sem iframe permanente. Menu compartilhado via tokens/configuração/implementação local.
- Redes privadas por módulo, rede ingress e integração explicitamente autorizada. Usuários e volumes independentes.
- Se Core ficar indisponível, módulos já autenticados devem manter suas funções quando seguro; falhas de módulo não paralisam outros módulos.

## Navegação e Design System
O menu oficial é Visão geral, Conteúdo, Anúncios, Automação, CRM, Prospecção, Conexões e Configurações. Design System mestre em packages/design-system com contratos de tokens independentes de framework. Auditar antes de aplicar.

## Ambientes
Desenvolvimento local, staging isolado e produção cliente. Docker Swarm/Traefik é a direção inicial por proximidade com os projetos; validar recursos antes de consolidar. Não adotar novo orquestrador sem ADR.
