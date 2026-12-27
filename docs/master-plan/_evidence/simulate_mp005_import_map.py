"""Simulação e validação determinística do mapa de importação (MP-005).

Somente-leitura sobre as cinco árvores originais, .local-provenance/ e artefatos
do plano aprovado. Grava o resultado consolidado em:
  docs/master-plan/_evidence/mp-005-simulation.json
"""
from __future__ import annotations

import fnmatch
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[3]
EVIDENCE = ROOT / "docs/master-plan/_evidence"
IMPORT_MAP_PATH = ROOT / "third-party/provenance/import-map.json"
BASELINE_PATH = ROOT / "docs/fase-001/evidencias/baseline-files.json"
MP003_PATH = EVIDENCE / "mp-003-provenance.json"
OFFICIAL_PATH = EVIDENCE / "official-source.json"
SENSITIVE_PATH = ROOT / "docs/fase-001/evidencias/sensitive-candidate-locations.json"
ARTIFACT_MANIFEST_PATH = EVIDENCE / "artifact-sha256.json"
OUTPUT_PATH = EVIDENCE / "mp-005-simulation.json"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def matches_pattern(rel_path: str, pattern: str) -> bool:
    """Casa caminhos POSIX contra padrões exatos ou globs com **."""
    norm_path = rel_path.replace("\\", "/")
    norm_pat = pattern.replace("\\", "/")
    if norm_pat.endswith("/**"):
        prefix = norm_pat[:-3]
        if "*" in prefix:
            # Ex.: apps/*/app/opengraph-image.png ou prefixo com wildcard
            return fnmatch.fnmatchcase(norm_path, prefix + "/*") or fnmatch.fnmatchcase(norm_path, prefix + "/**")
        return norm_path == prefix or norm_path.startswith(prefix + "/")
    if "/*/" in norm_pat:
        return fnmatch.fnmatchcase(norm_path, norm_pat)
    if norm_pat.endswith("/*"):
        return fnmatch.fnmatchcase(norm_path, norm_pat)
    if any(ch in norm_pat for ch in ("*", "?", "[")):
        return fnmatch.fnmatchcase(norm_path, norm_pat)
    return norm_path == norm_pat


def violates_global_exclusion(rel_path: str, global_exclusions: list[str]) -> str | None:
    """Verifica se um arquivo viola exclusões globais (respeitando negações !)."""
    posix = PurePosixPath(rel_path.replace("\\", "/"))
    name = posix.name
    parts = posix.parts

    matched_rule: str | None = None
    for rule in global_exclusions:
        if rule.startswith("!"):
            neg = rule[1:]
            if name == neg or fnmatch.fnmatchcase(name, neg) or matches_pattern(rel_path, neg):
                return None
            continue
        if rule.startswith("/") and rule.endswith("/"):
            root_dir = rule.strip("/")
            if len(parts) > 1 and parts[0] == root_dir:
                matched_rule = rule
        elif rule.endswith("/"):
            dir_name = rule[:-1]
            if dir_name in parts[:-1]:
                matched_rule = rule
        elif rule == ".env.*":
            if name.startswith(".env."):
                matched_rule = rule
        elif fnmatch.fnmatchcase(name, rule) or fnmatch.fnmatchcase(rel_path, rule):
            matched_rule = rule
    return matched_rule


def main() -> int:
    import_map = json.loads(IMPORT_MAP_PATH.read_text("utf-8"))
    baseline = json.loads(BASELINE_PATH.read_text("utf-8-sig"))["files"]
    mp003 = json.loads(MP003_PATH.read_text("utf-8"))
    official = json.loads(OFFICIAL_PATH.read_text("utf-8"))
    sensitive = json.loads(SENSITIVE_PATH.read_text("utf-8"))
    artifact_manifest = json.loads(ARTIFACT_MANIFEST_PATH.read_text("utf-8"))

    # 1. Integridade do manifesto aprovado (MP-1.1-pt-BR)
    approved_checks = []
    mp_dir = ROOT / "docs/master-plan"
    for entry in artifact_manifest["artifacts"] + artifact_manifest["evidence"]:
        p = mp_dir / entry["path"]
        exists = p.exists()
        actual = sha256_file(p) if exists else None
        ok = exists and actual == entry["sha256"] and p.stat().st_size == entry["bytes"]
        approved_checks.append({"path": entry["path"], "ok": ok})
    approved_manifest_intact = all(c["ok"] for c in approved_checks)
    assert approved_manifest_intact, f"Manifesto aprovado violado: {[c for c in approved_checks if not c['ok']]}"

    # 2. Integridade dos 3.505 arquivos da baseline original
    assert len(baseline) == 3505, f"Baseline esperada=3505, obtida={len(baseline)}"
    baseline_mismatches = []
    for item in baseline:
        p = ROOT / item["path"]
        if not p.exists() or sha256_file(p) != item["sha256"]:
            baseline_mismatches.append(item["path"])
    baseline_ok = len(baseline) - len(baseline_mismatches)
    assert not baseline_mismatches, f"Baseline divergente em {len(baseline_mismatches)} arquivo(s): {baseline_mismatches[:5]}"

    # 3. Verificação dos placeholders oficiais (apps/*/README.md) e fundação DS
    official_by_path = {f["path"]: f for f in official["files"]}
    official_readmes = sorted(p for p in official_by_path if p.startswith("apps/") and p.endswith("/README.md"))
    policy_placeholders = {p["path"]: p for p in import_map["readmeCollisionPolicy"]["officialPlaceholders"]}
    assert set(official_readmes) == set(policy_placeholders.keys()), (
        f"Placeholders divergentes: {official_readmes} vs {sorted(policy_placeholders.keys())}"
    )
    for path, meta in policy_placeholders.items():
        assert official_by_path[path]["sha"] == meta["officialSha"], f"SHA divergente em {path}"

    ds_target = next(t for t in import_map["targets"] if t["id"] == "design-system")
    for f in ds_target["officialFiles"]:
        assert official_by_path[f["path"]]["sha"] == f["sha"], f"SHA DS divergente em {f['path']}"

    # 4. Projeção e classificação dos 3.505 arquivos
    imported_targets = [t for t in import_map["targets"] if t["kind"] == "imported-module"]
    target_prefixes = [(t["sourcePath"].replace("\\", "/") + "/", t) for t in imported_targets]
    global_exclusions = import_map["globalExclusions"]

    projected_destinations: dict[str, str] = {}
    orphans: list[str] = []
    collisions: list[dict[str, str]] = []
    global_violations: list[dict[str, str]] = []
    module_stats: dict[str, dict] = {}
    module_files_seen: dict[str, set[str]] = {t["id"]: set() for t in imported_targets}
    module_classified: dict[str, dict[str, str]] = {t["id"]: {} for t in imported_targets}

    for t in imported_targets:
        module_stats[t["id"]] = {
            "destination": t["destination"],
            "sourcePath": t["sourcePath"],
            "expectedFileCount": t["expectedFileCount"],
            "actualFileCount": 0,
            "incluirPadrao": 0,
            "revisarAntesPublicacao": 0,
            "excluirSelecaoPublica": 0,
            "excludedFiles": [],
            "reviewFiles": [],
            "preserveFilesVerified": 0,
            "preserveFilesTotal": 0,
            "preserveFilesMissing": [],
            "preserveFilesNotIncluded": [],
        }

    for item in baseline:
        src_rel = item["path"].replace("\\", "/")
        matched = None
        for prefix, target in target_prefixes:
            if src_rel.startswith(prefix):
                matched = (target, src_rel[len(prefix):])
                break
        if matched is None:
            orphans.append(src_rel)
            continue

        target, inner_rel = matched
        mid = target["id"]
        dest_rel = f"{target['destination']}/{inner_rel}"
        if dest_rel in projected_destinations:
            collisions.append({"destination": dest_rel, "first": projected_destinations[dest_rel], "second": src_rel})
        else:
            projected_destinations[dest_rel] = src_rel

        module_files_seen[mid].add(inner_rel)
        stats = module_stats[mid]
        stats["actualFileCount"] += 1

        # Classificação exclusiva (ordem de precedência: excluir > revisar > incluir)
        excl_match = any(matches_pattern(inner_rel, pat) for pat in target.get("excludeFromPublicSelection", []))
        rev_match = any(matches_pattern(inner_rel, pat) for pat in target.get("reviewBeforePublicRelease", []))

        if excl_match:
            cls = "excluir-selecao-publica"
            stats["excluirSelecaoPublica"] += 1
            stats["excludedFiles"].append(inner_rel)
        elif rev_match:
            cls = "revisar-antes-publicacao"
            stats["revisarAntesPublicacao"] += 1
            stats["reviewFiles"].append(inner_rel)
        else:
            cls = "incluir-padrao"
            stats["incluirPadrao"] += 1

        module_classified[mid][inner_rel] = cls

        if cls != "excluir-selecao-publica":
            rule = violates_global_exclusion(inner_rel, global_exclusions)
            if rule is not None:
                global_violations.append({"module": mid, "path": inner_rel, "rule": rule})

    assert not orphans, f"Arquivos órfãos: {orphans[:5]}"
    assert not collisions, f"Colisões de destino: {collisions[:5]}"
    assert not global_violations, f"Violações de exclusão global: {global_violations[:5]}"

    # 5. Validar contagens, padrões de exclusão e preserveFiles / preserveGlobs
    for t in imported_targets:
        mid = t["id"]
        stats = module_stats[mid]
        seen = module_files_seen[mid]
        assert stats["actualFileCount"] == t["expectedFileCount"], (
            f"{mid}: esperado {t['expectedFileCount']}, obtido {stats['actualFileCount']}"
        )
        # Todo padrão explícito de exclusão deve casar pelo menos 1 arquivo real
        for pat in t.get("excludeFromPublicSelection", []):
            assert any(matches_pattern(p, pat) for p in seen), f"{mid}: exclusão sem arquivo correspondente: {pat}"

        required = list(t.get("preserveFiles", []))
        for glob_pat in t.get("preserveGlobs", []):
            matched_glob = sorted(p for p in seen if matches_pattern(p, glob_pat))
            assert matched_glob, f"{mid}: preserveGlob sem correspondência: {glob_pat}"
            required.extend(matched_glob)

        required_unique = sorted(set(required))
        stats["preserveFilesTotal"] = len(required_unique)
        for rf in required_unique:
            if rf not in seen:
                stats["preserveFilesMissing"].append(rf)
            elif module_classified[mid][rf] == "excluir-selecao-publica":
                stats["preserveFilesNotIncluded"].append(rf)
            else:
                stats["preserveFilesVerified"] += 1
        assert not stats["preserveFilesMissing"], f"{mid}: preserveFiles ausentes: {stats['preserveFilesMissing']}"
        assert not stats["preserveFilesNotIncluded"], f"{mid}: preserveFiles excluídos: {stats['preserveFilesNotIncluded']}"
        stats["excludedFiles"].sort()
        stats["reviewFiles"].sort()

    # 6. Conferir bundles em .local-provenance/
    prov_dir = ROOT / ".local-provenance"
    mp003_bundles = {m["bundle"]: m["bundleSha256"] for m in mp003["modules"]}
    bundle_checks = []
    for b in import_map["historyPolicy"]["bundles"]:
        bp = prov_dir / b["file"]
        assert bp.exists(), f"Bundle ausente: {bp}"
        actual_sha = sha256_file(bp)
        actual_size = bp.stat().st_size
        assert actual_sha == b["sha256"], f"Bundle SHA divergente em {b['file']}"
        if b["file"] in mp003_bundles:
            assert actual_sha == mp003_bundles[b["file"]], f"Bundle SHA diverge da MP-003 em {b['file']}"
        if "bytes" in b:
            assert actual_size == b["bytes"], f"Bundle bytes divergente em {b['file']}"
        if "withheldObjectsFile" in b:
            wf = prov_dir / b["withheldObjectsFile"]
            assert wf.exists(), f"Arquivo withheld ausente: {wf}"
            withheld_data = json.loads(wf.read_text("utf-8"))
            assert len(withheld_data) == b["withheldObjectsCount"], (
                f"Contagem withheld divergente em {b['withheldObjectsFile']}: "
                f"{len(withheld_data)} vs {b['withheldObjectsCount']}"
            )
        bundle_checks.append({
            "module": b["module"],
            "file": b["file"],
            "scope": b["scope"],
            "bytes": actual_size,
            "sha256": actual_sha,
            "verified": True,
        })

    totals = {
        "totalMapped": sum(s["actualFileCount"] for s in module_stats.values()),
        "incluirPadrao": sum(s["incluirPadrao"] for s in module_stats.values()),
        "revisarAntesPublicacao": sum(s["revisarAntesPublicacao"] for s in module_stats.values()),
        "excluirSelecaoPublica": sum(s["excluirSelecaoPublica"] for s in module_stats.values()),
    }
    assert totals["totalMapped"] == 3505
    assert totals["incluirPadrao"] + totals["revisarAntesPublicacao"] + totals["excluirSelecaoPublica"] == 3505

    output = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-005",
        "executedAt": datetime.now(timezone.utc).isoformat(),
        "readOnlyOnSources": True,
        "baselineOk": baseline_ok,
        "baselineTotal": len(baseline),
        "approvedManifestIntact": approved_manifest_intact,
        "approvedArtifactsChecked": len(approved_checks),
        "officialReadmePlaceholdersReconciled": len(official_readmes),
        "sensitiveCandidatesTracked": len(sensitive["candidates"]),
        "orphans": len(orphans),
        "collisions": len(collisions),
        "globalExclusionViolations": len(global_violations),
        "totals": totals,
        "modules": module_stats,
        "bundles": bundle_checks,
    }

    OUTPUT_PATH.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-005 OK | baseline_ok={baseline_ok}/{len(baseline)} | "
        f"collisions={len(collisions)} | orphans={len(orphans)} | "
        f"global_violations={len(global_violations)} | "
        f"approved_manifest_intact={approved_manifest_intact} | "
        f"bundles={len(bundle_checks)}/{len(bundle_checks)}"
    )
    print(
        f"TOTAIS | mapped={totals['totalMapped']} | "
        f"incluir_padrao={totals['incluirPadrao']} | "
        f"revisar={totals['revisarAntesPublicacao']} | "
        f"excluir={totals['excluirSelecaoPublica']}"
    )
    for mid, s in module_stats.items():
        print(
            f"  - {mid}: total={s['actualFileCount']} | "
            f"incluir={s['incluirPadrao']} | "
            f"revisar={s['revisarAntesPublicacao']} | "
            f"excluir={s['excluirSelecaoPublica']} | "
            f"preserve={s['preserveFilesVerified']}/{s['preserveFilesTotal']}"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
