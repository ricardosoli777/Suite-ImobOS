"""Full install in CI's isolated Docker host. Never run in an existing install."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
from unittest.mock import patch

root = Path(__file__).resolve().parents[2]
if os.environ.get("GITHUB_ACTIONS") != "true" or (root / ".env").exists():
    raise SystemExit("Smoke permitido somente em runner GitHub novo, sem .env.")
spec = importlib.util.spec_from_file_location("installer", root / "installer/install.py")
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)
answers = ["dmflow-installer-smoke", "QA Installer", "qa@example.invalid", "+5511999999999", "13000", "14000", "19001", "depois"]
try:
    with patch("builtins.input", side_effect=answers):
        assert installer.main(["--configure-only", "--mode", "local"]) == 0
    original = installer.read_env(root / ".env")
    # Verify real Compose escaping and the standalone HTTPS configuration.
    original["DMFLOW_TEST_SECRET"] = 'test-$dollar#value"\\space $$'
    installer.save_configuration(original)
    vps = {**os.environ, **original, "DMFLOW_APP_DOMAIN": "app.example.com", "DMFLOW_API_DOMAIN": "api.example.com", "DMFLOW_ACME_EMAIL": "qa@example.invalid"}
    result = subprocess.run(["docker", "compose", "-f", "docker-compose.yml", "-f", "infra/compose.installer-https.yml", "config", "--format", "json"], cwd=root, env=vps, capture_output=True, text=True, check=True)
    config = json.loads(result.stdout)
    assert config["services"]["backend"]["environment"]["PORT"] == "4000"
    assert config["services"]["frontend"]["environment"]["PORT"] == "3000"
    # `compose config` re-escapes dollars to make its output reusable as Compose input.
    assert config["services"]["backend"]["environment"]["DMFLOW_TEST_SECRET"] == original["DMFLOW_TEST_SECRET"].replace("$", "$$")
    assert all(item["host_ip"] == "127.0.0.1" for item in config["services"]["backend"]["ports"])
    assert {str(item["published"]) for item in config["services"]["caddy"]["ports"]} == {"80", "443"}
    subprocess.run(["docker", "run", "--rm", "-v", str(root / "infra/Caddyfile.installer") + ":/etc/caddy/Caddyfile:ro", "-e", "DMFLOW_APP_DOMAIN=app.example.com", "-e", "DMFLOW_API_DOMAIN=api.example.com", "-e", "DMFLOW_ACME_EMAIL=qa@example.invalid", "caddy:2-alpine", "caddy", "validate", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"], check=True)
    with patch("builtins.input", side_effect=AssertionError("Prompt inesperado após configurar")):
        assert installer.main([]) == 0
        check = installer.Installer(original).compose("exec", "-T", "backend", "node", "-e", "process.stdout.write(process.env.DMFLOW_TEST_SECRET)", capture=True)
        assert check.stdout == original["DMFLOW_TEST_SECRET"]
        # Retrying must keep all data and reuse the same credentials.
        # Disposable CI host: release build cache after the cold build so the
        # second inventory still meets the installer's 10 GB disk safeguard.
        # Installed images and application volumes remain intact.
        subprocess.run(["docker", "builder", "prune", "--all", "--force"], check=True)
        assert installer.main([]) == 0
    assert installer.read_env(root / ".env") == original
    state = json.loads((root / ".dmflow-install/state.json").read_text())
    assert state["phase"] == "installed" and state["resources_owned"]
    print("PASS: instalação completa, migração, admin, HTTP e retomada sem rotação de credenciais.")
finally:
    # This project exists only in the disposable CI runner. Never user data.
    subprocess.run(["docker", "compose", "-p", "dmflow-installer-smoke", "down", "-v", "--remove-orphans"], cwd=root, check=False)
