#!/usr/bin/env python3
"""Allowlist SIP segura para portas Docker publicadas pelo Oferta Ativa."""

from __future__ import annotations

import argparse
import ipaddress
import shlex
import subprocess
import time
from typing import Protocol

CHAIN = "OFERTAATIVA-SIP"
PARENT_CHAIN = "DOCKER-USER"
IPTABLES = "/usr/sbin/iptables"
PUBLIC_INTERFACE = "eth0"
DOCKER_INTERFACE = "docker_gwbridge"


class Runner(Protocol):
    def run(self, *args: str, check: bool = True) -> str: ...


class SubprocessRunner:
    def run(self, *args: str, check: bool = True) -> str:
        completed = subprocess.run(
            args, check=check, text=True, capture_output=True, timeout=15
        )
        output = completed.stdout.strip()
        if not check and completed.returncode == 0:
            # -C e -X comunicam sucesso pelo exit code; alguns frontends podem
            # também escrever avisos no stdout, que não devem mudar o resultado.
            if "-C" in args or "-X" in args or not output:
                return "MATCH"
        return output


def provider_network(value: str) -> str:
    if "/" not in value:
        raise ValueError("o SBC deve usar CIDR explícito /32")
    network = ipaddress.ip_network(value, strict=True)
    if network.version != 4 or network.prefixlen != 32:
        raise ValueError("o SBC deve ser um único IPv4 em /32")
    return str(network)


def desired_rules(provider: str) -> list[tuple[str, ...]]:
    inbound = ("-i", PUBLIC_INTERFACE, "-o", DOCKER_INTERFACE)
    return [
        ("-s", provider, *inbound, "-p", "udp", "-m", "udp", "--dport", "5060", "-j", "RETURN"),
        ("-s", provider, *inbound, "-p", "tcp", "-m", "tcp", "--dport", "5060", "-j", "RETURN"),
        (*inbound, "-p", "udp", "-m", "udp", "--dport", "5060", "-m", "limit", "--limit", "6/min", "--limit-burst", "10", "-j", "LOG", "--log-prefix", "ofertaativa-sip-drop", "--log-level", "5"),
        (*inbound, "-p", "tcp", "-m", "tcp", "--dport", "5060", "-m", "limit", "--limit", "6/min", "--limit-burst", "10", "-j", "LOG", "--log-prefix", "ofertaativa-sip-drop", "--log-level", "5"),
        (*inbound, "-p", "udp", "-m", "udp", "--dport", "5060", "-j", "DROP"),
        (*inbound, "-p", "tcp", "-m", "tcp", "--dport", "5060", "-j", "DROP"),
        ("-j", "RETURN"),
    ]


def chain_exists(runner: Runner) -> bool:
    runner.run(IPTABLES, "-w", "5", "-S", PARENT_CHAIN)
    output = runner.run(IPTABLES, "-w", "5", "-S", CHAIN, check=False)
    return bool(output)


def jump_exists(runner: Runner) -> bool:
    output = runner.run(IPTABLES, "-w", "5", "-S", PARENT_CHAIN)
    expected = ("-A", PARENT_CHAIN, "-j", CHAIN)
    return any(tuple(shlex.split(line)) == expected for line in output.splitlines())


def listed_rules(runner: Runner) -> list[str]:
    if not chain_exists(runner):
        return []
    output = runner.run(IPTABLES, "-w", "5", "-S", CHAIN)
    return [line for line in output.splitlines() if line.startswith(f"-A {CHAIN} ")]


def parsed_listed_rules(lines: list[str]) -> list[tuple[str, ...]]:
    prefix = ("-A", CHAIN)
    parsed: list[tuple[str, ...]] = []
    for line in lines:
        tokens = tuple(shlex.split(line))
        if tokens[:2] != prefix:
            raise RuntimeError("regra inesperada na cadeia gerenciada")
        parsed.append(tokens[2:])
    return parsed


def rules_match(runner: Runner, provider: str) -> bool:
    # A ordem é parte da segurança: allow do SBC deve vir antes dos DROPs.
    return parsed_listed_rules(listed_rules(runner)) == desired_rules(provider)


def verify_allowlist(runner: Runner, provider: str) -> dict[str, object]:
    provider = provider_network(provider)
    exists = chain_exists(runner)
    jump = jump_exists(runner)
    exact = rules_match(runner, provider) if exists else False
    if not (exists and jump and exact):
        raise RuntimeError("allowlist SIP ativa não corresponde ao plano validado")
    return {
        "provider": provider,
        "chain_exists": exists,
        "jump_exists": jump,
        "rules_match": exact,
        "status": "verified",
    }


def apply_allowlist(runner: Runner, provider: str, execute: bool = False) -> dict[str, object]:
    provider = provider_network(provider)
    exists = chain_exists(runner)
    jump = jump_exists(runner)
    exact = rules_match(runner, provider) if exists else False
    result: dict[str, object] = {
        "provider": provider,
        "chain_exists": exists,
        "jump_exists": jump,
        "execute": execute,
    }
    if not execute:
        result["status"] = "already_active" if jump and exact else "dry_run"
        return result
    if exists:
        if not exact:
            raise RuntimeError("cadeia existente diverge do plano; rollback/auditoria obrigatórios")
        if not jump:
            runner.run(IPTABLES, "-w", "5", "-I", PARENT_CHAIN, "1", "-j", CHAIN)
        result["status"] = "already_active" if jump else "activated_existing"
        return result

    # A cadeia é montada por completo antes do jump; falha parcial não afeta o tráfego.
    runner.run(IPTABLES, "-w", "5", "-N", CHAIN)
    try:
        for rule in desired_rules(provider):
            runner.run(IPTABLES, "-w", "5", "-A", CHAIN, *rule)
        runner.run(IPTABLES, "-w", "5", "-I", PARENT_CHAIN, "1", "-j", CHAIN)
    except Exception:
        runner.run(IPTABLES, "-w", "5", "-F", CHAIN, check=False)
        runner.run(IPTABLES, "-w", "5", "-X", CHAIN, check=False)
        raise
    result["status"] = "activated"
    return result


def rollback(runner: Runner, execute: bool = False) -> dict[str, object]:
    exists = chain_exists(runner)
    jump = jump_exists(runner)
    result: dict[str, object] = {
        "chain_exists": exists,
        "jump_exists": jump,
        "execute": execute,
    }
    if not execute:
        result["status"] = "rollback_dry_run"
        return result
    if jump:
        runner.run(IPTABLES, "-w", "5", "-D", PARENT_CHAIN, "-j", CHAIN)
    if exists:
        runner.run(IPTABLES, "-w", "5", "-F", CHAIN)
        deleted = False
        for attempt in range(3):
            runner.run(IPTABLES, "-w", "5", "-X", CHAIN, check=False)
            # Confirma o estado final em vez de depender do stdout do frontend
            # iptables, que varia entre os backends legacy e nftables.
            if not chain_exists(runner):
                deleted = True
                break
            if attempt < 2:
                # O backend nftables pode manter a cadeia ocupada por alguns
                # milissegundos após a remoção do último salto.
                time.sleep(0.1 * (2**attempt))
        if not deleted:
            raise RuntimeError("não foi possível excluir a cadeia gerenciada após 3 tentativas")
    result["status"] = "rolled_back" if exists or jump else "already_absent"
    return result


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--apply", action="store_true")
    action.add_argument("--rollback", action="store_true")
    action.add_argument("--verify", action="store_true")
    parser.add_argument("--provider", default="170.254.26.142/32")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    runner = SubprocessRunner()
    if args.rollback:
        result = rollback(runner, execute=True)
    elif args.verify:
        result = verify_allowlist(runner, args.provider)
    else:
        result = apply_allowlist(runner, args.provider, execute=args.apply)
    print(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
