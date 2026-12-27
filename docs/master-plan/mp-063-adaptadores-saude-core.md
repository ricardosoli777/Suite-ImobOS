# MP-063 — Adaptadores versionados somente leitura de estado do Core

**Executada e validada localmente (sem Docker, zero acesso direto a bancos de outros módulos e zero métricas fictícias).** Entrega o contrato v1 de saúde/versão/capacidade dos 5 módulos no **imobOS Core** (`apps/core/`).

- **Tipos e registro:** [types.ts](../../apps/core/lib/adapters/types.ts) e [registry.ts](../../apps/core/lib/adapters/registry.ts)
- **Rota somente leitura:** [route.ts](../../apps/core/app/api/v1/modules/route.ts) (`GET /api/v1/modules`, `Cache-Control: no-store`)
- **Suíte de contrato:** [module-adapters.test.mjs](../../tests/contracts/modules/module-adapters.test.mjs)
- **Evidência estruturada:** [mp-063-verification.json](_evidence/mp-063-verification.json)

## 1. Garantias do contrato `1.0.0`

- **Ordem oficial preservada:** `studio` → `madison` → `dmflow` → `klead` → `oferta-ativa`.
- **Somente leitura e sem banco direto:** `directDbAccess: false` garantido por tipo, contrato e teste estático (zero imports de drivers de banco em `apps/core/`).
- **Segurança:** autenticação `Authorization: Bearer <token>` por módulo, `redirect: "error"`, timeout configurável (`2500ms` padrão), nenhum token exposto em respostas/erros.
- **Estados explícitos:** `healthy`, `degraded` (ex.: resposta fora do contrato ou cache expirado com `stale: true`), `unavailable` (`401`/`403`/`5xx`/timeout ou adaptador desativado) e `unconfigured` (sem URL/token configurados).
- **Reversão granular:** cada adaptador pode ser desligado individualmente com `IMOBOS_ADAPTER_<MOD>_DISABLED=true`, mantendo o módulo acessível diretamente pelo próprio subdomínio.

## 2. Validações executadas

- `tests/contracts/modules/module-adapters.test.mjs`: **`9/9` cenários aprovados** (com servidor HTTP loopback real em `127.0.0.1:0`).
- `apps/core/tests/module-registry.test.mjs`: **`4/4` testes aprovados**.
- `tsc --noEmit` + `next build --webpack` (laboratório isolado): **`exit=0` / `exit=0`**.
- Integridade: **`3.505/3.505` originais**, **`17/17` artefatos aprovados**, `apps/core/` limpo.

## 3. Reversão e próximos passos

- **Reversão:** desligar via `IMOBOS_ADAPTER_<MOD>_DISABLED=true` ou reverter o commit em `apps/core/`.
- **Próximos passos sem Docker:** **`MP-087`–`MP-090`** (aplicar o catálogo dinâmico de IA nos módulos) ou **`MP-064`** (central de referências de conexões do Core).
