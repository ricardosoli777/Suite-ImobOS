# Identidade e dados

> Current planning authority: [MP-1.0 master plan](master-plan/00-master-plan.md), proposed for owner approval. Existing audit facts remain valid; target decisions, task contracts and the restored mandatory Zernio workstream are consolidated there. No implementation is authorized.

## SSO
Proposta: IdP central compatível com OpenID Connect, cliente próprio por módulo. Authorization Code + PKCE quando aplicável, redirects exatos, validação issuer/audience/exp/nonce/state; cookies host-only, Secure, HttpOnly e SameSite adequado. Não compartilhar cookie de sessão irrestrito entre subdomínios. Não usar JWT aceito sem validação nem encaminhar tokens em URLs.

Cada módulo mapeia o usuário autenticado ao seu registro local e aplica autorização no backend. Acesso negado por padrão; papéis mínimos (administrador, corretor e equipe se suportado). Validar logout, revogação, expiração, reset de credencial e acesso de emergência. Login original permanece até migração homologada; não desabilitar sem recuperação segura.

## Bancos
Independent databases and roles remain mandatory. Phase 001 found PostgreSQL14/16/18 declarations; the user now requires one common PostgreSQL image/tag/digest, selected through compatibility and upgrade/restore tests; no migration is executed in Phase 001.

| Banco | Responsabilidade |
|---|---|
| imobos | Core, configuração e referências de identidade |
| klead | CRM, leads, inbox |
| dmflow | contatos e automações Instagram |
| ofertaativa | campanhas e ligações (migração proposta do SQLite) |
| madison | auditorias, regras e anúncios |
| studio | Confirmed Studio source currently uses files/YouTube SQLite; VPS persistence/database adaptation is planned |
| evolution_go_users | dados Evolution Go, nomes atuais a confirmar |
| evolution_go_auth | sessões Evolution Go, nomes atuais a confirmar |

O IdP poderá precisar de banco independente. Nenhum módulo acessa o banco de outro com seus próprios privilégios. Integrações futuras por interfaces explícitas. Um lead pode existir no DMFlow e no KLEAD; não deduplicar transversalmente sem requisito aprovado. Minimizar dados, proteger backups, definir retenção, exportação e exclusão conforme obrigações aplicáveis. Migrações testadas em cópia anonimizada, nunca em produção como primeiro teste.


## Phase 001 compatibility note

Madison and the Studio currently enforce local-only request/login boundaries. Their public subdomains require explicit auth/credential adapters; do not remove current guards or share unrestricted cross-subdomain cookies. Oferta Ativa remains on SQLite; a migration is not required for initial composition. Source files are to coexist inside one modular monorepo. [Evidence](fase-001/04-risks-and-incompatibilities.md)

## Contrato OIDC consolidado (MP-019)

O contrato canônico executável foi fixado em [oidc-identity-v1.json](../infrastructure/contracts/oidc-identity-v1.json) (`Keycloak 26.8.4`, realm `imobos`, host `auth.imobos.win` / emissor `https://auth.imobos.win/realms/imobos` conforme `ADR-022`, modo de produção com `start-dev` proibido e banco dedicado `identity`), validado offline por [test_mp019_oidc_contract.py](master-plan/_evidence/test_mp019_oidc_contract.py) — detalhes no [relatório MP-019](master-plan/mp-019-contratos-oidc.md).

- **6 clientes OIDC confidenciais (Authorization Code + PKCE `S256`, sem curingas):** `imobos-core`, `imobos-klead`, `imobos-dmflow`, `imobos-oa`, `imobos-ads` e `imobos-studio`, cada um com `redirectUri`, `postLogoutRedirectUri` e `backchannelLogoutUri` HTTPS exatos no próprio subdomínio.
- **Vínculo estrito `(iss, sub)`:** acesso negado por padrão (`deny-by-default`), proibida união automática por e-mail (mesmo verificado sem prova administrativa), contas locais desativadas sempre negadas e grupos do IdP nunca concedem `superadmin` nem acesso a instâncias/workspaces/troncos sem vínculo local explícito.
- **Sessão e cookies:** token de acesso `300s`, ociosidade `1800s`, teto absoluto `28800s`, revalidação privilegiada/revogação máxima `300s`; cookies `host-only` (proibido `Domain=.suite`), `HttpOnly`, `Secure`, `SameSite=Lax`; tokens proibidos em URL, logs, `localStorage` e `sessionStorage`; JWKS com cache limitado (`300s`), `alg=none` rejeitado e falha fechada (`fail-closed`).
- **Indisponibilidade e recuperação:** queda do Core mantém acesso direto aos módulos; queda do IdP mantém sessões válidas até expiração/revogação e bloqueia novos logins sem bypass; recuperação de emergência somente por SSH/VPN/manutenção auditada.
- **Gmail magic-link (`MP-086`):** transporte via `smtp.gmail.com` (`465/TLS` ou `587/STARTTLS`) com senha de aplicativo em cofre; link de `900s` e uso único via `POST` explícito (bloqueia pré-consumo por `GET` de scanner). A extensão `sky-cloak/keycloak-magic-link` (`0.3.0`, Apache-2.0, base `26.0.7`) permanece **bloqueada para liberação** até auditoria de compatibilidade e digest com `Keycloak 26.8.4`.
- **Reversão:** como a `MP-019` fixa apenas o contrato sem alterar código de produção dos módulos, reverter restaura o estado anterior preservando logins e dados locais existentes.
