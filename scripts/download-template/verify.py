"""Verify the downloaded sources and load every scenario without calling a model."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parent
contents = json.loads((root / "CONTENTS.json").read_text())
for name, expected in contents["files"].items():
    actual = hashlib.sha256((root / name).read_bytes()).hexdigest()
    if actual != expected:
        raise SystemExit(f"Changed or damaged file: {name}")
from factorybench.release import load_release
manifest, scenarios = load_release(root / "unhuman-bench", "{{VERSION}}".removeprefix("v"))
print(f"Verified {len(scenarios)} scenarios / {manifest['totals']['episodes']} episodes ({contents['version']}).")
