"""Download a complete source snapshot without requiring Git. Python 3.9+."""
import argparse
import io
import os
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

REPOSITORY = "ricardosoli777/DmFlow"


def extract_snapshot(data, destination):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        total = 0
        for item in archive.infolist():
            parts = PurePosixPath(item.filename).parts
            if not parts or ".." in parts or "\\" in item.filename or item.filename.startswith("/"):
                raise ValueError("Caminho inválido no pacote")
            if (item.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError("Link simbólico não permitido no pacote")
            relative = Path(*parts[1:])
            target = destination / relative
            if not target.resolve().is_relative_to(destination.resolve()):
                raise ValueError("Caminho fora da instalação")
            total += item.file_size
            if total > 300_000_000:
                raise ValueError("Pacote excede o limite de extração")
            if item.is_dir():
                target.mkdir(parents=True, exist_ok=True)
            elif len(parts) > 1:
                target.parent.mkdir(parents=True, exist_ok=True)
                with archive.open(item) as source, target.open("wb") as output:
                    shutil.copyfileobj(source, output)


def main():
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--directory", default=str(Path.home() / "DmFlow"))
    args, remaining = parser.parse_known_args()
    target = Path(args.directory).expanduser().resolve()
    if target.exists() and any(target.iterdir()):
        if not (target / "installer" / "install.py").is_file():
            raise ValueError("Pasta ocupada por outro conteúdo. Use --directory com uma pasta vazia.")
        print("Instalação existente: código e dados preservados. Retomando o assistente.")
    else:
        # Resolve main once, then fetch the exact immutable commit (not a moving ZIP).
        request = urllib.request.Request(f"https://api.github.com/repos/{REPOSITORY}/commits/main", headers={"User-Agent": "DMFlow-Installer"})
        with urllib.request.urlopen(request, timeout=30) as response:
            import json
            commit = json.load(response)["sha"]
        import re
        if not re.fullmatch(r"[0-9a-f]{40}", commit):
            raise ValueError("Referência GitHub inválida")
        print(f"Baixando DMFlow {commit[:12]} para {target}")
        with urllib.request.urlopen(f"https://codeload.github.com/{REPOSITORY}/zip/{commit}", timeout=120) as response:
            data = response.read(100_000_001)
        if len(data) > 100_000_000:
            raise ValueError("Download excede o limite")
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=target.parent, prefix=".dmflow-download-") as folder:
            stage = Path(folder)
            extract_snapshot(data, stage)
            if not (stage / "installer" / "install.py").is_file():
                raise ValueError("Pacote sem instalador")
            (stage / ".dmflow-source").write_text(commit + "\n", encoding="utf-8")
            if target.exists():
                target.rmdir()  # Only the empty target verified above.
            stage.rename(target)
            # TemporaryDirectory cleanup tolerates its directory having been renamed.
    return subprocess.call([sys.executable, str(target / "installer" / "install.py"), *remaining], cwd=target)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError) as error:
        print(f"Não foi possível preparar a instalação: {error}", file=sys.stderr)
        sys.exit(1)
