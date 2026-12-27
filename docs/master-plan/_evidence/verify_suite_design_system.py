#!/usr/bin/env python3
"""Verificação transversal do Design System v0.2 aplicado na suíte completa (MP-057..MP-062)."""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DS = ROOT / "packages" / "design-system"
MP_DIR = ROOT / "docs" / "master-plan"
EXPECTED_TOKENS_SHA = "c60d13c5cca675b844ccebe99053d7c36d0171d7c4f6198939a672f68f7a96da"

TARGETS = [
    ("studio", "adapters/studio.css", "apps/studio/interface/publico/imobos-theme.css"),
    ("madison", "adapters/madison.css", "apps/madison/apps/web/app/imobos-theme.css"),
    ("dmflow", "adapters/dmflow.css", "apps/dmflow/frontend/app/imobos-theme.css"),
    ("klead", "adapters/klead.css", "apps/klead/dashboard/frontend/app/imobos-theme.css"),
    ("oferta-ativa", "adapters/oferta-ativa.css", "apps/oferta-ativa/frontend/styles/imobos-theme.css"),
    ("core", "adapters/core.css", "apps/core/app/imobos-theme.css"),
]


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def expected_synced_content(mod_id: str, adapter_rel: str, version: str, source_sha: str) -> str:
    tokens_css = (DS / "tokens.css").read_text(encoding="utf-8").replace("\r\n", "\n").strip()
    adapter_css = (DS / adapter_rel).read_text(encoding="utf-8").replace("\r\n", "\n").strip()
    banner = "\n".join(
        [
            "/*",
            f" * imobOS Design System — tema sincronizado para {mod_id}",
            f" * Versão canônica: {version}",
            f" * Fonte: packages/design-system/tokens.json (SHA-256: {source_sha})",
            " * Arquivo gerado por `node packages/design-system/scripts/sync-apps.mjs`. Não edite manualmente.",
            " */",
            "",
        ]
    )
    return f"{banner}\n{tokens_css}\n\n{adapter_css}\n"


def studio_loose_px_check() -> list[str]:
    pub = ROOT / "apps/studio/interface/publico"
    previa = re.compile(
        r"\.m-(padrao|cinetico|pixel|foto|livre|caderno|neon|noticia)\b"
        r"|\.leg-|\.tema-op \.mini|\.fonte-op \.aa|\.paleta \.amostra"
        r"|\.gr-contagem|\.gr-rec|\.logo::after|\.opcao \.forma|\.lx\b|\.rv-legenda-linha i"
    )
    soltos: list[str] = []
    txt = (pub / "imobos-theme.css").read_text(encoding="utf-8")
    cleaned = re.sub(r"/\*[\s\S]*?\*/", "", txt)
    for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", cleaned):
        sel, body = m.group(1), m.group(2)
        if previa.search(sel):
            continue
        for dm in re.finditer(r"(?:font-size|font|border(?:-[a-z]+)*-radius)\s*:[^;]+", body):
            decl = dm.group(0)
            rest = re.sub(r"\b(99px|0px|1px)\b", "", decl)
            rest = re.sub(r"line-height.*", "", rest)
            if re.search(r"[\d.]+px|[\d.]+rem|\b1\.[1-9]\d*em", rest):
                soltos.append(f"imobos-theme.css: {sel.strip()[-60:]} {{ {decl.strip()} }}")
    return soltos


def main() -> int:
    tokens_path = DS / "tokens.json"
    tokens_sha = sha256_file(tokens_path)
    tokens = json.loads(tokens_path.read_text(encoding="utf-8"))
    allowed_hexes = {
        v.lower()
        for grp in (tokens["theme"]["light"], tokens["theme"]["dark"], tokens["moduleAccent"])
        for v in grp.values()
    }

    checks: dict[str, bool] = {}
    synced_hashes: dict[str, str] = {}
    hidden_hexes: list[tuple[str, str]] = []

    checks["tokens_json_sha256_unchanged"] = tokens_sha == EXPECTED_TOKENS_SHA

    # 1. Paridade byte a byte dos 6 arquivos imobos-theme.css e ausência de hex oculto
    all_synced_ok = True
    for mod_id, adapter_rel, dest_rel in TARGETS:
        dest = ROOT / dest_rel
        if not dest.is_file():
            all_synced_ok = False
            continue
        actual = dest.read_text(encoding="utf-8")
        expected = expected_synced_content(mod_id, adapter_rel, str(tokens["version"]), tokens_sha)
        if actual != expected:
            all_synced_ok = False
        synced_hashes[dest_rel] = sha256_file(dest)
        for hx in re.findall(r"#[0-9a-fA-F]{3,8}\b", actual):
            if hx.lower() not in allowed_hexes:
                hidden_hexes.append((dest_rel, hx))
    checks["all_6_synced_themes_exact_match"] = all_synced_ok
    checks["no_hidden_hex_in_synced_themes"] = len(hidden_hexes) == 0

    # 2. Presença dos atributos data-imobos-adapter e imports/links nos 6 apps
    wiring = {
        "studio": (
            'data-imobos-adapter="studio"' in (ROOT / "apps/studio/interface/publico/index.html").read_text(encoding="utf-8")
            and '<link rel="stylesheet" href="/imobos-theme.css">' in (ROOT / "apps/studio/interface/publico/index.html").read_text(encoding="utf-8")
            and "<title>imobOS Studio</title>" in (ROOT / "apps/studio/interface/publico/index.html").read_text(encoding="utf-8")
        ),
        "madison": (
            'data-imobos-adapter="madison"' in (ROOT / "apps/madison/apps/web/app/layout.tsx").read_text(encoding="utf-8")
            and "@import './imobos-theme.css';" in (ROOT / "apps/madison/apps/web/app/globals.css").read_text(encoding="utf-8")
        ),
        "dmflow": (
            'data-imobos-adapter="dmflow"' in (ROOT / "apps/dmflow/frontend/app/layout.tsx").read_text(encoding="utf-8")
            and '@import "./imobos-theme.css";' in (ROOT / "apps/dmflow/frontend/app/globals.css").read_text(encoding="utf-8")
        ),
        "klead": (
            'data-imobos-adapter="klead"' in (ROOT / "apps/klead/dashboard/frontend/app/layout.tsx").read_text(encoding="utf-8")
            and '@import "./imobos-theme.css";' in (ROOT / "apps/klead/dashboard/frontend/app/globals.css").read_text(encoding="utf-8")
            and "--color-wz-bg:            var(--wz-bg);" in (ROOT / "apps/klead/dashboard/frontend/app/globals.css").read_text(encoding="utf-8")
        ),
        "oferta-ativa": (
            'data-imobos-adapter="oferta-ativa"' in (ROOT / "apps/oferta-ativa/frontend/index.html").read_text(encoding="utf-8")
            and 'styles/imobos-theme.css?v=1' in (ROOT / "apps/oferta-ativa/frontend/index.html").read_text(encoding="utf-8")
            and 'data-imobos-adapter="oferta-ativa"' in (ROOT / "apps/oferta-ativa/frontend/atendimento.html").read_text(encoding="utf-8")
            and 'styles/imobos-theme.css?v=1' in (ROOT / "apps/oferta-ativa/frontend/atendimento.html").read_text(encoding="utf-8")
        ),
        "core": (
            'data-imobos-adapter="core"' in (ROOT / "apps/core/app/layout.tsx").read_text(encoding="utf-8")
            and '@import "./imobos-theme.css";' in (ROOT / "apps/core/app/globals.css").read_text(encoding="utf-8")
        ),
    }
    checks["all_6_apps_wired_opt_in"] = all(wiring.values())

    # 3. Regra de aparencia.test.mjs do Studio
    studio_loose = studio_loose_px_check()
    checks["studio_no_loose_font_or_radius_px"] = len(studio_loose) == 0

    # 4. Arquivos temporários proibidos dentro de apps/
    forbidden_dirs = []
    for p in (ROOT / "apps").rglob("*"):
        if p.is_dir() and p.name in {"node_modules", ".next", "__pycache__", ".pytest_cache"}:
            forbidden_dirs.append(str(p.relative_to(ROOT)))
    checks["apps_clean_no_build_or_dep_artifacts"] = len(forbidden_dirs) == 0

    # 5. Integridade dos 3.505 originais e 17 artefatos aprovados
    base = json.loads((ROOT / "docs/fase-001/evidencias/baseline-files.json").read_text(encoding="utf-8"))
    orig_entries = base if isinstance(base, list) else base.get("files", [])
    orig_ok = sum(
        1
        for e in orig_entries
        if (ROOT / (e.get("path") or e.get("relativePath") or e.get("file"))).is_file()
        and sha256_file(ROOT / (e.get("path") or e.get("relativePath") or e.get("file"))) == e.get("sha256")
    )
    checks["originals_3505_intact"] = orig_ok == 3505 and len(orig_entries) == 3505

    manifest = json.loads((MP_DIR / "_evidence/artifact-sha256.json").read_text(encoding="utf-8"))
    man_ok = 0
    man_total = 0
    for sec in ("artifacts", "evidence"):
        for e in manifest[sec]:
            man_total += 1
            p = MP_DIR / e["path"]
            if p.is_file() and sha256_file(p) == e["sha256"]:
                man_ok += 1
    checks["approved_manifest_17_intact"] = man_ok == 17 and man_total == 17

    result = {
        "schemaVersion": "1.0.0",
        "tasks": ["MP-057", "MP-058", "MP-059", "MP-060", "MP-061", "MP-062"],
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "tokensVersion": tokens["version"],
        "tokensSha256": tokens_sha,
        "wiring": wiring,
        "syncedThemeHashes": synced_hashes,
        "hiddenHexColors": hidden_hexes,
        "studioLooseFontOrRadius": studio_loose,
        "forbiddenDirsInApps": forbidden_dirs,
        "originalsIntact": f"{orig_ok}/{len(orig_entries)}",
        "approvedManifestIntact": f"{man_ok}/{man_total}",
        "checksPassed": sum(1 for v in checks.values() if v),
        "checksTotal": len(checks),
        "checks": checks,
    }

    out = MP_DIR / "_evidence/mp-057-062-verification.json"
    out.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"SUITE-DS | checks={result['checksPassed']}/{result['checksTotal']} "
        f"| wiring={all(wiring.values())} "
        f"| hidden_hex={len(hidden_hexes)} "
        f"| studio_loose={len(studio_loose)} "
        f"| forbidden_dirs={len(forbidden_dirs)} "
        f"| originals={result['originalsIntact']} "
        f"| manifest={result['approvedManifestIntact']}"
    )
    for k, v in checks.items():
        if not v:
            print(f"  FAIL: {k}")
    for k, v in wiring.items():
        if not v:
            print(f"  WIRING_FAIL: {k}")
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
