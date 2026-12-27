"""CLI determinístico de geração e aprovação de plano de instalação (MP-070)."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from installer.discover.collector import collect_snapshot
from installer.plan.planner import PlanBlockedError, build_install_plan, create_approval
from installer.preflight.checks import run_preflight


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="imobos-plan",
        description="Gera plano determinístico com hash SHA-256 para instalação da suíte imobOS.",
    )
    parser.add_argument("--fixture", type=Path, required=True, help="Snapshot JSON de descoberta.")
    parser.add_argument("--domain", default="imobos.win", help="Domínio raiz oficial (padrão: imobos.win).")
    parser.add_argument("--target-ip", required=True, help="IPv4 alvo dos registros DNS A.")
    parser.add_argument("--manifest", type=Path, default=None, help="Caminho alternativo para manifest.json.")
    parser.add_argument("--out", type=Path, default=None, help="Arquivo de saída do plano JSON.")
    parser.add_argument("--approve-by", default=None, help="Nome do responsável para emitir aprovação do planHash.")
    parser.add_argument("--approve-out", type=Path, default=None, help="Arquivo de saída do registro de aprovação.")
    args = parser.parse_args(argv)

    probe = json.loads(args.fixture.read_text(encoding="utf-8"))
    snapshot = collect_snapshot(probe=probe, root_domain=args.domain)
    preflight = run_preflight(
        snapshot,
        root_domain=args.domain,
        target_ipv4=args.target_ip,
        manifest_path=args.manifest,
    )

    try:
        plan = build_install_plan(
            snapshot,
            preflight,
            root_domain=args.domain,
            target_ipv4=args.target_ip,
            manifest_path=args.manifest,
        )
    except PlanBlockedError as exc:
        sys.stderr.write(f"ERRO: {exc}\n")
        return 2

    rendered = json.dumps(plan, indent=2, ensure_ascii=False) + "\n"
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(rendered, encoding="utf-8")
    else:
        sys.stdout.write(rendered)

    if args.approve_by:
        approval = create_approval(plan, args.approve_by)
        app_json = json.dumps(approval, indent=2, ensure_ascii=False) + "\n"
        if args.approve_out:
            args.approve_out.parent.mkdir(parents=True, exist_ok=True)
            args.approve_out.write_text(app_json, encoding="utf-8")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
