import base64
import importlib.util
import io
import json
import os
from pathlib import Path
import socket
import stat
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile

SOURCE = Path(__file__).resolve().parents[1]


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


app = module("dmflow_install", SOURCE / "install.py")
bootstrap = module("dmflow_bootstrap", SOURCE / "bootstrap.py")


class InstallerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="dmflow-installer-test-")
        self.root = Path(self.temp.name)
        self.private = self.root / ".dmflow-install"
        self.private.mkdir()
        self.patches = [patch.object(app, "ROOT", self.root), patch.object(app, "PRIVATE", self.private)]
        for item in self.patches:
            item.start()
        self.values = app.generate_secrets({})
        self.values.update({"DMFLOW_INSTALL_MODE": "local", "COMPOSE_PROJECT_NAME": "qa", "DASHBOARD_ADMIN_EMAIL": "owner@example.com", "DMFLOW_APP_PORT": "3000", "DMFLOW_API_PORT": "4000", "DMFLOW_MINIO_PORT": "9001", "PUBLIC_APP_URL": "http://localhost:3000", "PUBLIC_API_URL": "http://localhost:4000"})

    def tearDown(self):
        for item in reversed(self.patches):
            item.stop()
        self.temp.cleanup()

    def test_secrets_are_strong_and_independent(self):
        other = app.generate_secrets({})
        self.assertNotEqual(self.values["POSTGRES_PASSWORD"], other["POSTGRES_PASSWORD"])
        self.assertEqual(len(base64.b64decode(self.values["META_CREDENTIALS_ENCRYPTION_KEY"])), 32)
        self.assertEqual(len(self.values["JWT_SECRET"]), 64)
        self.assertIn(self.values["POSTGRES_PASSWORD"], self.values["DATABASE_URL"])
        app.validate_secrets(self.values)

    def test_concurrent_install_is_rejected_and_lock_is_released(self):
        with app.installation_lock():
            with self.assertRaises(app.InstallError):
                with app.installation_lock():
                    self.fail("Segundo instalador obteve o lock")
        with app.installation_lock():
            pass

    def test_generation_never_rotates_a_known_key(self):
        before = dict(self.values)
        self.assertEqual(app.generate_secrets(self.values), before)

    def test_env_round_trip_handles_secret_special_characters(self):
        values = {"GMAIL_APP_PASSWORD": ' $foo#bar"\\with space $$ ', "EMAIL_FROM": "DMFlow <test@example.com>", "A": "áudio"}
        path = self.root / ".env"
        path.write_text(app.serialize_env(values), encoding="utf-8")
        self.assertEqual(app.read_env(path), values)
        with self.assertRaises(app.InstallError):
            app.serialize_env({"A": "line\nsecret"})

    def test_rejects_unusable_existing_encryption_key(self):
        self.values["META_CREDENTIALS_ENCRYPTION_KEY"] = "wrong"
        with self.assertRaises(app.InstallError):
            app.validate_secrets(self.values)

    def test_existing_secrets_are_never_repaired_silently(self):
        for key in ["POSTGRES_PASSWORD", "JWT_SECRET", "DATABASE_URL"]:
            values = {**self.values, key: "troque_esta_chave"}
            with self.assertRaises(app.InstallError):
                app.validate_secrets(values)

    def test_private_output_and_recovery_copy(self):
        before = self.root.stat().st_mode
        app.save_configuration(self.values)
        self.values["DASHBOARD_ADMIN_EMAIL"] = "second@example.com"
        app.save_configuration(self.values)
        self.assertTrue((self.private / "credenciais.txt").is_file())
        self.assertEqual(len(list(self.private.glob("env-backup-*"))), 1)
        self.assertEqual(self.root.stat().st_mode, before)
        if os.name != "nt":
            self.assertEqual(stat.S_IMODE((self.root / ".env").stat().st_mode), 0o600)

    def test_redacts_known_secrets(self):
        installer = app.Installer(self.values)
        self.assertEqual(installer.redact("db=" + self.values["DATABASE_URL"]), "db=[SEGREDO]")

    def test_local_wizard_collects_admin_without_installing_host_software(self):
        with patch("builtins.input", side_effect=["qa", "Admin", "Owner@Example.com", "+5511999999999", "", "", "", "depois"]):
            values = app.configure(self.values, "local")
        self.assertEqual(values["DASHBOARD_ADMIN_EMAIL"], "owner@example.com")
        self.assertEqual(values["PUBLIC_API_URL"], "http://localhost:4000")
        self.assertTrue(any("login" in item for item in app.pending_configuration(values)))

    def test_gmail_wizard_guides_app_password_and_tls_port(self):
        answers = ["qa", "Admin", "owner@gmail.com", "+5511999999999", "", "", "", "gmail", "", "465"]
        with patch("builtins.input", side_effect=answers), patch.object(app.getpass, "getpass", return_value="abcd efgh ijkl mnop"), patch("builtins.print") as output:
            values = app.configure(self.values, "local")
        self.assertEqual(values["GMAIL_APP_PASSWORD"], "abcdefghijklmnop")
        self.assertEqual(values["GMAIL_SMTP_PORT"], "465")
        self.assertEqual(values["EMAIL_FROM"], "DMFlow <owner@gmail.com>")
        self.assertIn("myaccount.google.com/apppasswords", str(output.call_args_list))
        self.assertNotIn("abcdefghijklmnop", str(output.call_args_list))

    def test_domain_and_ip_validation_blocks_config_injection(self):
        for name in ["localhost", "a.com { respond 200 }", "https://app.example.com", "127.0.0.1", "app.example.com/path", "x\nexample.com", "*.example.com"]:
            self.assertFalse(app.domain(name), name)
        self.assertTrue(app.domain("app.example.com"))
        self.assertFalse(app.valid_ipv4("127.0.0.1"))
        self.assertTrue(app.valid_ipv4("8.8.8.8"))

    def test_dns_must_point_to_vps_including_no_bad_aaaa(self):
        values = {**self.values, "DMFLOW_INSTALL_MODE": "vps", "DMFLOW_APP_DOMAIN": "app.example.com", "DMFLOW_API_DOMAIN": "api.example.com", "DMFLOW_VPS_IP": "8.8.8.8"}
        installer = app.Installer(values)
        with patch.object(socket, "getaddrinfo", return_value=[(2, 1, 6, "", ("8.8.8.8", 443))]):
            installer.check_dns()
        with patch.object(socket, "getaddrinfo", return_value=[(2, 1, 6, "", ("1.1.1.1", 443))]):
            with self.assertRaises(app.InstallError):
                installer.check_dns()
        with patch.object(socket, "getaddrinfo", side_effect=socket.gaierror()):
            with self.assertRaises(app.InstallError):
                installer.check_dns()

    def test_refuses_foreign_volumes_even_without_containers(self):
        installer = app.Installer(self.values)
        results = [subprocess.CompletedProcess([], 0, "", ""), subprocess.CompletedProcess([], 0, "qa_dmflow_postgres_data", "")]
        with patch.object(installer, "run", side_effect=results):
            with self.assertRaises(app.InstallError):
                installer.check_conflicts()

    def test_never_stops_foreign_port_owner(self):
        installer = app.Installer(self.values)
        result = subprocess.CompletedProcess([], 0, "", "")
        with patch.object(installer, "run", return_value=result) as run, patch.object(app, "port_available", return_value=False):
            with self.assertRaises(app.InstallError):
                installer.check_conflicts()
            self.assertEqual(run.call_count, 2)

    @unittest.skipIf(os.name == "nt", "Privileged Unix ports")
    def test_non_root_can_check_free_privileged_port(self):
        from unittest.mock import MagicMock
        import errno
        probe = MagicMock()
        probe.__enter__.return_value = probe
        probe.bind.side_effect = PermissionError()
        probe.connect_ex.return_value = errno.ECONNREFUSED
        with patch.object(socket, "socket", return_value=probe):
            self.assertTrue(app.port_available(80))

    def test_migration_failure_prevents_application_start(self):
        installer = app.Installer(self.values)
        calls = []
        def compose(*args, **kwargs):
            calls.append(args)
            if args[:2] == ("run", "--rm"):
                raise app.InstallError("Migration failed")
        with patch.object(installer, "ensure_docker"), patch.object(installer, "check_conflicts"), patch.object(installer, "check_dns"), patch.object(installer, "compose", side_effect=compose):
            with self.assertRaises(app.InstallError):
                installer.start()
        self.assertFalse(any("backend" in args for args in calls))
        self.assertTrue(installer.resources_owned)

    def test_resume_preserves_env_and_does_not_prompt(self):
        app.save_configuration(self.values)
        (self.private / "state.json").write_text(json.dumps({"project": "qa", "resources_owned": True}))
        before = (self.root / ".env").read_text()
        with patch.object(app, "inventory", return_value={"os": "Linux", "architecture": "x86_64", "memory_gb": 8, "disk_free_gb": 50, "tools": {}, "ports_in_use": []}), patch("builtins.input", side_effect=AssertionError("Unexpected prompt")):
            self.assertEqual(app.main(["--configure-only"]), 0)
        self.assertEqual((self.root / ".env").read_text(), before)

    def test_missing_env_on_resume_never_generates_credentials(self):
        (self.private / "state.json").write_text(json.dumps({"project": "qa"}))
        with patch.object(app, "inventory", return_value={"os": "Linux", "architecture": "x86", "memory_gb": 8, "disk_free_gb": 50, "tools": {}, "ports_in_use": []}):
            with self.assertRaises(app.InstallError):
                app.main(["--configure-only"])
        self.assertFalse((self.root / ".env").exists())

    def test_bootstrap_extracts_snapshot_without_git(self):
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w") as archive:
            archive.writestr("DmFlow-sha/installer/install.py", "print('hello')")
        bootstrap.extract_snapshot(data.getvalue(), self.root)
        self.assertEqual((self.root / "installer/install.py").read_text(), "print('hello')")

    def test_bootstrap_rejects_zip_traversal_and_symlinks(self):
        for name in ["repo/../../escaped.txt", "repo/..\\escape", "/abs/file"]:
            data = io.BytesIO()
            with zipfile.ZipFile(data, "w") as archive:
                archive.writestr(name, "bad")
            with self.assertRaises(ValueError):
                bootstrap.extract_snapshot(data.getvalue(), self.root)
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w") as archive:
            entry = zipfile.ZipInfo("repo/link")
            entry.external_attr = (stat.S_IFLNK | 0o777) << 16
            archive.writestr(entry, "outside")
        with self.assertRaises(ValueError):
            bootstrap.extract_snapshot(data.getvalue(), self.root)


if __name__ == "__main__":
    unittest.main()
