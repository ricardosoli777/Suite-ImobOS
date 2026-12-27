# Instalador único imobOS — Descoberta, plano e estado (`MP-069` / `MP-070`)

**Estado:** etapas **`MP-069`** e **`MP-070`** implementadas e validadas offline (zero dependências externas, Python 3 stdlib).

- **Guia prático para novos usuários:** [docs/guia-instalacao-novos-usuarios.md](../docs/guia-instalacao-novos-usuarios.md)
- **Schemas:** [discovery-snapshot.schema.json](schemas/discovery-snapshot.schema.json) e [preflight-report.schema.json](schemas/preflight-report.schema.json)
- **Descoberta e propriedade (`MP-069`):** `installer/discover/ownership.py` e `installer/discover/collector.py`
- **Pré-verificação e CLI (`MP-069`):** `installer/preflight/checks.py` e `installer/preflight/cli.py`
- **Plano, aprovação por hash, trava e estado (`MP-070`):** `installer/plan/{planner,cli}.py`, `installer/state/{lock,store}.py` e `installer/adapters/config/adoption.py`
- **DNS/TLS idempotentes (`MP-071`):** `installer/adapters/dns/reconciler.py` e `installer/adapters/tls/traefik.py`
- **Suítes determinísticas:** [test_mp069_preflight.py](tests/test_mp069_preflight.py), [test_mp070_plan_state_config.py](tests/test_mp070_plan_state_config.py) e [test_mp071_dns_tls.py](tests/test_mp071_dns_tls.py)

## Garantias de segurança

- **Somente leitura estrito:** `readOnly: true`, `mutatedHost: false` — nunca altera Docker, firewall, DNS, arquivos do host ou bancos.
- **Propriedade explícita:** apenas recursos com `com.imobos.managed=true` e domínio compatível são classificados como `imobos_owned`. Qualquer colisão de nome sem label gera falha bloqueante `AMBIGUOUS_OWNERSHIP`. Recursos de terceiros (`foreign`) são preservados sem adoção automática.
- **Zero vazamento de segredos:** chaves contendo `secret`, `token`, `password`, `passwd`, `api_key`, `apikey`, `private_key` ou `credential` são redigidas antes de gerar hash ou saída.
- **Cloudflare DNS (`ADR-022`):** usado apenas para registros DNS (`@`, `auth`, `studio`, `ads`, `dmflow`, `crm`, `oferta` em `imobos.win` com `DNS only`). A criação efetiva aguarda definição/compra da VPS de destino.

## Como executar na futura VPS Ubuntu 24.04 LTS

```bash
python3 -m installer.preflight.cli --live --domain imobos.win --target-ip <IPV4_DA_VPS>
```

## Como simular offline com fixture

```bash
python -m installer.preflight.cli --fixture <snapshot.json> --domain imobos.win --target-ip 203.0.113.10
```

Códigos de saída: `0` (`pass`/`warn`) e `2` (`fail` — bloqueia instalação até resolução).
