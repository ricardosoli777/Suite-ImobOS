# MP-069 — Descoberta, propriedade e pré-verificação somente leitura do instalador

**Executada e validada offline (sem Docker, zero dependências externas, `readOnly: true`, `mutatedHost: false`).** Entrega a primeira camada real do instalador único imobOS em [installer/](../../installer/README.md), pronta para rodar em Ubuntu 24.04 LTS quando a VPS de destino for definida/comprada.

- **Schemas:** [discovery-snapshot.schema.json](../../installer/schemas/discovery-snapshot.schema.json) e [preflight-report.schema.json](../../installer/schemas/preflight-report.schema.json)
- **Módulos:** `installer/discover/{ownership,collector}.py` e `installer/preflight/{checks,cli}.py`
- **Suíte determinística:** [test_mp069_preflight.py](../../installer/tests/test_mp069_preflight.py)
- **Evidência estruturada:** [mp-069-verification.json](_evidence/mp-069-verification.json)

## 1. O que é validado em modo somente leitura

- **Plataforma:** Ubuntu `24.04` LTS e arquitetura `amd64`/`x86_64`.
- **Recursos mínimos:** `>= 8` vCPUs, `>= 16.0` GiB RAM, `>= 160.0` GiB disco livre.
- **Docker/Swarm:** permissão de acesso ao daemon e versão `>= 28.0.0` (`swarm=inactive` gera aviso informativo sem mutar o nó).
- **Propriedade estrita:** `com.imobos.managed=true` + domínio compatível → `imobos_owned`; colisão de nome sem label → `AMBIGUOUS_OWNERSHIP` (bloqueante); terceiros → `foreign` (preservados sem adoção).
- **Portas:** `80/443` livres ou pertencentes ao imobOS (`PORT_CONFLICT_FOREIGN`).
- **DNS (`imobos.win` — `ADR-022`):** checa `@`, `auth`, `studio`, `ads`, `dmflow`, `crm`, `oferta` contra o IPv4 alvo; bloqueia `CNAME`+`A`/`AAAA` (`DNS_CNAME_CONFLICT`) e IP divergente (`DNS_IP_MISMATCH`); alerta se proxy HTTP estiver ligado (`DNS_PROXY_WARN`); preserva `MX`/`TXT`/`CAA`/`NS`.
- **Manifesto `MP-007`:** `16/16` imagens oficiais com digest `sha256:`, cobertura `linux/amd64` e zero tags `:latest`.
- **Relógio/NTP:** exige `ntpSynced=true` e desvio `<= 30s`.
- **Segurança:** redação recursiva de segredos antes de calcular `snapshotHash` ou gravar relatório.

## 2. Resultado dos testes e integridade

- `test_mp069_preflight.py`: **`10/10` cenários aprovados** (incluindo execução real do CLI `--fixture` com `exit 0` e `exit 2`).
- Integridade: **`3.505/3.505` originais**, **`17/17` artefatos aprovados**, `apps/` intocado.

## 3. Reversão e próximos passos

- **Reversão:** como o módulo é exclusivamente somente leitura e está isolado em `installer/`, reverter o commit remove apenas as ferramentas sem afetar aplicativos ou dados.
- **Cloudflare DNS:** conforme decisão de Rica, o Cloudflare será usado **somente para os registros DNS** quando a VPS definitiva for definida/comprada.
- **Próximo passo recomendado sem Docker:** **`MP-070`** (plano aprovado com hash, trava, estado privado e adoção segura de configuração do instalador).
