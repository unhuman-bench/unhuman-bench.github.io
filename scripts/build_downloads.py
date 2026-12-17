"""Build self-contained, versioned downloads from the three local source repositories.

Only tracked, allowlisted files are included; no credentials, caches or run results.
ZIP timestamps are fixed and every source file is recorded by SHA-256.
"""
from pathlib import Path
import argparse
import hashlib
import json
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def build(version, sources):
    if not version.startswith("v") or any(c not in "v0123456789." for c in version):
        raise ValueError("Expected a version such as v0.3")
    dataset = sources / "unhuman-bench"
    manifest = json.loads((dataset / version / "manifest.json").read_text())
    if "v" + manifest["release"] != version or not manifest["passed"]:
        raise ValueError("Release does not match or has not passed its checks")
    files = {}
    for repo, allowed in {
        "unhuman-bench": (version + "/", "LICENSE", "README.md"),
        "unhuman-bench-build": ("factorybench/", "pyproject.toml", "LICENSE", "README.md"),
        "unhuman-bench-run": ("fbrun/", "configs/providers.toml", "configs/models.toml", "pyproject.toml", "LICENSE", "README.md"),
    }.items():
        source = sources / repo
        tracked = subprocess.check_output(["git", "-C", str(source), "ls-files", "-z"]).decode().split("\0")
        for name in sorted(filter(None, tracked)):
            if not any(name.startswith(p) if p.endswith("/") else name == p for p in allowed):
                continue
            path = source / name
            if path.is_symlink() or any(p.startswith(".") or p == "__pycache__" for p in Path(name).parts):
                raise ValueError(f"Unexpected file in download: {repo}/{name}")
            files[f"{repo}/{name}"] = path.read_bytes()

    templates = ROOT / "scripts" / "download-template"
    for path in sorted(templates.iterdir()):
        files[path.name] = path.read_bytes().replace(b"{{VERSION}}", version.encode()).replace(b"{{VERSION_NUMBER}}", manifest["release"].encode())
    # These are the core runtime dependencies from the runner's lock; plotting is optional.
    lock = (sources / "unhuman-bench-run" / "requirements.lock").read_text().splitlines()
    runtime = {"pytest", "hypothesis", "iniconfig", "packaging", "pluggy", "Pygments", "sortedcontainers"}
    files["requirements.txt"] = ("\n".join(line for line in lock if line.split("==")[0] in runtime) + "\n").encode()
    checksums = {name: hashlib.sha256(content).hexdigest() for name, content in sorted(files.items())}
    files["CONTENTS.json"] = (json.dumps({"version": version, "files": checksums}, indent=2) + "\n").encode()
    # Refuse a partial or modified scenario snapshot before exposing a download.
    for scenario in manifest["scenarios"]:
        prefix = f"unhuman-bench/{version}/scenarios/{scenario['id']}/"
        digest = hashlib.sha256()
        for name in sorted(n for n in files if n.startswith(prefix)):
            digest.update(name[len(prefix):].encode() + b"\0")
            digest.update(hashlib.sha256(files[name]).digest())
        if digest.hexdigest() != scenario["hash"]:
            raise ValueError(f"Scenario hash mismatch: {scenario['id']}")
    out = ROOT / "public" / "downloads"
    out.mkdir(parents=True, exist_ok=True)
    filename = f"unhuman-bench-{version}.zip"
    target = out / filename
    with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name, content in sorted(files.items()):
            info = zipfile.ZipInfo(f"unhuman-bench-{version}/{name}", (2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = (0o100755 if name.endswith(".sh") else 0o100644) << 16
            archive.writestr(info, content)
    sha = hashlib.sha256(target.read_bytes()).hexdigest()
    (out / f"{filename}.sha256").write_text(f"{sha}  {filename}\n")
    metadata_path = ROOT / "src" / "data" / "downloads.json"
    metadata = json.loads(metadata_path.read_text()) if metadata_path.exists() else {}
    metadata[version] = {"file": filename, "bytes": target.stat().st_size, "sha256": sha,
                         "companies": manifest["totals"]["scenarios"], "episodes": manifest["totals"]["episodes"]}
    metadata_path.write_text(json.dumps(metadata, indent=2) + "\n")
    print(f"{filename}: {len(files)} files, {target.stat().st_size:,} bytes, {sha}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", default="v0.3")
    parser.add_argument("--sources", type=Path, default=ROOT.parent)
    args = parser.parse_args()
    build(args.version, args.sources)
