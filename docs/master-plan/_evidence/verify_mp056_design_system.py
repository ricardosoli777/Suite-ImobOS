#!/usr/bin/env python3
"""Verificação automatizada e auditoria WCAG 2.2 AA da tarefa MP-056 (Design System v0.2)."""

from __future__ import annotations

import colorsys
import hashlib
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DS = ROOT / "packages" / "design-system"
MP_DIR = ROOT / "docs" / "master-plan"
EXPECTED_TOKENS_SHA = "c60d13c5cca675b844ccebe99053d7c36d0171d7c4f6198939a672f68f7a96da"
EXPECTED_NAV_ORDER = [
    "overview",
    "studio",
    "ads",
    "dmflow",
    "klead",
    "oferta-ativa",
    "connections",
    "settings",
]
EXPECTED_NAV_LABELS = [
    "Visão geral",
    "Conteúdo",
    "Anúncios",
    "Automação",
    "CRM",
    "Prospecção",
    "Conexões",
    "Configurações",
]
GENERATED_FILES = [
    "tokens.css",
    "metadata.json",
    "navigation.js",
    "navigation.d.ts",
    "adapters/core.css",
    "adapters/klead.css",
    "adapters/dmflow.css",
    "adapters/madison.css",
    "adapters/studio.css",
    "adapters/oferta-ativa.css",
]


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def rel_luminance(hex_color: str) -> float:
    def ch(v: int) -> float:
        c = v / 255.0
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = hex_to_rgb(hex_color)
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast_ratio(fg: str, bg: str) -> float:
    l1 = rel_luminance(fg)
    l2 = rel_luminance(bg)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def hsl_triplet_to_rgb(triplet: str) -> tuple[int, int, int]:
    parts = triplet.strip().split()
    h = float(parts[0]) / 360.0
    s = float(parts[1].rstrip("%")) / 100.0
    l = float(parts[2].rstrip("%")) / 100.0
    r, g, b = colorsys.hls_to_rgb(h, l, s)
    return (round(r * 255), round(g * 255), round(b * 255))


def main() -> int:
    tokens_path = DS / "tokens.json"
    tokens_sha = sha256_file(tokens_path)
    tokens = json.loads(tokens_path.read_text(encoding="utf-8"))
    metadata = json.loads((DS / "metadata.json").read_text(encoding="utf-8"))

    allowed_hexes = {
        v.lower()
        for group in (tokens["theme"]["light"], tokens["theme"]["dark"], tokens["moduleAccent"])
        for v in group.values()
    }

    checks: dict[str, bool] = {}

    # 1. Hash canônico de tokens.json
    checks["tokens_json_sha256_unchanged"] = tokens_sha == EXPECTED_TOKENS_SHA

    # 2. Idempotência do gerador
    before = {rel: sha256_file(DS / rel) for rel in GENERATED_FILES}
    proc = subprocess.run(
        ["node", str(DS / "scripts" / "build-tokens.mjs")],
        capture_output=True,
        text=True,
        check=True,
    )
    after = {rel: sha256_file(DS / rel) for rel in GENERATED_FILES}
    checks["build_tokens_idempotent"] = proc.returncode == 0 and before == after

    # 3. Cabeçalhos de versão e hash em arquivos gerados de código
    code_generated = [f for f in GENERATED_FILES if f.endswith((".css", ".js", ".ts"))]
    checks["generated_headers_include_version_and_hash"] = all(
        (f"Versão canônica: {tokens['version']}" in (DS / f).read_text(encoding="utf-8"))
        and (tokens_sha in (DS / f).read_text(encoding="utf-8"))
        for f in code_generated
    )

    # 4. Nenhuma cor hexadecimal oculta nos CSS gerados
    css_files = [f for f in GENERATED_FILES if f.endswith(".css")]
    hidden_hexes: list[tuple[str, str]] = []
    for f in css_files:
        text = (DS / f).read_text(encoding="utf-8")
        for m in re.findall(r"#[0-9a-fA-F]{3,8}\b", text):
            if m.lower() not in allowed_hexes:
                hidden_hexes.append((f, m))
    checks["no_hidden_hex_colors_in_css"] = len(hidden_hexes) == 0

    # 5. Equivalência exata dos tokens em tokens.css
    tokens_css = (DS / "tokens.css").read_text(encoding="utf-8")
    css_ok = True
    for k, v in tokens["theme"]["light"].items():
        if v.lower() not in tokens_css.lower():
            css_ok = False
    for k, v in tokens["theme"]["dark"].items():
        if v.lower() not in tokens_css.lower():
            css_ok = False
    for k, v in tokens["moduleAccent"].items():
        if v.lower() not in tokens_css.lower():
            css_ok = False
    checks["tokens_css_contains_all_v02_values"] = css_ok

    # 6. Acessibilidade base em tokens.css
    checks["focus_visible_and_reduced_motion_present"] = (
        ":focus-visible" in tokens_css and "prefers-reduced-motion: reduce" in tokens_css
    )

    # 7. Reconversão HSL -> RGB nos adaptadores DMFlow/Madison e metadata.json (<= 1 passo)
    hsl_max_diff = 0
    for mode in ("light", "dark"):
        for key, hex_val in tokens["theme"][mode].items():
            triplet = metadata["tokens"]["hsl"][mode][key]
            r1, g1, b1 = hex_to_rgb(hex_val)
            r2, g2, b2 = hsl_triplet_to_rgb(triplet)
            hsl_max_diff = max(hsl_max_diff, abs(r1 - r2), abs(g1 - g2), abs(b1 - b2))
    for adapter_name in ("adapters/dmflow.css", "adapters/madison.css"):
        txt = (DS / adapter_name).read_text(encoding="utf-8")
        for m in re.finditer(r":\s*(\d+(?:\.\d+)?\s+\d+(?:\.\d+)?%\s+\d+(?:\.\d+)?%);", txt):
            triplet = m.group(1)
            r2, g2, b2 = hsl_triplet_to_rgb(triplet)
            # Deve bater com alguma cor da paleta v0.2 com tolerância <= 1
            if not any(
                max(abs(r1 - r2), abs(g1 - g2), abs(b1 - b2)) <= 1
                for r1, g1, b1 in (hex_to_rgb(h) for h in allowed_hexes)
            ):
                hsl_max_diff = 999
    checks["hsl_roundtrip_within_1_step"] = hsl_max_diff <= 1

    # 8. Ordem oficial e rótulos pt-BR em metadata.json e navigation.js
    nav_ids = [item["id"] for item in metadata["navigation"]]
    nav_labels = [item["label"] for item in metadata["navigation"]]
    nav_js = (DS / "navigation.js").read_text(encoding="utf-8")
    checks["navigation_order_and_ptbr_labels_exact"] = (
        nav_ids == EXPECTED_NAV_ORDER
        and nav_labels == EXPECTED_NAV_LABELS
        and metadata["primaryLanguage"] == "pt-BR"
        and all(lbl in nav_js for lbl in EXPECTED_NAV_LABELS)
    )

    # 9. Auditoria real WCAG 2.2 AA dos pares semânticos
    pairs = [
        ("text", "background"),
        ("text", "surface"),
        ("muted", "background"),
        ("muted", "surface"),
        ("onPrimary", "primary"),
        ("primary", "background"),
        ("primary", "surface"),
    ]
    contrast_report: dict[str, dict[str, dict[str, object]]] = {"light": {}, "dark": {}}
    all_semantic_aa = True
    for mode in ("light", "dark"):
        pal = tokens["theme"][mode]
        for fg, bg in pairs:
            ratio = round(contrast_ratio(pal[fg], pal[bg]), 2)
            ok_aa = ratio >= 4.5
            contrast_report[mode][f"{fg}/{bg}"] = {
                "fg": pal[fg],
                "bg": pal[bg],
                "ratio": ratio,
                "wcagAA_normal": ok_aa,
            }
            if not ok_aa:
                all_semantic_aa = False
    checks["wcag_aa_semantic_pairs_all_pass"] = all_semantic_aa

    # Auditoria informativa dos acentos de módulo (uso secundário com rótulo/ícone)
    accent_contrast: dict[str, dict[str, float]] = {}
    for mod, hex_val in tokens["moduleAccent"].items():
        accent_contrast[mod] = {
            "onLightSurface": round(contrast_ratio(hex_val, tokens["theme"]["light"]["surface"]), 2),
            "onDarkSurface": round(contrast_ratio(hex_val, tokens["theme"]["dark"]["surface"]), 2),
        }

    # 10. Integridade dos arquivos originais (3.505/3.505)
    base = json.loads((ROOT / "docs/fase-001/evidencias/baseline-files.json").read_text(encoding="utf-8"))
    orig_entries = base if isinstance(base, list) else base.get("files", [])
    orig_ok = 0
    for e in orig_entries:
        rel = e.get("path") or e.get("relativePath") or e.get("file")
        p = ROOT / rel
        if p.is_file() and sha256_file(p) == e.get("sha256"):
            orig_ok += 1
    checks["originals_3505_intact"] = orig_ok == len(orig_entries) and len(orig_entries) == 3505

    # 11. Integridade dos 17 artefatos congelados do plano aprovado (inclui review.html)
    manifest = json.loads((MP_DIR / "_evidence/artifact-sha256.json").read_text(encoding="utf-8"))
    man_ok = 0
    man_total = 0
    review_intact = False
    for section in ("artifacts", "evidence"):
        for e in manifest[section]:
            man_total += 1
            p = MP_DIR / e["path"]
            is_ok = p.is_file() and sha256_file(p) == e["sha256"]
            if is_ok:
                man_ok += 1
            if e["path"] == "review.html":
                review_intact = is_ok
    checks["approved_manifest_17_intact"] = man_ok == 17 and man_total == 17 and review_intact

    # 12. preview.html existe e não referencia CDN externa
    preview_html = (DS / "preview.html").read_text(encoding="utf-8")
    checks["preview_html_offline_no_external_urls"] = not bool(
        re.search(r'(?:src|href)=["\']https?://', preview_html)
    )

    result = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-056",
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "tokensVersion": tokens["version"],
        "tokensSha256": tokens_sha,
        "generatedFiles": {rel: after[rel] for rel in GENERATED_FILES},
        "checksPassed": sum(1 for v in checks.values() if v),
        "checksTotal": len(checks),
        "checks": checks,
        "hiddenHexColors": hidden_hexes,
        "hslMaxRgbDiff": hsl_max_diff,
        "contrastSemantic": contrast_report,
        "contrastModuleAccentsAdvisory": accent_contrast,
        "originalsIntact": f"{orig_ok}/{len(orig_entries)}",
        "approvedManifestIntact": f"{man_ok}/{man_total}",
        "reviewHtmlIntact": review_intact,
    }

    out_path = MP_DIR / "_evidence" / "mp-056-verification.json"
    out_path.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-056 | checks={result['checksPassed']}/{result['checksTotal']} "
        f"| wcag_semantic_aa={all_semantic_aa} "
        f"| hidden_hex={len(hidden_hexes)} "
        f"| hsl_diff={hsl_max_diff} "
        f"| originals={result['originalsIntact']} "
        f"| manifest={result['approvedManifestIntact']}"
    )
    for k, v in checks.items():
        if not v:
            print(f"  FAIL: {k}")
    for mode in ("light", "dark"):
        for pair, info in contrast_report[mode].items():
            print(f"  WCAG {mode:5s} {pair:18s} = {info['ratio']:5.2f}:1 (AA={info['wcagAA_normal']})")
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    raise SystemExit(main())
