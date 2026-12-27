# Instalador único imobOS — Descoberta e pré-verificação (`MP-069`)

**Estado:** etapa **`MP-069`** implementada e validada offline (somente leitura, zero dependências externas, Python 3 stdlib).

- **Schemas:** [discovery-snapshot.schema.json](schemas/discovery-snapshot.schema.json) e [preflight-report.schema.json](schemas/preflight-report.schema.json)
- **Descoberta e propriedade:** `installer/discover/ownership.py` e `installer/discover/collector.py`
- **Pré-verificação e CLI:** `installer/preflight/checks.py` e `installer/preflight/cli.py`
- **Suíte determinística:** [test_mp069_preflight.py](tests/test_mp069_preflight.py)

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
