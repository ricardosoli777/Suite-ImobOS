"""Reconciliador DNS idempotente com preservação de registros externos (MP-071)."""

from __future__ import annotations

from copy import deepcopy
from typing import Any

from installer.plan.planner import MODULE_SUBDOMAINS, OFFICIAL_MODULES

PRESERVED_NON_WEB_TYPES = frozenset({"MX", "TXT", "CAA", "NS"})


def _fqdn(label: str, root_domain: str) -> str:
    root = root_domain.strip().lower().rstrip(".")
    clean = (label or "").strip().lower().rstrip(".")
    if clean in ("@", "", root):
        return root
    if clean.endswith(f".{root}"):
        return clean
    return f"{clean}.{root}"


def build_desired_dns_records(
    *,
    root_domain: str = "imobos.win",
    target_ipv4: str,
    target_ipv6: str | None = None,
    ipv6_verified: bool = False,
    modules: list[str] | tuple[str, ...] | None = None,
    include_www_redirect: bool = True,
) -> tuple[list[dict[str, Any]], list[str]]:
    """Monta a lista desejada de registros DNS sem expor módulos desativados.

    Registros `AAAA` só são incluídos quando `target_ipv6` é informado **e**
    `ipv6_verified=True`.
    """
    domain = root_domain.strip().lower().rstrip(".")
    selected = tuple(modules) if modules is not None else OFFICIAL_MODULES
    desired: list[dict[str, Any]] = []
    warnings: list[str] = []

    for mod in selected:
        sub = MODULE_SUBDOMAINS.get(mod)
        if not sub:
            continue
        fqdn = _fqdn(sub, domain)
        desired.append(
            {
                "name": fqdn,
                "type": "A",
                "value": target_ipv4.strip(),
                "proxied": False,
                "ttl": "auto",
                "managedBy": "imobos",
            }
        )
        if target_ipv6:
            if ipv6_verified:
                desired.append(
                    {
                        "name": fqdn,
                        "type": "AAAA",
                        "value": target_ipv6.strip(),
                        "proxied": False,
                        "ttl": "auto",
                        "managedBy": "imobos",
                    }
                )
            else:
                warnings.append(f"AAAA_IGNORED_UNVERIFIED:{fqdn}")

    if include_www_redirect:
        desired.append(
            {
                "name": _fqdn("www", domain),
                "type": "CNAME",
                "value": domain,
                "proxied": True,
                "ttl": "auto",
                "managedBy": "imobos",
            }
        )

    return desired, warnings


def reconcile_dns(
    existing_records: list[dict[str, Any]],
    desired_records: list[dict[str, Any]],
    *,
    mode: str = "cloudflare",
    token_valid: bool = True,
    owned_ids: set[str] | None = None,
) -> dict[str, Any]:
    """Reconcilia registros DNS de forma idempotente sem apagar registros alheios.

    - `mode="manual"`: gera instruções exatas em `pt-BR` sem exigir token.
    - `mode="cloudflare"`: valida token, lista antes de criar, bloqueia conflitos
      `CNAME` com `A`/`AAAA` e grava diário (`journal`) para rollback seguro.
    """
    if mode not in ("cloudflare", "manual"):
        raise ValueError(f"Modo DNS inválido: {mode}")

    current = [deepcopy(r) for r in existing_records]
    owned = set(owned_ids or set())

    if mode == "manual":
        instructions = [
            f"Criar/conferir {r['type']} {r['name']} -> {r['value']} (proxy={'ligado' if r['proxied'] else 'Somente DNS'}, TTL={r['ttl']})"
            for r in desired_records
        ]
        return {
            "status": "manual_instructions",
            "mode": "manual",
            "mutated": False,
            "created": [],
            "updated": [],
            "noop": [],
            "conflicts": [],
            "instructions": instructions,
            "resultingRecords": current,
            "journal": {"ownedRecordIds": sorted(owned), "previousOwnedValues": {}},
        }

    if not token_valid:
        return {
            "status": "fail",
            "mode": "cloudflare",
            "errorCode": "DNS_TOKEN_INVALID",
            "mutated": False,
            "created": [],
            "updated": [],
            "noop": [],
            "conflicts": [],
            "resultingRecords": current,
            "journal": {"ownedRecordIds": sorted(owned), "previousOwnedValues": {}},
        }

    # Indexar registros existentes por nome normalizado
    by_name: dict[str, list[dict[str, Any]]] = {}
    for rec in current:
        name = str(rec.get("name") or "").strip().lower().rstrip(".")
        by_name.setdefault(name, []).append(rec)

    created: list[dict[str, Any]] = []
    updated: list[dict[str, Any]] = []
    noop: list[dict[str, Any]] = []
    conflicts: list[dict[str, str]] = []
    previous_owned: dict[str, dict[str, Any]] = {}
    next_id_seq = 1

    def _new_id(name: str, rtype: str) -> str:
        nonlocal next_id_seq
        rid = f"imobos-{rtype.lower()}-{name}-{next_id_seq}"
        next_id_seq += 1
        return rid

    for want in desired_records:
        name = str(want["name"]).strip().lower().rstrip(".")
        wtype = str(want["type"]).upper()
        matches = by_name.get(name, [])

        # CNAME não coexiste com A/AAAA no mesmo nome
        if any(
            (str(m.get("type") or "").upper() == "CNAME" and wtype in ("A", "AAAA"))
            or (str(m.get("type") or "").upper() in ("A", "AAAA") and wtype == "CNAME")
            for m in matches
        ):
            conflicts.append({"code": "DNS_CNAME_CONFLICT", "name": name, "type": wtype})
            continue

        same_type = [m for m in matches if str(m.get("type") or "").upper() == wtype]
        if not same_type:
            rid = _new_id(name, wtype)
            new_rec = {
                "id": rid,
                "name": name,
                "type": wtype,
                "value": want["value"],
                "proxied": bool(want["proxied"]),
                "ttl": want.get("ttl", "auto"),
                "managedBy": "imobos",
            }
            current.append(new_rec)
            by_name.setdefault(name, []).append(new_rec)
            owned.add(rid)
            created.append(new_rec)
            continue

        target_rec = same_type[0]
        same_val = str(target_rec.get("value") or "") == str(want["value"])
        same_proxy = bool(target_rec.get("proxied", False)) == bool(want["proxied"])
        if same_val and same_proxy:
            noop.append({"id": target_rec.get("id", ""), "name": name, "type": wtype})
            continue

        rid = str(target_rec.get("id") or "")
        if rid in owned:
            previous_owned[rid] = deepcopy(target_rec)
            target_rec["value"] = want["value"]
            target_rec["proxied"] = bool(want["proxied"])
            updated.append(deepcopy(target_rec))
        else:
            conflicts.append({"code": "DNS_FOREIGN_VALUE_CONFLICT", "name": name, "type": wtype})

    status = "fail" if conflicts else "ok"
    return {
        "status": status,
        "mode": "cloudflare",
        "mutated": bool(created or updated),
        "created": created,
        "updated": updated,
        "noop": noop,
        "conflicts": conflicts,
        "resultingRecords": current,
        "journal": {
            "ownedRecordIds": sorted(owned),
            "previousOwnedValues": previous_owned,
        },
    }


def rollback_dns(current_records: list[dict[str, Any]], journal: dict[str, Any]) -> list[dict[str, Any]]:
    """Remove apenas registros criados e restaura apenas valores próprios anteriores.

    Registros alheios (incluindo MX/TXT/CAA/NS e CNAMEs externos) são sempre preservados.
    """
    owned_ids = set(journal.get("ownedRecordIds") or [])
    prev_vals = dict(journal.get("previousOwnedValues") or {})
    restored: list[dict[str, Any]] = []

    for rec in current_records:
        rid = str(rec.get("id") or "")
        if rid in prev_vals:
            restored.append(deepcopy(prev_vals[rid]))
        elif rid in owned_ids:
            # Registro criado pelo instalador: remover no rollback
            continue
        else:
            restored.append(deepcopy(rec))
    return restored
