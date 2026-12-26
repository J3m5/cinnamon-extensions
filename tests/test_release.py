"""Exercise the distribution commands without using any installed extension."""

import hashlib
import json
import shutil
import stat
import subprocess
import sys
import tempfile
import unittest
import warnings
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
TOOL = ROOT / "packages/cinnamon-tooling/extension.py"


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.work = Path(temp.name)

    def build(self, name):
        extension = ROOT / "extensions" / name
        self.project = self.work / name
        shutil.copytree(extension / "resources", self.project / "resources")
        shutil.copyfile(extension / "package.json", self.project / "package.json")
        package = json.loads((self.project / "package.json").read_text())
        self.tag = "v" + package["version"]
        self.uuid = package["cinnamon"]["uuid"]
        self.archive = self.project / "dist" / (self.uuid + ".zip")
        self.output = self.project / "dist/release" / self.tag
        self.asset = self.output / f"{package['name']}-{self.tag}.zip"
        script = self.project / "dist/bundle/extension.js"
        script.parent.mkdir(parents=True)
        script.write_text("function init() {}\nfunction enable() {}\nfunction disable() {}\n")
        self.command("assemble")
        self.command("package")

    def command(self, *args, reject=False):
        result = subprocess.run(
            [sys.executable, TOOL, *args], cwd=self.project, capture_output=True, text=True
        )
        if reject:
            self.assertNotEqual(result.returncode, 0, args)
            self.assertFalse(self.output.exists())
        else:
            self.assertEqual(result.returncode, 0, result.stderr)

    def test_exact_assets_and_checksums(self):
        for name in ("locked-power", "window-memory"):
            with self.subTest(name=name):
                self.build(name)
                self.command("release", self.tag)
                data = self.archive.read_bytes()
                self.assertEqual(self.asset.read_bytes(), data)
                self.assertEqual(
                    (self.output / "SHA256SUMS").read_text(),
                    f"{hashlib.sha256(data).hexdigest()}  {self.asset.name}\n",
                )
                files = ["extension.js", "metadata.json", f"locale/fr/LC_MESSAGES/{self.uuid}.mo"]
                if name == "window-memory":
                    files.append("settings-schema.json")
                with zipfile.ZipFile(self.asset) as bundle:
                    self.assertCountEqual(bundle.namelist(), [f"{self.uuid}/{f}" for f in files])

    def test_rejects_wrong_tags(self):
        self.build("locked-power")
        for tag in ("v9.9.9", self.tag + "-rc.1", self.tag + "/extra"):
            with self.subTest(tag=tag):
                self.command("release", tag, reject=True)

    def test_rejects_incomplete_or_changed_archive(self):
        self.build("window-memory")
        with zipfile.ZipFile(self.archive) as bundle:
            entries = [(item, bundle.read(item)) for item in bundle.infolist()]
        metadata = next(pair for pair in entries if pair[0].filename.endswith("/metadata.json"))
        cases = {
            "metadata only": [metadata],
            "duplicate": [*entries, metadata],
            "unexpected": [*entries, ("debug.txt", b"debug")],
        }
        for item, _ in entries:
            cases["missing " + item.filename] = [pair for pair in entries if pair[0] != item]
            cases["stale " + item.filename] = [
                (info, data + b" " if info == item else data) for info, data in entries
            ]
        for label, files in cases.items():
            with self.subTest(case=label), warnings.catch_warnings():
                warnings.filterwarnings("ignore", message="Duplicate name:")
                with zipfile.ZipFile(self.archive, "w") as bundle:
                    for item, data in files:
                        bundle.writestr(item, data)
                self.command("release", self.tag, reject=True)

    def test_rejects_unreadable_archive(self):
        self.build("locked-power")
        self.archive.write_bytes(self.archive.read_bytes()[:20])
        self.command("release", self.tag, reject=True)

    def test_requires_window_memory_schema(self):
        self.build("window-memory")
        (self.project / "resources/settings-schema.json").unlink()
        self.command("assemble", reject=True)

    def test_rejects_empty_script(self):
        self.build("locked-power")
        (self.project / "dist/bundle/extension.js").write_text("   ")
        self.command("assemble", reject=True)

    def test_rejects_non_regular_file(self):
        self.build("locked-power")
        with zipfile.ZipFile(self.archive) as bundle:
            entries = [(item, bundle.read(item)) for item in bundle.infolist()]
        with zipfile.ZipFile(self.archive, "w") as bundle:
            for info, data in entries:
                if info.filename.endswith("/extension.js"):
                    info.external_attr = (stat.S_IFLNK | 0o777) << 16
                bundle.writestr(info, data)
        self.command("release", self.tag, reject=True)
