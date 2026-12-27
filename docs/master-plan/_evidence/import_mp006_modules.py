"""Importação controlada dos cinco módulos autorizados (MP-006).

Executa em branch Git isolada (`feat/mp-006-import-apps`), criando 1 commit
revisável por módulo com os trailers obrigatórios de proveniência definidos
em third-party/provenance/import-map.json.

Preserva 100% intactas as cinco pastas originais no workspace local.
"""
from __future__ import annotations

import fnmatch
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
IMPORT_MAP_PATH = ROOT / "third-party/provenance/import-map.json"
BASELINE_PATH = ROOT / "docs/fase-001/evidencias/baseline-files.json"
MP003_PATH = ROOT / "docs/master-plan/_evidence/mp-003-provenance.json"
EXPECTED_BRANCH = "feat/mp-006-import-apps"
EXPECTED_COUNTS = {
    "studio": (291, 0),
    "madison": (2580, 1),
    "dmflow": (320, 0),
    "klead": (220, 3),
    "oferta-ativa": (87, 3),
}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def matches_pattern(rel_path: str, pattern: str) -> bool:
    norm_path = rel_path.replace("\\", "/")
    norm_pat = pattern.replace("\\", "/")
    if norm_pat.endswith("/**"):
        prefix = norm_pat[:-3]
        if "*" in prefix:
            return fnmatch.fnmatchcase(norm_path, prefix + "/*") or fnmatch.fnmatchcase(norm_path, prefix + "/**")
        return norm_path == prefix or norm_path.startswith(prefix + "/")
    if "/*/" in norm_pat or norm_pat.endswith("/*"):
        return fnmatch.fnmatchcase(norm_path, norm_pat)
    if any(ch in norm_pat for ch in ("*", "?", "[")):
        return fnmatch.fnmatchcase(norm_path, norm_pat)
    return norm_path == norm_pat


def git(*args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", "-C", str(ROOT), *args],
        check=check,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )


def main() -> int:
    branch = git("rev-parse", "--abbrev-ref", "HEAD").stdout.strip()
    assert branch == EXPECTED_BRANCH, f"Branch esperada '{EXPECTED_BRANCH}', obtida '{branch}'"

    import_map = json.loads(IMPORT_MAP_PATH.read_text("utf-8"))
    baseline = json.loads(BASELINE_PATH.read_text("utf-8-sig"))["files"]
    mp003 = json.loads(MP003_PATH.read_text("utf-8"))
    mp003_by_id = {m["module"]: m for m in mp003["modules"]}

    # Validar integridade dos 3.505 arquivos originais antes de copiar qualquer byte
    assert len(baseline) == 3505, f"Baseline esperada=3505, obtida={len(baseline)}"
    for item in baseline:
        src = ROOT / item["path"]
        assert src.exists(), f"Original ausente: {item['path']}"
        assert sha256_bytes(src.read_bytes()) == item["sha256"], f"Original alterado: {item['path']}"
    print("PRECHECK OK: 3505/3505 originais verificados", flush=True)

    # Validar que apenas módulos ainda não commitados tenham destino vazio
    main_sha = git("rev-parse", "main").stdout.strip()
    imported_targets = [t for t in import_map["targets"] if t["kind"] == "imported-module"]
    existing_commits: dict[str, str] = {}
    for t in imported_targets:
        mid = t["id"]
        subject = f"feat(mp-006): importar modulo {mid} em {t['destination']}"
        log_out = git("log", f"{main_sha}..HEAD", "--format=%H", "--grep", f"^{subject}$").stdout.strip()
        if log_out:
            existing_commits[mid] = log_out.splitlines()[0]
            continue
        dest_dir = ROOT / t["destination"]
        if dest_dir.exists():
            existing = list(dest_dir.rglob("*"))
            assert not existing, f"Destino não está vazio: {t['destination']} ({len(existing)} itens)"

    summary = []
    for t in imported_targets:
        mid = t["id"]
        expected_imp, expected_exc = EXPECTED_COUNTS[mid]
        bundle_name = mp003_by_id[mid]["bundle"]
        if mid in existing_commits:
            commit_sha = existing_commits[mid]
            summary.append((mid, commit_sha[:12], expected_imp, expected_exc, bundle_name))
            print(
                f"SKIP OK (já commitado) | {mid} | {commit_sha[:12]} | "
                f"importados={expected_imp} | excluidos={expected_exc} | "
                f"bundle={bundle_name}",
                flush=True,
            )
            continue
        src_prefix = t["sourcePath"].replace("\\", "/") + "/"
        dest_root = ROOT / t["destination"]
        excl_patterns = t.get("excludeFromPublicSelection", [])

        module_items = [item for item in baseline if item["path"].replace("\\", "/").startswith(src_prefix)]
        assert len(module_items) == t["expectedFileCount"], (
            f"{mid}: total baseline {len(module_items)} != esperado {t['expectedFileCount']}"
        )

        imported_rels: set[str] = set()
        excluded_rels: list[str] = []

        for item in module_items:
            src_rel = item["path"].replace("\\", "/")
            inner_rel = src_rel[len(src_prefix):]
            if any(matches_pattern(inner_rel, pat) for pat in excl_patterns):
                excluded_rels.append(inner_rel)
                continue

            raw = (ROOT / src_rel).read_bytes()
            assert sha256_bytes(raw) == item["sha256"], f"SHA divergente na leitura: {src_rel}"
            dst = dest_root / inner_rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            with dst.open("xb") as fh:
                fh.write(raw)
            assert sha256_bytes(dst.read_bytes()) == item["sha256"], f"SHA divergente na escrita: {dst}"
            imported_rels.add(inner_rel)

        assert len(imported_rels) == expected_imp, f"{mid}: importados {len(imported_rels)} != {expected_imp}"
        assert len(excluded_rels) == expected_exc, f"{mid}: excluidos {len(excluded_rels)} != {expected_exc}"

        # Garantir preserveFiles e preserveGlobs presentes no destino importado
        required = list(t.get("preserveFiles", []))
        for glob_pat in t.get("preserveGlobs", []):
            matched_glob = sorted(p for p in imported_rels if matches_pattern(p, glob_pat))
            assert matched_glob, f"{mid}: preserveGlob sem correspondência: {glob_pat}"
            required.extend(matched_glob)
        missing_req = [rf for rf in sorted(set(required)) if rf not in imported_rels]
        assert not missing_req, f"{mid}: preserveFiles ausentes após importação: {missing_req}"

        # Stage e conferir contagem exata
        git("add", "--", t["destination"])
        staged_raw = git("diff", "--cached", "--name-only", "-z").stdout
        staged = [p for p in staged_raw.split("\0") if p]
        assert len(staged) == expected_imp, (
            f"{mid}: staged {len(staged)} != esperado {expected_imp} "
            f"(exemplos extras/faltantes podem indicar regra de .gitignore)"
        )

        # Confirmar nenhum arquivo de fora de apps/<id> foi staged
        outside = [p for p in staged if not p.startswith(t["destination"] + "/")]
        assert not outside, f"{mid}: arquivos fora do destino staged: {outside[:5]}"

        bundle_name = mp003_by_id[mid]["bundle"]
        commit_msg = (
            f"feat(mp-006): importar modulo {mid} em {t['destination']}\n\n"
            f"Importacao controlada do modulo {mid} como unidade independente no monorepo\n"
            f"imobOS conforme third-party/provenance/import-map.json e docs/monorepo.md.\n"
            f"Pastas originais preservadas intactas; exclusoes da selecao publica aplicadas.\n\n"
            f"Source-Repo: {t['originRepo']}\n"
            f"Source-Commit: {t['sourceCommit']}\n"
            f"Source-Tree: {t['sourceTree']}\n"
            f"Source-License: {t['license']}\n"
            f"Provenance-Bundle: {bundle_name}\n"
            f"Import-Scope: {len(imported_rels)} arquivos importados, {len(excluded_rels)} excluidos da selecao publica\n"
        )
        git("commit", "-m", commit_msg)
        commit_sha = git("rev-parse", "HEAD").stdout.strip()
        summary.append((mid, commit_sha[:12], len(imported_rels), len(excluded_rels), bundle_name))
        print(
            f"COMMIT OK | {mid} | {commit_sha[:12]} | "
            f"importados={len(imported_rels)} | excluidos={len(excluded_rels)} | "
            f"bundle={bundle_name}",
            flush=True,
        )

    total_imp = sum(x[2] for x in summary)
    total_exc = sum(x[3] for x in summary)
    print(f"MP-006 IMPORT OK | modulos={len(summary)} | importados={total_imp} | excluidos={total_exc}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
