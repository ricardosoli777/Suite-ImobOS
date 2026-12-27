# MP-070 — Plano aprovado, trava, estado privado e adoção de configuração

**Executada e validada offline (sem Docker, zero dependências externas, Python 3 stdlib).** Constrói a segunda camada do instalador único imobOS em [installer/](../../installer/README.md), garantindo aprovação vinculada ao `planHash`, proteção contra concorrência, retomada segura e adoção não destrutiva de `.env`.

- **Planejador e CLI:** `installer/plan/{__init__,planner,cli}.py`
- **Trava e estado privado:** `installer/state/{__init__,lock,store}.py`
- **Adoção de `.env` e templates `*_FILE`:** `installer/adapters/config/{__init__,adoption}.py`
- **Guia para novos usuários:** [docs/guia-instalacao-novos-usuarios.md](../guia-instalacao-novos-usuarios.md)
- **Suíte determinística:** [test_mp070_plan_state_config.py](../../installer/tests/test_mp070_plan_state_config.py)
- **Evidência estruturada:** [mp-070-verification.json](_evidence/mp-070-verification.json)

## 1. Garantias implementadas

- **Plano determinístico e aprovação (`planHash`):** bloqueia quando `preflight` retorna `fail`, fixa as `16` imagens do manifesto `MP-007`, inclui os `7` registros `A` (`DNS only`) + `CNAME www -> imobos.win` (`Com proxy`, redirect `301`), e invalida automaticamente a aprovação se domínio, IP, módulos ou digests mudarem (`PLAN_HASH_MISMATCH` / `PLAN_TAMPERED`).
- **Trava contra concorrência:** `InstallerLock` usa criação atômica `O_CREAT | O_EXCL` com liberação garantida ao final da operação.
- **Estado privado e retomada:** `StateStore` grava `state.json` de forma atômica (`tmp` + `os.replace`, `0o600` em POSIX), redige segredos recursivamente e bloqueia retomada quando o `planHash` diverge (`PLAN_HASH_CHANGED_REPLAN_REQUIRED`).
- **Adoção não destrutiva de `.env`:** `adopt_module_env` nunca modifica o `.env` original, preserva chaves criptográficas/sessão (`DASHBOARD_SECRET`, `JWT_SECRET`, `SESSION_SECRET`, `BETTER_AUTH_SECRET`, etc.), mapeia `GMAIL_*`, marca `RESEND_API_KEY` (DMFlow) como `legacy_archived_unused`, detecta conflitos sem sobrescrever e gera templates `*_FILE` sem valores reais.

## 2. Resultado dos testes e integridade

- `test_mp070_plan_state_config.py`: **`10/10` cenários aprovados** (incluindo regressão **`MP-069` `10/10`** e CLI real).
- Integridade: **`3.505/3.505` originais**, **`17/17` artefatos aprovados**, `apps/` intocado.

## 3. Reversão e próximos passos

- **Reversão:** módulo isolado em `installer/`, sem alterar código dos aplicativos nem bancos; reverter o commit restaura o estado anterior.
- **Próximo passo recomendado sem Docker:** **`MP-071`** (adaptador DNS/TLS idempotente) ou **`MP-087`–`MP-090`** (adoção do catálogo dinâmico de IA nos módulos).
