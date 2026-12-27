from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))

import sip_firewall as firewall


class FakeRunner:
    def __init__(self, chain=False, jump=False, rules=None, delete_failures=0):
        self.chain = chain
        self.jump = jump
        self.rules = list(rules or [])
        self.delete_failures = delete_failures
        self.calls: list[tuple[str, ...]] = []

    def run(self, *args: str, check: bool = True) -> str:
        self.calls.append(args)
        operation = args[3]
        if operation == "-S" and args[4] == firewall.PARENT_CHAIN:
            lines = [f"-N {firewall.PARENT_CHAIN}"]
            if self.jump:
                lines.append(f"-A {firewall.PARENT_CHAIN} -j {firewall.CHAIN}")
            return "\n".join(lines)
        if operation == "-S" and args[4] == firewall.CHAIN:
            if not self.chain:
                return ""
            return "\n".join([f"-N {firewall.CHAIN}", *self.rules])
        if operation == "-C":
            return "MATCH" if self.jump else ""
        if operation == "-N":
            self.chain = True
        elif operation == "-A":
            self.rules.append(f"-A {firewall.CHAIN} {' '.join(args[5:])}")
        elif operation == "-I":
            self.jump = True
        elif operation == "-D":
            self.jump = False
        elif operation == "-F":
            self.rules = []
        elif operation == "-X":
            if self.delete_failures:
                self.delete_failures -= 1
                return ""
            self.chain = False
            return "MATCH"
        return ""


def mutations(runner: FakeRunner):
    return [call for call in runner.calls if call[3] in {"-N", "-A", "-I", "-D", "-F", "-X"}]


def test_default_is_audit_only_and_never_mutates():
    runner = FakeRunner()
    result = firewall.apply_allowlist(runner, "170.254.26.142/32")
    assert result["status"] == "dry_run"
    assert mutations(runner) == []


def test_apply_builds_complete_chain_before_inserting_jump():
    runner = FakeRunner()
    result = firewall.apply_allowlist(runner, "170.254.26.142/32", execute=True)
    assert result["status"] == "activated"
    changes = mutations(runner)
    assert changes[0][3:5] == ("-N", firewall.CHAIN)
    assert changes[-1][3:7] == ("-I", firewall.PARENT_CHAIN, "1", "-j")
    assert firewall.parsed_listed_rules(runner.rules) == firewall.desired_rules("170.254.26.142/32")
    assert runner.jump


def test_all_sip_allow_log_and_drop_rules_are_inbound_only():
    rules = firewall.desired_rules("170.254.26.142/32")
    for rule in rules[:-1]:
        assert ("-i", "eth0", "-o", "docker_gwbridge") == rule[rule.index("-i"):rule.index("-i") + 4]
    assert rules[-1] == ("-j", "RETURN")
    assert not any(rule[:2] == ("-i", "docker_gwbridge") for rule in rules)


def test_apply_is_idempotent_when_exact_rules_are_active():
    expected = [f"-A {firewall.CHAIN} {' '.join(rule)}" for rule in firewall.desired_rules("170.254.26.142/32")]
    runner = FakeRunner(chain=True, jump=True, rules=expected)
    result = firewall.apply_allowlist(runner, "170.254.26.142/32", execute=True)
    assert result["status"] == "already_active"
    assert mutations(runner) == []


def test_verify_accepts_only_the_exact_active_plan():
    expected = [f"-A {firewall.CHAIN} {' '.join(rule)}" for rule in firewall.desired_rules("170.254.26.142/32")]
    runner = FakeRunner(chain=True, jump=True, rules=expected)
    result = firewall.verify_allowlist(runner, "170.254.26.142/32")
    assert result["status"] == "verified"
    assert mutations(runner) == []


@pytest.mark.parametrize(
    "chain,jump,rules",
    [
        (False, False, []),
        (True, False, []),
        (True, True, [f"-A {firewall.CHAIN} -j DROP"]),
    ],
)
def test_verify_rejects_absent_incomplete_or_drifted_plan(chain, jump, rules):
    runner = FakeRunner(chain=chain, jump=jump, rules=rules)
    with pytest.raises(RuntimeError, match="não corresponde"):
        firewall.verify_allowlist(runner, "170.254.26.142/32")
    assert mutations(runner) == []


def test_drift_is_refused_without_touching_live_rules():
    runner = FakeRunner(chain=True, jump=True, rules=[f"-A {firewall.CHAIN} -j DROP"])
    with pytest.raises(RuntimeError, match="diverge"):
        firewall.apply_allowlist(runner, "170.254.26.142/32", execute=True)
    assert mutations(runner) == []


def test_rollback_removes_only_managed_jump_and_chain():
    expected = [f"-A {firewall.CHAIN} {' '.join(rule)}" for rule in firewall.desired_rules("170.254.26.142/32")]
    runner = FakeRunner(chain=True, jump=True, rules=expected)
    result = firewall.rollback(runner, execute=True)
    assert result["status"] == "rolled_back"
    assert not runner.chain
    assert not runner.jump
    assert [call[3] for call in mutations(runner)] == ["-D", "-F", "-X"]


def test_rollback_retries_transient_nft_chain_delete():
    expected = [f"-A {firewall.CHAIN} {' '.join(rule)}" for rule in firewall.desired_rules("170.254.26.142/32")]
    runner = FakeRunner(chain=True, jump=True, rules=expected, delete_failures=1)
    result = firewall.rollback(runner, execute=True)
    assert result["status"] == "rolled_back"
    assert [call[3] for call in mutations(runner)] == ["-D", "-F", "-X", "-X"]


@pytest.mark.parametrize("value", ["170.254.26.142", "170.254.26.0/24", "::1/128", "invalid"])
def test_provider_must_be_exact_ipv4_cidr(value):
    with pytest.raises(ValueError):
        firewall.provider_network(value)


def test_systemd_unit_allows_netlink_required_by_iptables_nft():
    unit = (ROOT / "systemd" / "ofertaativa-sip-firewall.service").read_text(encoding="utf-8")
    assert "RestrictAddressFamilies=AF_UNIX AF_INET AF_NETLINK" in unit
    assert "CapabilityBoundingSet=CAP_NET_ADMIN" in unit
    assert "ExecStartPost=/usr/bin/python3 /usr/local/lib/ofertaativa/sip_firewall.py --verify" in unit
