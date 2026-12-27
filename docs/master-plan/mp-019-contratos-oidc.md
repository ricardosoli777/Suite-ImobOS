# MP-019 — Contratos OIDC de identidade, perfis, sessões e vínculos

**Executada offline (sem Docker e sem editar código de autenticação dos aplicativos).** Consolida o contrato canônico de identidade central da suíte imobOS e o modelo de ameaças antes da implementação dos adaptadores (`MP-020`–`MP-026` e `MP-086`).

- **Contrato canônico:** [oidc-identity-v1.json](../../infrastructure/contracts/oidc-identity-v1.json)
- **Especificação consolidada:** [docs/identidade-e-dados.md](../identidade-e-dados.md)
- **Suíte offline de contrato e ameaças:** [test_mp019_oidc_contract.py](_evidence/test_mp019_oidc_contract.py)
- **Evidência estruturada:** [mp-019-verification.json](_evidence/mp-019-verification.json)

## 1. Provedor central fixado

- **IdP:** `Keycloak 26.8.4` em `auth.<suite-domain>`, realm `imobos`, emissor `https://auth.<suite-domain>/realms/imobos`.
- **Modo obrigatório:** produção (`start-dev` proibido), banco dedicado `identity`, proxy reverso explícito e console administrativo sem exposição pública aberta.

## 2. Clientes OIDC confidenciais (`Authorization Code` + `PKCE S256`)

| Cliente | Módulo | Host | Callback HTTPS exato | Modelo local preservado |
|---|---|---|---|---|
| `imobos-core` | Core | `<suite-domain>` | `https://<suite-domain>/api/auth/callback/imobos` | Sessão/perfis próprios do Core (nunca proxy obrigatório) |
| `imobos-klead` | KLEAD | `crm.<suite-domain>` | `https://crm.<suite-domain>/api/proxy/auth/oidc/callback` | `klead_token`, `allowed_instances`/`owned_instances`, 2FA TOTP via `crypto_utils` |
| `imobos-dmflow` | DMFlow | `dmflow.<suite-domain>` | `https://dmflow.<suite-domain>/api/auth/oidc/callback` | `AuthSession.jti`, `WorkspaceMember`, `X-Workspace-Id` |
| `imobos-oa` | Oferta Ativa | `oferta.<suite-domain>` | `https://oferta.<suite-domain>/auth/oidc/callback` | SQLite `sessions`/`session_token`, `admins` isolada (**sem promoção automática a `superadmin`**) |
| `imobos-ads` | Madison | `ads.<suite-domain>` | `https://ads.<suite-domain>/api/auth/oauth2/callback/imobos` | Better Auth (`emailVerified === true` estrito + allowlist de staff) |
| `imobos-studio` | Studio | `studio.<suite-domain>` | `https://studio.<suite-domain>/api/auth/oidc/callback` | Nova sessão de servidor + autorização de projetos (YouTube OAuth preservado) |

*(Nenhum `redirectUri`, `postLogoutRedirectUri` ou `backchannelLogoutUri` aceita curinga `*`.)*

## 3. Vínculos, sessões, cookies e indisponibilidade

- **Chave canônica de vínculo:** `(iss, sub)` — acesso negado por padrão (`deny-by-default`), proibida união automática por e-mail e proibida promoção de privilégios via grupos do IdP.
- **Política de sessão:** token de acesso `5 min` (`300s`), inatividade local `30 min` (`1800s`), absoluto `8 h` (`28800s`), revalidação privilegiada e revogação em até `5 min` (`300s`).
- **Cookies:** `host-only` (proibido `Domain=.suite`), `HttpOnly`, `Secure`, `SameSite=Lax`. Tokens proibidos em URL, logs, `localStorage` e `sessionStorage`.
- **JWKS e falha fechada:** cache de até `300s`, tolerância de relógio `30s`, `alg=none` proibido, algoritmos permitidos `RS256`/`ES256`/`PS256` e `fail-closed` quando descoberta/JWKS falhar.
- **Indisponibilidade:** `core_down` mantém acesso direto aos módulos; `idp_down` preserva sessões válidas até expiração/revogação e bloqueia novos logins sem bypass; `emergency_recovery` apenas via SSH/VPN/manutenção auditada.

## 4. Gmail magic-link e lacuna bloqueante (`MP-086`)

- Gmail é **transporte SMTP** (`smtp.gmail.com`, `465/TLS` ou `587/STARTTLS`, senha de aplicativo em cofre) e **não substitui OIDC**.
- Link de `15 min` (`900s`), uso único, sem enumeração de contas, proibido logar link e confirmação obrigatória via `POST` explícito (impede pré-consumo por `GET` de scanner de e-mail).
- **Lacuna registrada (`MP-086`):** `sky-cloak/keycloak-magic-link` (`0.3.0`, Apache-2.0, base `26.0.7`) precisa de auditoria de código, licença e digest em `Keycloak 26.8.4` antes da liberação. A alternativa `PhaseTwo` (`Elastic-License-2.0`) não é selecionada automaticamente.

## 5. Modelo de ameaças e resultados (`test_mp019_oidc_contract.py`)

Cobertos os **10 vetores `T01`–`T10`** (account takeover por e-mail, open redirect curinga, CSRF `state`, replay de `nonce`/código, cookie cross-subdomain, escalonamento via grupo IdP, vazamento de token em URL/`localStorage`, `alg=none`/JWKS offline, uso após revogação/desativação e pré-consumo de magic-link por scanner).

- **Resultado:** **`14/14` verificações offline aprovadas**, **`6/6` clientes** com fontes auditadas presentes, **`3.505/3.505` originais** intactos e **`17/17` artefatos aprovados** intactos.

## 6. Reversão e próximos passos

- **Reversão:** reverter apenas este commit documental/contratual; nenhum código de autenticação em `apps/` foi alterado.
- **Próximos passos sem Docker:** **`MP-085`** (catálogo dinâmico de IA da suíte), **`MP-028`** (bloqueio seguro de disparos em massa no KLEAD) ou **`MP-069`** (descoberta/pré-verificação somente leitura do instalador).
