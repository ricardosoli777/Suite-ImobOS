"""Validador determinístico do manifesto de versões e digests (MP-007).

Modo padrão (offline/sandbox):
- Zero tags :latest em thirdPartyImages, baseImages e sourceBuiltImages.
- Digests válidos (^sha256:[0-9a-f]{64}$).
- Cobertura linux/amd64 e linux/arm64 em todas as imagens de registro oficiais.
- Consistência postgresCommonImage == thirdPartyImages[postgres].
- Validação de todos os baseImageRefs em sourceBuiltImages.
- Recálculo SHA-256 de todos os Dockerfiles, scripts, patches e lockfiles locais.
- Integridade dos 17 artefatos do plano aprovado e dos 3.505 arquivos originais.

Flag opcional --online:
- Reconsulta ao vivo os registries OCI (requer acesso de rede).
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
MANIFEST_PATH = ROOT / "infrastructure/releases/manifest.json"
ARTIFACT_MANIFEST_PATH = ROOT / "docs/master-plan/_evidence/artifact-sha256.json"
BASELINE_PATH = ROOT / "docs/fase-001/evidencias/baseline-files.json"
OUTPUT_PATH = ROOT / "docs/master-plan/_evidence/mp-007-verification.json"

DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
ACCEPT = ", ".join([
    "application/vnd.oci.image.index.v1+json",
    "application/vnd.docker.distribution.manifest.list.v2+json",
    "application/vnd.oci.image.manifest.v1+json",
    "application/vnd.docker.distribution.manifest.v2+json",
])


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def check_no_latest(label: str, value: str | None) -> None:
    if value is None:
        return
    assert ":latest" not in value.lower() and value.strip().lower() != "latest", (
        f"Tag mutável ':latest' proibida em {label}: {value}"
    )


def fetch_online_digest(registry: str, repo: str, ref: str) -> str:
    headers = {"Accept": ACCEPT}
    if registry == "registry-1.docker.io":
        tok_url = f"https://auth.docker.io/token?service=registry.docker.io&scope=repository:{repo}:pull"
        for attempt in range(3):
            try:
                with urllib.request.urlopen(tok_url, timeout=15) as r:
                    token = json.loads(r.read().decode())["token"]
                headers["Authorization"] = f"Bearer {token}"
                break
            except Exception:
                if attempt == 2:
                    raise
                time.sleep(1.5 * (attempt + 1))
    url = f"https://{registry}/v2/{repo}/manifests/{ref}"
    req = urllib.request.Request(url, headers=headers)
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.headers.get("Docker-Content-Digest", "")
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
    raise RuntimeError(f"Falha ao consultar {registry}/{repo}:{ref}")


def main() -> int:
    online = "--online" in sys.argv[1:]
    manifest = json.loads(MANIFEST_PATH.read_text("utf-8"))
    artifact_manifest = json.loads(ARTIFACT_MANIFEST_PATH.read_text("utf-8"))
    baseline = json.loads(BASELINE_PATH.read_text("utf-8-sig"))["files"]

    # 1. Validar manifesto aprovado (17 arquivos)
    mp_dir = ROOT / "docs/master-plan"
    for entry in artifact_manifest["artifacts"] + artifact_manifest["evidence"]:
        p = mp_dir / entry["path"]
        assert p.exists() and sha256_file(p) == entry["sha256"] and p.stat().st_size == entry["bytes"], (
            f"Manifesto aprovado violado em {entry['path']}"
        )
    approved_count = len(artifact_manifest["artifacts"]) + len(artifact_manifest["evidence"])

    # 2. Validar 3.505 arquivos originais intactos
    assert len(baseline) == 3505
    for item in baseline:
        p = ROOT / item["path"]
        assert p.exists() and sha256_file(p) == item["sha256"], f"Original alterado: {item['path']}"

    # 3. Validar thirdPartyImages e baseImages
    all_reg_images = []
    for section in ("thirdPartyImages", "baseImages"):
        for img in manifest[section]:
            iid = img["id"]
            check_no_latest(f"{section}.{iid}.tag", img.get("tag"))
            check_no_latest(f"{section}.{iid}.image", img.get("image"))
            check_no_latest(f"{section}.{iid}.pinnedRef", img.get("pinnedRef"))
            assert DIGEST_RE.match(img["indexDigest"]), f"indexDigest inválido em {iid}: {img['indexDigest']}"
            plats = img["platformDigests"]
            assert "linux/amd64" in plats and DIGEST_RE.match(plats["linux/amd64"]), f"linux/amd64 ausente/inválido em {iid}"
            arm_key = "linux/arm64/v8" if "linux/arm64/v8" in plats else "linux/arm64" if "linux/arm64" in plats else None
            assert arm_key and DIGEST_RE.match(plats[arm_key]), f"linux/arm64 ausente/inválido em {iid}"
            assert img["indexDigest"] in img["pinnedRef"], f"pinnedRef não contém indexDigest em {iid}"
            if online:
                ref = img["tag"] if img.get("tag") else img["indexDigest"]
                live_digest = fetch_online_digest(img["registry"], img["repository"], ref)
                assert live_digest == img["indexDigest"], (
                    f"Digest remoto divergiu para {iid}: live={live_digest} != manifest={img['indexDigest']}"
                )
            all_reg_images.append((section, iid, arm_key))

    # 4. Consistência postgresCommonImage
    pg_common = manifest["postgresCommonImage"]
    pg_entry = next(x for x in manifest["thirdPartyImages"] if x["id"] == "postgres")
    assert pg_common["indexDigest"] == pg_entry["indexDigest"], "postgresCommonImage diverge de thirdPartyImages[postgres]"
    assert pg_common["platformDigests"] == pg_entry["platformDigests"], "platformDigests PG divergem"

    # 5. Validar sourceBuiltImages + SHA-256 de todos os arquivos locais referenciados
    base_ids = {b["id"] for b in manifest["baseImages"]}
    local_hashes_checked = 0
    for src_img in manifest["sourceBuiltImages"]:
        sid = src_img["id"]
        check_no_latest(f"sourceBuiltImages.{sid}.id", sid)
        for bref in src_img.get("baseImageRefs", []):
            assert bref in base_ids, f"baseImageRef desconhecido em {sid}: {bref}"
        if src_img.get("dockerfile"):
            dp = ROOT / src_img["dockerfile"]
            assert dp.exists(), f"Dockerfile ausente: {src_img['dockerfile']}"
            assert sha256_file(dp) == src_img["dockerfileSha256"], f"SHA Dockerfile divergente: {src_img['dockerfile']}"
            local_hashes_checked += 1
        if src_img.get("buildScript"):
            sp = ROOT / src_img["buildScript"]
            assert sp.exists(), f"Script ausente: {src_img['buildScript']}"
            assert sha256_file(sp) == src_img["buildScriptSha256"], f"SHA script divergente: {src_img['buildScript']}"
            local_hashes_checked += 1
        for patch in src_img.get("patches", []):
            pp = ROOT / patch["path"]
            assert pp.exists(), f"Patch ausente: {patch['path']}"
            assert sha256_file(pp) == patch["sha256"], f"SHA patch divergente: {patch['path']}"
            local_hashes_checked += 1
        for lf in src_img.get("lockfiles", []):
            lp = ROOT / lf["path"]
            assert lp.exists(), f"Lockfile ausente: {lf['path']}"
            assert sha256_file(lp) == lf["sha256"], f"SHA lockfile divergente: {lf['path']}"
            local_hashes_checked += 1

    # 6. Confirmar arquivos de tags legadas existem
    for finding in manifest["legacyMutableTagFindings"]:
        fp = ROOT / finding["file"]
        assert fp.exists(), f"Arquivo de finding legado ausente: {finding['file']}"

    output = {
        "schemaVersion": "1.0.0",
        "taskId": "MP-007",
        "verifiedAt": datetime.now(timezone.utc).isoformat(),
        "onlineRevalidation": online,
        "zeroLatestViolations": 0,
        "thirdPartyImagesVerified": len(manifest["thirdPartyImages"]),
        "baseImagesVerified": len(manifest["baseImages"]),
        "multiArchVerifiedCount": len(all_reg_images),
        "postgresCommonConsistent": True,
        "sourceBuiltImagesVerified": len(manifest["sourceBuiltImages"]),
        "localArtifactHashesVerified": local_hashes_checked,
        "legacyMutableTagFindingsConfirmed": len(manifest["legacyMutableTagFindings"]),
        "approvedManifestIntact": True,
        "approvedManifestEntriesChecked": approved_count,
        "originalsIntact": f"{len(baseline)}/{len(baseline)}",
    }
    OUTPUT_PATH.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"MP-007 VERIFY OK | online={online} | zero_latest=True | "
        f"third_party={output['thirdPartyImagesVerified']} | base={output['baseImagesVerified']} | "
        f"multi_arch={output['multiArchVerifiedCount']}/{output['multiArchVerifiedCount']} | "
        f"source_built={output['sourceBuiltImagesVerified']} | "
        f"local_hashes={local_hashes_checked} | "
        f"approved_manifest={approved_count}/{approved_count} | originals=3505/3505"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
