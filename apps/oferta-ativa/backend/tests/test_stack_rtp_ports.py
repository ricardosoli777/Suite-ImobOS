from pathlib import Path

import yaml


ROOT = Path(__file__).resolve().parents[2]


def test_stack_publishes_the_complete_rtp_range_in_host_mode():
    stack = yaml.safe_load((ROOT / "docker-stack.yml").read_text(encoding="utf-8"))
    ports = stack["services"]["asterisk"]["ports"]
    rtp = [
        port
        for port in ports
        if isinstance(port, dict)
        and port.get("protocol") == "udp"
        and 10000 <= port.get("target", 0) <= 10100
    ]

    assert len(rtp) == 101
    assert {port["target"] for port in rtp} == set(range(10000, 10101))
    assert all(port["published"] == port["target"] for port in rtp)
    assert all(port["mode"] == "host" for port in rtp)


def test_sip_ports_remain_in_host_mode():
    stack = yaml.safe_load((ROOT / "docker-stack.yml").read_text(encoding="utf-8"))
    ports = stack["services"]["asterisk"]["ports"]
    sip = {
        (port["target"], port["protocol"], port["mode"])
        for port in ports
        if isinstance(port, dict) and port.get("target") == 5060
    }

    assert sip == {(5060, "udp", "host"), (5060, "tcp", "host")}
