# MP-071 — Adaptadores DNS/TLS idempotentes e entrada exata

**Executada e validada offline (sem Docker, sem chamadas reais a Cloudflare/ACME e sem dependências externas).** Entrega os adaptadores de reconciliação DNS e roteamento/promoção TLS (Traefik `v3.5.3`) em [installer/](../../installer/README.md).

- **Adaptador DNS:** `installer/adapters/dns/{__init__,reconciler}.py`
- **Adaptador TLS/Traefik:** `installer/adapters/tls/{__init__,traefik}.py`
- **Suíte determinística:** [test_mp071_dns_tls.py](../../installer/tests/test_mp071_dns_tls.py)
- **Evidência estruturada:** [mp-071-verification.json](_evidence/mp-071-verification.json)

## 1. Garantias implementadas

- **DNS idempotente (`cloudflare` e `manual`):** gera os `7` registros `A` (`DNS only`) para os módulos ativos + `CNAME www -> imobos.win` (`Com proxy`), preserva `MX`/`TXT`/`CAA`/`NS` e `CNAME` externos, bloqueia conflito `CNAME`+`A`/`AAAA` (`DNS_CNAME_CONFLICT`), bloqueia `AAAA` sem IPv6 comprovado, falha fechado com token inválido (`DNS_TOKEN_INVALID`) e executa `0` mutações na repetição.
- **Rollback DNS restrito:** remove ou restaura **somente** IDs registrados no diário próprio (`ownedRecordIds` / `previousOwnedValues`).
- **TLS / Traefik `v3.5.3`:** gera rotas `Host(...)` exatas sem curingas e apenas para módulos habilitados; exige **ACME staging** aprovado + DNS verificado + autorização explícita antes de liberar produção (`PROD_ACME_ALLOWED`); monitora renovação (`<= 30` dias → `RENEWAL_REQUIRED`) e reverte apenas rotas `managedBy == "imobos"`.

## 2. Resultado dos testes e integridade

- `test_mp071_dns_tls.py`: **`10/10` cenários aprovados** (incluindo regressões `MP-069` `10/10` e `MP-070` `10/10`).
- Integridade: **`3.505/3.505` originais**, **`17/17` artefatos aprovados**, `apps/` intocado.

## 3. Reversão e próximos passos

- **Reversão:** módulo isolado em `installer/`, sem alterar DNS/certificados reais nem aplicativos.
- **Decisão registrada em paralelo:** **`ADR-023`** (conexões Zernio ilimitadas multi-slot 1:N no CRM/KLEAD, mesmo padrão do DMFlow).
- **Próximos passos sem Docker:** implementar **`ADR-023` (`MP-032`)** no KLEAD, **`MP-063`** (adaptadores somente leitura de saúde do Core) ou **`MP-087`–`MP-090`** (catálogo dinâmico de IA nos módulos).
