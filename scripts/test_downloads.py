"""Downloads must remain complete, immutable and free of local state."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]


class DownloadTests(unittest.TestCase):
    def test_archives_match_metadata_and_contain_only_recorded_sources(self):
        releases = json.loads((ROOT / "src/data/downloads.json").read_text())
        for version, release in releases.items():
            with self.subTest(version=version):
                path = ROOT / "public/downloads" / release["file"]
                self.assertEqual(path.stat().st_size, release["bytes"])
                self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), release["sha256"])
                with zipfile.ZipFile(path) as archive:
                    prefix = f"unhuman-bench-{version}/"
                    contents = json.loads(archive.read(prefix + "CONTENTS.json"))
                    self.assertEqual(set(archive.namelist()), {prefix + name for name in contents["files"]} | {prefix + "CONTENTS.json"})
                    for name, digest in contents["files"].items():
                        parts = PurePosixPath(name).parts
                        self.assertFalse(PurePosixPath(name).is_absolute())
                        self.assertFalse(set(parts) & {"..", ".env", ".git", "cache", "results", "__pycache__"}, name)
                        self.assertEqual(hashlib.sha256(archive.read(prefix + name)).hexdigest(), digest, name)
                    readme = archive.read(prefix + "README.md").decode()
                    self.assertNotIn("{{VERSION", readme)
                    self.assertIn(f"--release {version[1:]}", readme)

    def test_packaged_companies_match_website_and_pinned_release(self):
        releases = json.loads((ROOT / "src/data/downloads.json").read_text())
        for version, release in releases.items():
            with zipfile.ZipFile(ROOT / "public/downloads" / release["file"]) as archive:
                base = f"unhuman-bench-{version}/unhuman-bench/{version}/"
                manifest = json.loads(archive.read(base + "manifest.json"))
                catalog = json.loads((ROOT / "public/company-files" / version / "catalog.json").read_text())
                self.assertEqual({s["id"] for s in manifest["scenarios"]}, {s["id"] for s in catalog})
                self.assertEqual(manifest["totals"]["scenarios"], release["companies"])
                self.assertEqual(manifest["totals"]["episodes"], release["episodes"])
                for scenario in manifest["scenarios"]:
                    prefix = base + f"scenarios/{scenario['id']}/"
                    digest = hashlib.sha256()
                    for name in sorted(n for n in archive.namelist() if n.startswith(prefix)):
                        digest.update(name[len(prefix):].encode() + b"\0")
                        digest.update(hashlib.sha256(archive.read(name)).digest())
                    self.assertEqual(digest.hexdigest(), scenario["hash"], scenario["id"])


if __name__ == "__main__":
    unittest.main()
