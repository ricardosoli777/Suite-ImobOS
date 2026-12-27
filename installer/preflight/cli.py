"""CLI somente leitura de descoberta e pré-verificação (MP-069)."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from installer.discover.collector import collect_snapshot
from installer.preflight.checks import run_preflight


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="imobos-preflight",
        description="Descoberta e pré-verificação somente leitura para instalação da suíte imobOS.",
    )
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--fixture", type=Path, help="Arquivo JSON de snapshot para simulação determinística offline.")
    mode.add_argument("--live", action="store_true", help="Coleta somente leitura no host Linux atual.")
    parser.add_argument("--domain", default="imobos.win", help="Domínio raiz oficial (padrão: imobos.win).")
    parser.add_argument("--target-ip", default=None, help="IPv4 esperado para validação dos registros DNS A.")
    parser.add_argument("--manifest", type=Path, default=None, help="Caminho alternativo para manifest.json (MP-007).")
    parser.add_argument("--out", type=Path, default=None, help="Grava o relatório JSON neste arquivo (sem segredos).")
    args = parser.parse_args(argv)

    probe = None
    if args.fixture:
        probe = json.loads(args.fixture.read_text(encoding="utf-8"))

    snapshot = collect_snapshot(probe=probe, root_domain=args.domain)
    report = run_preflight(
        snapshot,
        root_domain=args.domain,
        target_ipv4=args.target_ip,
        manifest_path=args.manifest,
    )

    rendered = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(rendered, encoding="utf-8")
    else:
        sys.stdout.write(rendered)

    return 2 if report["status"] == "fail" else 0


if __name__ == "__main__":
    raise SystemExit(main())
