"""DMFlow guided installer. Standard library only; never shells user input."""
import argparse
import base64
from contextlib import contextmanager
import ctypes
from datetime import datetime, timezone
import errno
import getpass
import ipaddress
import json
import os
from pathlib import Path
import platform
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
PRIVATE = ROOT / ".dmflow-install"
SECRET_KEYS = {"POSTGRES_PASSWORD", "MINIO_ROOT_PASSWORD", "DATABASE_URL", "JWT_SECRET", "META_CREDENTIALS_ENCRYPTION_KEY", "GMAIL_APP_PASSWORD", "RESEND_API_KEY", "ZERNIO_API_KEY"}
TOOLS = {"docker": ["--version"], "git": ["--version"], "node": ["--version"], "npm": ["--version"], "ffmpeg": ["-version"], "ffprobe": ["-version"], "openssl": ["version"], "winget": ["--version"], "brew": ["--version"], "wsl": ["--status"]}
TOOLS.update({"psql": ["--version"], "redis-cli": ["--version"], "minio": ["--version"], "caddy": ["version"], "nginx": ["-v"]})


class InstallError(Exception):
    pass


@contextmanager
def installation_lock():
    # OS releases this lock on exit/reboot. No stale PID files to delete.
    path = PRIVATE / "installer.lock"
    if path.is_symlink():
        raise InstallError("O lock do instalador não pode ser link simbólico.")
    with path.open("a+b") as handle:
        private_path(path)
        handle.write(b"0")
        handle.flush()
        handle.seek(0)
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            raise InstallError("Outro instalador está em execução nesta pasta.") from None
        try:
            yield
        finally:
            if os.name == "nt":
                msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)


def private_path(path, directory=False):
    if path.is_symlink():
        raise InstallError(f"Arquivo de instalação não pode ser link simbólico: {path}")
    if os.name == "nt":
        # SID works across Windows languages and local/domain usernames.
        result = subprocess.run(["whoami", "/user", "/fo", "csv", "/nh"], capture_output=True, text=True, check=True)
        sid = re.search(r"S-1-5-[0-9-]+", result.stdout)
        if not sid:
            raise InstallError("Não foi possível identificar o usuário para proteger os arquivos.")
        grant = f"*{sid.group()}:{'(OI)(CI)' if directory else ''}F"
        subprocess.run(["icacls", str(path), "/inheritance:r", "/grant:r", grant], check=True, capture_output=True)
    else:
        path.chmod(0o700 if directory else 0o600)


def write_private(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.parent == PRIVATE or PRIVATE in path.parents:
        private_path(path.parent, directory=True)
    if path.is_symlink():
        raise InstallError(f"Destino não pode ser link simbólico: {path}")
    fd, temporary = tempfile.mkstemp(prefix=".write-", dir=path.parent)
    temp = Path(temporary)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as output:
            private_path(temp)
            output.write(content)
            output.flush()
            os.fsync(output.fileno())
        os.replace(temp, path)
    finally:
        if temp.exists():
            temp.unlink()


def read_env(path):
    values = {}
    if not path.exists():
        return values
    if path.is_symlink():
        raise InstallError(".env não pode ser link simbólico")
    for number, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        match = re.fullmatch(r"([A-Za-z_][A-Za-z0-9_]*)=(.*)", line.strip())
        if not match:
            raise InstallError(f".env: formato não suportado na linha {number}; preserve o arquivo e ajuste manualmente.")
        key, value = match.groups()
        if value.startswith('"'):
            try:
                value = json.loads(value).replace("$$", "$")
            except ValueError:
                raise InstallError(f".env: aspas inválidas na linha {number}") from None
        elif value.startswith("'") and value.endswith("'"):
            value = value[1:-1]
        else:
            value = value.split(" #", 1)[0].strip()
        values[key] = value
    return values


def serialize_env(values):
    result = ["# Gerado pelo instalador DMFlow. Contém segredos; mantenha privado."]
    for key, value in values.items():
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key) or any(c in str(value) for c in "\r\n\x00"):
            raise InstallError("Configuração contém caracteres inválidos")
        # Compose interprets $$ as a literal $, even inside double quotes.
        result.append(f"{key}={json.dumps(str(value).replace('$', '$$'), ensure_ascii=False)}")
    return "\n".join(result) + "\n"


def ask(label, default="", validate=None, secret=False):
    while True:
        suffix = " [já configurado; Enter mantém]" if secret and default else f" [{default}]" if default else ""
        value = (getpass.getpass if secret else input)(label + suffix + ": ").strip() or default
        if any(c in value for c in "\r\n\x00"):
            print("Use apenas uma linha.")
        elif validate is None or validate(value):
            return value
        else:
            print("Valor inválido. Confira o formato e tente novamente.")


def confirm(label):
    return input(label + " [s/N]: ").strip().lower() == "s"


def email(value):
    return len(value) <= 254 and bool(re.fullmatch(r"[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+", value))


def domain(value):
    if len(value) > 253 or "." not in value or value.endswith("."):
        return False
    try:
        ipaddress.ip_address(value)
        return False
    except ValueError:
        return all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", part) for part in value.split("."))


def port_available(port, host="127.0.0.1"):
    try:
        with socket.socket() as probe:
            if os.name == "nt":
                probe.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            probe.bind((host, port))
        return True
    except PermissionError:
        # Non-root Linux cannot bind <1024, but the Docker daemon can publish it.
        # A refused local connection distinguishes this from an existing listener.
        if os.name != "nt" and port < 1024:
            with socket.socket() as probe:
                probe.settimeout(2)
                return probe.connect_ex(("127.0.0.1", port)) == errno.ECONNREFUSED
        return False
    except OSError:
        return False


def memory_gb():
    try:
        if sys.platform == "win32":
            class Memory(ctypes.Structure):
                _fields_ = [("length", ctypes.c_ulong), ("load", ctypes.c_ulong)] + [(name, ctypes.c_ulonglong) for name in ["total", "available", "page", "freepage", "virtual", "freevirtual", "extended"]]
            status = Memory()
            status.length = ctypes.sizeof(status)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status))
            return round(status.total / 1024**3, 1)
        if sys.platform == "darwin":
            result = subprocess.run(["sysctl", "-n", "hw.memsize"], capture_output=True, text=True, check=True)
            return round(int(result.stdout) / 1024**3, 1)
        match = re.search(r"MemTotal:\s+(\d+)", Path("/proc/meminfo").read_text())
        return round(int(match[1]) / 1024**2, 1)
    except (OSError, ValueError, TypeError):
        return None


def inventory():
    tools = {}
    for name, arguments in TOOLS.items():
        executable = shutil.which(name)
        version = None
        if executable:
            try:
                result = subprocess.run([executable, *arguments], capture_output=True, text=True, errors="replace", timeout=12, shell=False)
                output = (result.stdout or result.stderr).replace("\x00", "")
                version = output.splitlines()[0][:200] if output else "presente"
            except (OSError, subprocess.TimeoutExpired):
                version = "presente; consulta indisponível"
        tools[name] = {"installed": bool(executable), "version": version}
    docker = {}
    if tools["docker"]["installed"]:
        for label, args in [("compose", ["compose", "version"]), ("daemon", ["info", "--format", "{{.OSType}} | Swarm: {{.Swarm.LocalNodeState}}"]), ("containers", ["ps", "--format", "{{.Names}} | {{.Image}} | {{.Status}} | {{.Ports}}"] )]:
            try:
                result = subprocess.run([shutil.which("docker"), *args], capture_output=True, text=True, errors="replace", timeout=15)
                docker[label] = result.stdout.strip() if result.returncode == 0 else "indisponível"
            except (OSError, subprocess.TimeoutExpired):
                docker[label] = "indisponível"
    return {"timestamp": datetime.now(timezone.utc).isoformat(), "os": platform.system(), "release": platform.release(), "architecture": platform.machine(), "cpu_count": os.cpu_count(), "memory_gb": memory_gb(), "disk_free_gb": round(shutil.disk_usage(ROOT).free / 1024**3, 1), "python": platform.python_version(), "tools": tools, "docker": docker, "ports_in_use": [p for p in [80, 443, 3000, 4000, 9001] if not port_available(p)], "env_exists": (ROOT / ".env").exists()}


def generate_secrets(values):
    # Called only for a new installation. Never regenerate existing credentials.
    defaults = {"POSTGRES_USER": "dmflow", "POSTGRES_DB": "dmflow", "MINIO_ROOT_USER": "dmflow", "REDIS_URL": "redis://redis:6379", "MEDIA_STORAGE_ENDPOINT": "http://minio:9000", "MEDIA_STORAGE_BUCKET": "dmflow-media", "PORT": "4000"}
    for key, value in defaults.items():
        values.setdefault(key, value)
    for key in ["POSTGRES_PASSWORD", "MINIO_ROOT_PASSWORD", "JWT_SECRET"]:
        values.setdefault(key, secrets.token_hex(32))
    values.setdefault("META_CREDENTIALS_ENCRYPTION_KEY", base64.b64encode(secrets.token_bytes(32)).decode())
    values.setdefault("DATABASE_URL", f"postgresql://{values['POSTGRES_USER']}:{values['POSTGRES_PASSWORD']}@postgres:5432/{values['POSTGRES_DB']}")
    return values


def validate_secrets(values):
    for key in ["POSTGRES_PASSWORD", "MINIO_ROOT_PASSWORD", "JWT_SECRET", "DATABASE_URL", "META_CREDENTIALS_ENCRYPTION_KEY"]:
        if not values.get(key) or "troque_" in values[key]:
            raise InstallError(f"{key} ausente/inválido. Credenciais existentes não serão regeneradas; restaure ou configure o valor original.")
    try:
        if len(base64.b64decode(values["META_CREDENTIALS_ENCRYPTION_KEY"], validate=True)) != 32:
            raise ValueError()
    except ValueError:
        raise InstallError("A chave de criptografia precisa ser Base64 de 32 bytes. Preserve a chave original.") from None
    if len(values["JWT_SECRET"]) < 16 or len(values["MINIO_ROOT_PASSWORD"]) < 8:
        raise InstallError("JWT ou senha MinIO abaixo do tamanho mínimo.")


def configure(values, mode=None):
    values["DMFLOW_INSTALL_MODE"] = mode or ask("Instalar no computador (local) ou servidor Linux (vps)", values.get("DMFLOW_INSTALL_MODE", "local"), lambda v: v in ["local", "vps"])
    if values["DMFLOW_INSTALL_MODE"] == "vps" and platform.system() != "Linux":
        raise InstallError("O modo VPS deve ser executado por SSH no servidor Linux. Use local neste computador.")
    values["COMPOSE_PROJECT_NAME"] = ask("Nome desta instalação Docker (não use o de outro aplicativo)", values.get("COMPOSE_PROJECT_NAME", "dmflow"), lambda v: bool(re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,40}", v)))
    values["DASHBOARD_ADMIN_NAME"] = ask("Nome do administrador", values.get("DASHBOARD_ADMIN_NAME", ""), lambda v: 2 <= len(v) <= 120)
    values["DASHBOARD_ADMIN_EMAIL"] = ask("E-mail do administrador", values.get("DASHBOARD_ADMIN_EMAIL", ""), email).lower()
    values["DASHBOARD_ADMIN_PHONE"] = ask("Celular com DDI e DDD", values.get("DASHBOARD_ADMIN_PHONE", ""), lambda v: bool(re.fullmatch(r"[+0-9() .-]+", v)) and 10 <= len(re.sub(r"\D", "", v)) <= 15)
    for key, default in [("DMFLOW_APP_PORT", "3000"), ("DMFLOW_API_PORT", "4000"), ("DMFLOW_MINIO_PORT", "9001")]:
        values[key] = ask(f"Porta local {key}", values.get(key, default), lambda v: v.isdigit() and 1024 <= int(v) <= 65535)
    if len({values[k] for k in ["DMFLOW_APP_PORT", "DMFLOW_API_PORT", "DMFLOW_MINIO_PORT"]}) != 3:
        raise InstallError("Escolha três portas diferentes; execute novamente com --reconfigure.")
    values["DMFLOW_BIND_HOST"] = "127.0.0.1"
    if values["DMFLOW_INSTALL_MODE"] == "vps":
        print("Domínio: compre em um registrador e crie dois registros A no DNS (Cloudflare é opcional).")
        print("Exemplo: app.seudominio.com e api.seudominio.com -> IPv4 público desta VPS.")
        print("Cloudflare: inicialmente use Somente DNS (nuvem cinza). Libere TCP 80 e 443 no firewall da VPS/provedor.")
        print("Não crie AAAA se não tiver IPv6 funcionando. SSH deve permanecer permitido.")
        values["DMFLOW_APP_DOMAIN"] = ask("Domínio do painel (sem https://); Enter sem domínio deixa pendente", values.get("DMFLOW_APP_DOMAIN", ""), lambda v: not v or domain(v)).lower()
        values["DMFLOW_API_DOMAIN"] = ask("Domínio da API (sem https://); Enter deixa pendente", values.get("DMFLOW_API_DOMAIN", ""), lambda v: not v or domain(v)).lower()
        if values["DMFLOW_APP_DOMAIN"] and values["DMFLOW_APP_DOMAIN"] == values["DMFLOW_API_DOMAIN"]:
            raise InstallError("Painel e API precisam de subdomínios diferentes.")
        values["DMFLOW_VPS_IP"] = ask("IPv4 público da VPS", values.get("DMFLOW_VPS_IP", ""), lambda v: valid_ipv4(v))
        values["DMFLOW_PROXY"] = ask("HTTPS: caddy (automático, portas 80/443 livres) ou external (proxy existente)", values.get("DMFLOW_PROXY", "caddy"), lambda v: v in ["caddy", "external"])
        values["DMFLOW_ACME_EMAIL"] = values["DASHBOARD_ADMIN_EMAIL"]
        values["PUBLIC_APP_URL"] = "https://" + values["DMFLOW_APP_DOMAIN"] if values["DMFLOW_APP_DOMAIN"] else ""
        values["PUBLIC_API_URL"] = "https://" + values["DMFLOW_API_DOMAIN"] if values["DMFLOW_API_DOMAIN"] else ""
    else:
        values["PUBLIC_APP_URL"] = "http://localhost:" + values["DMFLOW_APP_PORT"]
        values["PUBLIC_API_URL"] = "http://localhost:" + values["DMFLOW_API_PORT"]
    values["NEXT_PUBLIC_API_URL"] = values["PUBLIC_API_URL"]
    provider = ask("E-mail: gmail, resend ou depois (login ficará pendente)", "resend" if values.get("RESEND_API_KEY") else "gmail" if values.get("GMAIL_APP_PASSWORD") else "gmail", lambda v: v in ["gmail", "resend", "depois"])
    if provider == "gmail":
        print("Gmail: crie/entre na sua conta em https://mail.google.com/")
        print("1. Ative a verificação em duas etapas: https://myaccount.google.com/signinoptions/two-step-verification")
        print("2. Abra https://myaccount.google.com/apppasswords , informe DMFlow como nome do app e gere a senha.")
        print("3. Copie a senha de aplicativo de 16 caracteres. Não use a senha normal da conta.")
        print("Se a opção não aparecer, consulte https://support.google.com/accounts/answer/185833?hl=pt-BR (contas gerenciadas podem restringir).")
        print("SMTP será configurado automaticamente em smtp.gmail.com, porta 587/STARTTLS ou 465/TLS.")
        values["GMAIL_USER"] = ask("Conta Gmail remetente", values.get("GMAIL_USER", values["DASHBOARD_ADMIN_EMAIL"]), email)
        values["GMAIL_APP_PASSWORD"] = ask("Senha de aplicativo Gmail", values.get("GMAIL_APP_PASSWORD", ""), lambda v: len(re.sub(r"\s", "", v)) == 16, secret=True)
        values["GMAIL_APP_PASSWORD"] = re.sub(r"\s", "", values["GMAIL_APP_PASSWORD"])
        values["GMAIL_SMTP_PORT"] = ask("Porta SMTP Gmail (587 STARTTLS; 465 TLS direto)", values.get("GMAIL_SMTP_PORT", "587"), lambda v: v in ["587", "465"])
        values["EMAIL_FROM"] = f"DMFlow <{values['GMAIL_USER']}>"
        values["RESEND_API_KEY"] = ""
    elif provider == "resend":
        print("Crie a chave na sua conta Resend e verifique o domínio remetente no provedor.")
        values["RESEND_API_KEY"] = ask("Chave Resend", values.get("RESEND_API_KEY", ""), lambda v: bool(v), secret=True)
        values["EMAIL_FROM"] = ask("E-mail remetente verificado no Resend", values.get("EMAIL_FROM", "").split("<")[-1].rstrip(">"), email)
        values["GMAIL_APP_PASSWORD"] = ""
    else:
        values["GMAIL_APP_PASSWORD"] = values["RESEND_API_KEY"] = ""
    return values


def valid_ipv4(value):
    try:
        return ipaddress.IPv4Address(value).is_global
    except ValueError:
        return False


def pending_configuration(values):
    pending = []
    if not values.get("RESEND_API_KEY") and not (values.get("GMAIL_USER") and values.get("GMAIL_APP_PASSWORD")):
        pending.append("Configurar Resend ou Gmail para receber os links de login.")
    if values.get("DMFLOW_INSTALL_MODE") == "vps":
        if not values.get("DMFLOW_APP_DOMAIN") or not values.get("DMFLOW_API_DOMAIN"):
            pending.append("Informar os dois domínios e apontar o DNS para a VPS.")
        if values.get("DMFLOW_PROXY") == "external":
            pending.append("Configurar HTTPS no proxy existente e encaminhar painel/API conforme LEIA-ME.txt.")
    else:
        pending.append("Para receber eventos do Instagram, disponibilizar a API em HTTPS público (localhost não recebe callbacks).")
    pending.append("Conectar a conta Instagram/Zernio no painel; chaves IA opcionais são cadastradas no navegador.")
    return pending


class Installer:
    def __init__(self, values, resources_owned=False):
        self.values = values
        self.docker = [shutil.which("docker") or "docker"]
        self.resources_owned = resources_owned

    def redact(self, text):
        for value in sorted({self.values.get(key) for key in SECRET_KEYS if self.values.get(key)}, key=len, reverse=True):
            text = text.replace(value, "[SEGREDO]")
        return text

    def run(self, command, capture=False, check=True, timeout=None, stdin=None):
        # Never print full compose config or a command containing user secrets.
        environment = os.environ.copy()
        for key, value in self.values.items():
            if key in read_env(ROOT / ".env.example") or key.startswith("DMFLOW_") or key == "COMPOSE_PROJECT_NAME":
                environment[key] = value
        if capture:
            result = subprocess.run(command, cwd=ROOT, env=environment, text=True, input=stdin, capture_output=True, timeout=timeout, errors="replace")
        else:
            process = subprocess.Popen(command, cwd=ROOT, env=environment, text=True, stdin=subprocess.PIPE if stdin is not None else None, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, errors="replace")
            if stdin is not None:
                process.stdin.write(stdin)
                process.stdin.close()
            for line in process.stdout:
                clean = self.redact(line)
                print(clean, end="", flush=True)
                with (PRIVATE / "install.log").open("a", encoding="utf-8") as log:
                    log.write(clean)
            result = subprocess.CompletedProcess(command, process.wait(), "", "")
        if check and result.returncode:
            if capture:
                print(self.redact((result.stderr or result.stdout)[-1800:]))
            raise InstallError("Uma etapa falhou. A configuração foi preservada. Corrija a causa acima e execute o mesmo instalador para retomar.")
        return result

    def compose(self, *arguments, **kwargs):
        command = [*self.docker, "compose", "--project-name", self.values["COMPOSE_PROJECT_NAME"], "--env-file", str(ROOT / ".env"), "-f", str(ROOT / "docker-compose.yml")]
        if self.values.get("DMFLOW_INSTALL_MODE") == "vps" and self.values.get("DMFLOW_PROXY") == "caddy":
            command += ["-f", str(ROOT / "infra" / "compose.installer-https.yml")]
        return self.run([*command, *arguments], **kwargs)

    def ensure_docker(self):
        if not shutil.which("docker"):
            print("Docker ausente. PostgreSQL/Redis/Node/FFmpeg/MinIO serão instalados nos containers.")
            if not confirm("Instalar Docker agora (pode pedir senha administrativa/termos/reinicialização)"):
                raise InstallError("Instalação de dependências adiada. Execute novamente para retomar.")
            if sys.platform == "darwin" and not shutil.which("brew"):
                arch = "arm64" if platform.machine() == "arm64" else "amd64"
                with tempfile.TemporaryDirectory() as folder:
                    image = Path(folder) / "Docker.dmg"
                    urllib.request.urlretrieve(f"https://desktop.docker.com/mac/main/{arch}/Docker.dmg", image)
                    mount = Path(folder) / "mounted"
                    self.run(["hdiutil", "attach", str(image), "-mountpoint", str(mount), "-nobrowse"])
                    try:
                        self.run(["sudo", "ditto", str(mount / "Docker.app"), "/Applications/Docker.app"])
                    finally:
                        self.run(["hdiutil", "detach", str(mount)], check=False)
            elif os.name == "nt":
                self.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ROOT / "installer" / "windows-prerequisites.ps1")])
                self.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ROOT / "scripts" / "doctor.ps1"), "-Install"], check=False)
                # Refresh Python process PATH after a Desktop installation.
                candidate = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Docker/Docker/resources/bin/docker.exe"
                if candidate.is_file():
                    self.docker = [str(candidate)]
            else:
                self.run(["bash", str(ROOT / "scripts" / "doctor.sh"), "--install"], check=False)
        if self.run([*self.docker, "info"], capture=True, check=False, timeout=30).returncode:
            if sys.platform == "darwin":
                self.run(["open", "-a", "Docker"])
                print("Conclua as permissões/termos do Docker Desktop quando solicitado.")
            elif os.name == "nt":
                desktop = Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "Docker/Docker/Docker Desktop.exe"
                if desktop.is_file():
                    self.run(["powershell", "-NoProfile", "-Command", "Start-Process -FilePath '" + str(desktop).replace("'", "''") + "' -WindowStyle Hidden"])
                print("Se o Docker pedir WSL 2 ou reinicialização, conclua e execute novamente. Guia: https://docs.docker.com/desktop/setup/install/windows-install/")
            elif os.name != "nt":
                if shutil.which("sudo") and confirm("Usar sudo para acessar/iniciar o Docker local"):
                    self.docker = ["sudo", self.docker[0]]
                    self.run(["sudo", "systemctl", "start", "docker"], check=False)
                elif hasattr(os, "geteuid") and os.geteuid() == 0:
                    self.run(["systemctl", "start", "docker"], check=False)
            print("Aguardando Docker ficar disponível (até 3 minutos)…")
            for _ in range(36):
                if self.run([*self.docker, "info"], capture=True, check=False, timeout=10).returncode == 0:
                    break
                time.sleep(5)
            else:
                raise InstallError("Docker ainda indisponível. Conclua a configuração do Docker/WSL e execute novamente; não é preciso preencher tudo outra vez.")
        info = json.loads(self.run([*self.docker, "info", "--format", "{{json .}}"], capture=True).stdout)
        if info.get("OSType") != "linux":
            raise InstallError("Selecione containers Linux no Docker Desktop.")
        context = json.loads(self.run([*self.docker, "context", "inspect"], capture=True).stdout)[0]
        host = os.environ.get("DOCKER_HOST") or context.get("Endpoints", {}).get("docker", {}).get("Host", "")
        if not host.startswith(("unix://", "npipe://")):
            raise InstallError("O assistente requer Docker local; contexto remoto detectado. Execute no próprio servidor ou escolha um contexto local.")
        if self.run([*self.docker, "compose", "version"], capture=True, check=False).returncode:
            raise InstallError("Compose v2+ ausente. Execute scripts/doctor com a opção de instalação e retome.")

    def check_conflicts(self):
        project = self.values["COMPOSE_PROJECT_NAME"]
        existing = self.run([*self.docker, "ps", "-a", "--filter", f"label=com.docker.compose.project={project}", "--format", "{{.ID}}"], capture=True).stdout.split()
        volumes = self.run([*self.docker, "volume", "ls", "--filter", f"label=com.docker.compose.project={project}", "--format", "{{.Name}}"], capture=True).stdout.split()
        if (existing or volumes) and not self.resources_owned:
            raise InstallError("Já há containers com esse nome de projeto. Use outro nome; o assistente não assumirá uma instalação desconhecida.")
        owned = set()
        for container in existing:
            data = json.loads(self.run([*self.docker, "inspect", container], capture=True).stdout)[0]
            workdir = data.get("Config", {}).get("Labels", {}).get("com.docker.compose.project.working_dir")
            if workdir and Path(workdir).resolve() != ROOT.resolve():
                raise InstallError("Projeto Docker pertence a outra pasta. Escolha um nome diferente com --reconfigure.")
            for bindings in (data.get("NetworkSettings", {}).get("Ports", {}) or {}).values():
                for binding in bindings or []:
                    owned.add(int(binding["HostPort"]))
        ports = [int(self.values[key]) for key in ["DMFLOW_APP_PORT", "DMFLOW_API_PORT", "DMFLOW_MINIO_PORT"]]
        if self.values.get("DMFLOW_INSTALL_MODE") == "vps" and self.values.get("DMFLOW_PROXY") == "caddy":
            ports += [80, 443]
        for port in ports:
            if port not in owned and not port_available(port, "0.0.0.0"):
                raise InstallError(f"Porta {port} ocupada por outro serviço. Nada foi parado. Use --reconfigure para escolher outras portas ou proxy external.")

    def check_dns(self):
        if self.values.get("DMFLOW_INSTALL_MODE") != "vps":
            return
        for key in ["DMFLOW_APP_DOMAIN", "DMFLOW_API_DOMAIN"]:
            host = self.values.get(key)
            if not host:
                raise InstallError("Domínio pendente. Configuração salva; compre/configure o domínio e execute com --reconfigure.")
            try:
                addresses = {item[4][0] for item in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
            except socket.gaierror:
                raise InstallError(f"DNS de {host} ainda não resolve. Crie o registro A para {self.values['DMFLOW_VPS_IP']} e retome.") from None
            if addresses != {self.values["DMFLOW_VPS_IP"]}:
                raise InstallError(f"DNS de {host} não aponta exclusivamente ao IPv4 informado. Confira A, remova AAAA incorreto e use Somente DNS no Cloudflare; depois retome.")

    def start(self):
        self.ensure_docker()
        self.check_conflicts()
        self.check_dns()
        self.resources_owned = True
        self.compose("config", "--quiet", capture=True)
        print("Compilando as imagens. A primeira instalação pode levar vários minutos.")
        self.compose("build")
        self.compose("up", "-d", "--wait", "--wait-timeout", "180", "postgres", "redis", "minio")
        if self.values.get("DMFLOW_INSTALL_MODE") == "vps":
            network = f"{self.values['COMPOSE_PROJECT_NAME']}_default"
            data = json.loads(self.run([*self.docker, "network", "inspect", network], capture=True).stdout)[0]
            self.values["TRUSTED_PROXY_CIDRS"] = ",".join(item["Subnet"] for item in data["IPAM"]["Config"] if "Subnet" in item)
            save_configuration(self.values)
        # Explicit, repeatable one-off migration/seed. Does not delete volumes.
        self.compose("run", "--rm", "--no-deps", "migrate")
        services = ["backend", "worker", "frontend"]
        if self.values.get("DMFLOW_INSTALL_MODE") == "vps" and self.values.get("DMFLOW_PROXY") == "caddy":
            services.append("caddy")
        self.compose("up", "-d", "--wait", "--wait-timeout", "240", *services)
        self.verify()
        if (self.values.get("RESEND_API_KEY") or self.values.get("GMAIL_APP_PASSWORD")) and confirm("Enviar e-mail de teste para o administrador"):
            script = "const {sendTransactionalEmail}=require('./dist/lib/email');sendTransactionalEmail(process.env.DASHBOARD_ADMIN_EMAIL,'DMFlow instalado','<p>Instalação concluída. Abra o painel e peça seu link de login.</p>').then(()=>console.log('E-mail aceito pelo provedor.')).catch(()=>{console.error('Falha no provedor. Confira remetente/chave/senha.');process.exitCode=1})"
            if self.compose("exec", "-T", "backend", "node", "-e", script, check=False).returncode:
                return ["Envio de e-mail de teste falhou; revise o provedor antes de fazer login."]
        return []

    def verify(self):
        self.compose("ps")
        # Verify the seed without exposing DB credentials or generating sessions.
        script = "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.findUnique({where:{email:process.env.DASHBOARD_ADMIN_EMAIL},include:{memberships:true}}).then(u=>{if(!u||!u.memberships.some(m=>m.role==='OWNER'))throw Error('Administrador não criado');console.log('Administrador e workspace confirmados.')}).catch(()=>{console.error('Falha ao conferir administrador.');process.exitCode=1}).finally(()=>p.$disconnect())"
        self.compose("exec", "-T", "backend", "node", "-e", script)
        storage = "const {saveMedia,loadMedia,removeMedia}=require('@dmflow/media');const key='installer-health/'+require('crypto').randomUUID()+'.txt';(async()=>{let created=false;try{await saveMedia(key,{bytes:Buffer.from('dmflow-health'),contentType:'text/plain',extension:'txt',optimized:false});created=true;if((await loadMedia(key)).toString()!=='dmflow-health')throw Error('Leitura inválida');console.log('Armazenamento de mídia confirmado.')}finally{if(created)await removeMedia(key)}})().catch(()=>{console.error('Armazenamento indisponível. Confira MinIO/bucket/credenciais.');process.exitCode=1})"
        self.compose("exec", "-T", "backend", "node", "-e", storage)
        for url in [f"http://127.0.0.1:{self.values['DMFLOW_API_PORT']}/health", f"http://127.0.0.1:{self.values['DMFLOW_APP_PORT']}"]:
            with urllib.request.urlopen(url, timeout=15) as response:
                if response.status != 200:
                    raise InstallError("Healthcheck HTTP não passou.")
        if self.values.get("DMFLOW_INSTALL_MODE") == "vps":
            if self.values.get("DMFLOW_PROXY") == "external":
                print("Serviços locais prontos; configure o proxy existente conforme LEIA-ME.txt.")
                return
            print("Aguardando HTTPS válido para os dois domínios (até 3 minutos)…")
            for _ in range(36):
                try:
                    for url in [self.values["PUBLIC_APP_URL"], self.values["PUBLIC_API_URL"] + "/health"]:
                        with urllib.request.urlopen(url, timeout=8) as response:
                            if response.status != 200:
                                raise OSError("HTTP não saudável")
                    return
                except (OSError, urllib.error.URLError):
                    time.sleep(5)
            raise InstallError("HTTPS ainda não passou. Confira DNS e portas TCP 80/443 no provedor/firewall. Serviços e credenciais foram preservados; retome após corrigir.")


def save_configuration(values):
    validate_secrets(values)
    env_path = ROOT / ".env"
    if env_path.exists():
        # Preserve one private recovery copy on each change, never commit it.
        before = env_path.read_text(encoding="utf-8-sig")
        if before != serialize_env(values):
            write_private(PRIVATE / ("env-backup-" + datetime.now().strftime("%Y%m%d-%H%M%S-%f") + ".txt"), before)
    write_private(env_path, serialize_env(values))
    write_private(PRIVATE / "credenciais.txt", "DMFlow — documento privado de recuperação\nNão publique este arquivo. Preserve a chave de criptografia junto com o backup do banco.\n\n" + serialize_env(values))
    local = values.get("DMFLOW_INSTALL_MODE") == "local"
    files = "-f docker-compose.yml" + (" -f infra/compose.installer-https.yml" if not local and values.get("DMFLOW_PROXY") == "caddy" else "")
    prefix = f"docker compose --project-name {values['COMPOSE_PROJECT_NAME']} --env-file .env {files}"
    guide = f"""DMFlow — acesso e operação
Pasta: {ROOT}
Painel: {values.get('PUBLIC_APP_URL') or 'domínio pendente'}/login
Administrador: {values.get('DASHBOARD_ADMIN_EMAIL')}
Login por link de e-mail; não existe senha de administrador.
Segredos: .env e .dmflow-install/credenciais.txt (privados).
Inventário: .dmflow-install/inventario.json (sem credenciais).

Na pasta do aplicativo:
{prefix} ps -a
{prefix} logs --tail=100 backend worker
{prefix} stop
{prefix} start
Retomar/configurar: execute novamente setup.ps1/setup.sh; use -Reconfigure/--reconfigure para alterar respostas.
Não use down -v: isso apaga os volumes de dados.
Antes de atualizar: faça backup do PostgreSQL, MinIO e da configuração; veja docs/23-operacao-backup-e-diagnostico.md.

Proxy externo (somente se escolhido):
{values.get('DMFLOW_APP_DOMAIN', 'painel')} -> http://127.0.0.1:{values['DMFLOW_APP_PORT']}
{values.get('DMFLOW_API_DOMAIN', 'api')} -> http://127.0.0.1:{values['DMFLOW_API_PORT']}
Se o proxy estiver em container, localhost é o próprio proxy: conecte-o à rede {values['COMPOSE_PROJECT_NAME']}_default e use frontend:3000 e backend:4000.
Configure HTTPS válido e preserve Host/X-Forwarded-For. Não exponha PostgreSQL/Redis/MinIO publicamente.
"""
    write_private(PRIVATE / "LEIA-ME.txt", guide)


def main(argv=None):
    PRIVATE.mkdir(exist_ok=True)
    private_path(PRIVATE, directory=True)
    with installation_lock():
        return run_assistant(argv)


def run_assistant(argv=None):
    parser = argparse.ArgumentParser(description="DMFlow: inventariar, configurar e instalar")
    parser.add_argument("--check", action="store_true", help="salvar inventário sem configurar/instalar")
    parser.add_argument("--configure-only", action="store_true", help="gerar configuração sem instalar dependências/subir serviços")
    parser.add_argument("--reconfigure", action="store_true", help="revisar respostas preservando chaves")
    parser.add_argument("--import-env", action="store_true", help="adotar configuração existente após confirmação")
    parser.add_argument("--mode", choices=["local", "vps"])
    args = parser.parse_args(argv)
    PRIVATE.mkdir(exist_ok=True)
    private_path(PRIVATE, directory=True)
    report = inventory()
    write_private(PRIVATE / "inventario.json", json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print(f"DMFlow: {report['os']} {report['architecture']}, RAM {report['memory_gb']} GB, disco livre {report['disk_free_gb']} GB")
    for name, status in report["tools"].items():
        print(f"  {name}: {status['version'] if status['installed'] else 'ausente'}")
    print("Portas em uso:", report["ports_in_use"], "| Inventário salvo em", PRIVATE / "inventario.json")
    if args.check:
        return 0
    if report["disk_free_gb"] < 10 and not args.configure_only:
        raise InstallError("Libere pelo menos 10 GB antes de compilar as imagens (recomendado: 20 GB ou mais).")
    if report["memory_gb"] is not None and report["memory_gb"] < 4 and not args.configure_only:
        if not confirm("Memória abaixo de 4 GB; o build pode falhar. Recomendamos 8 GB. Continuar"):
            return 2
    values = read_env(ROOT / ".env")
    state_path = PRIVATE / "state.json"
    managed = state_path.exists()
    previous_state = json.loads(state_path.read_text(encoding="utf-8")) if managed else {}
    if values and not managed:
        if not args.import_env or not confirm("Adotar .env existente sem trocar nenhuma chave/senha"):
            raise InstallError(".env existente preservado. Para adotar, faça backup e execute com --import-env.")
        validate_secrets(values)
    elif not values and managed:
        raise InstallError(".env de uma instalação existente ausente. Restaure credenciais.txt/backup; não serão geradas novas chaves.")
    elif not values:
        values = generate_secrets({})
    if not managed or args.reconfigure or (args.mode and args.mode != values.get("DMFLOW_INSTALL_MODE")):
        values = configure(values, args.mode)
    save_configuration(values)
    owned = (previous_state.get("resources_owned", False) and previous_state.get("project") == values["COMPOSE_PROJECT_NAME"]) or args.import_env
    state = {"version": 1, "phase": "configured", "project": values["COMPOSE_PROJECT_NAME"], "mode": values["DMFLOW_INSTALL_MODE"], "resources_owned": owned}
    write_private(state_path, json.dumps(state, indent=2) + "\n")
    pending = pending_configuration(values)
    write_private(PRIVATE / "pendencias.txt", "\n".join("- " + item for item in pending) + "\n")
    if args.configure_only:
        print("Configuração e credenciais salvas. Nenhum serviço foi iniciado.")
        return 0
    try:
        installer = Installer(values, resources_owned=owned)
        pending += installer.start()
        state["phase"] = "installed"
    except (InstallError, OSError, subprocess.SubprocessError, ValueError) as error:
        state["phase"] = "pending"
        pending.insert(0, installer.redact(str(error)))
        try:
            print("Diagnóstico dos serviços desta instalação (segredos ocultos):")
            installer.compose("ps", "-a", check=False)
            installer.compose("logs", "--tail=60", "backend", "worker", "frontend", "migrate", check=False)
            for service in ["backend", "frontend", "minio"]:
                container = installer.compose("ps", "-q", service, capture=True, check=False).stdout.strip()
                if container:
                    installer.run([*installer.docker, "inspect", "--format", "{{json .State.Health}}", container], check=False)
        except (OSError, InstallError, subprocess.SubprocessError):
            pass
        raise InstallError(pending[0]) from None
    finally:
        state["resources_owned"] = installer.resources_owned
        write_private(state_path, json.dumps(state, indent=2) + "\n")
        write_private(PRIVATE / "pendencias.txt", "\n".join("- " + item for item in pending) + "\n")
    if values.get("DMFLOW_PROXY") == "external" and values["DMFLOW_INSTALL_MODE"] == "vps":
        print("\nServiços verificados localmente. Acesso público depende da configuração do proxy existente.")
    else:
        print("\nAplicativo instalado e verificado. Painel:", values["PUBLIC_APP_URL"] + "/login")
    print("Credenciais e instruções:", PRIVATE)
    print("Pendências de serviços externos:")
    for item in pending:
        print("-", item)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (InstallError, OSError, subprocess.SubprocessError, ValueError) as error:
        print(f"\nInstalação pendente: {error}", file=sys.stderr)
        sys.exit(1)
    except (KeyboardInterrupt, EOFError):
        print("\nAssistente interrompido. Execute novamente para continuar.", file=sys.stderr)
        sys.exit(2)
