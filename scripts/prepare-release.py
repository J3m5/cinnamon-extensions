"""Stage exactly one already-built extension for a GitHub draft."""

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
name, _, tag = sys.argv[1].partition("/")
if not re.fullmatch(r"[a-z0-9-]+", name):
    raise SystemExit("Expected an extension slug followed by /vX.Y.Z")
project = root / "extensions" / name
if not (project / "package.json").is_file():
    raise SystemExit("Unknown extension")
subprocess.run(
    [sys.executable, root / "packages/cinnamon-tooling/extension.py", "release", tag],
    cwd=project,
    check=True,
)
package = json.loads((project / "package.json").read_text())
output = root / "dist/installation"
output.mkdir(parents=True, exist_ok=False)
for asset in (f"{package['name']}-{tag}.zip", "SHA256SUMS"):
    shutil.copyfile(project / "dist/release" / tag / asset, output / asset)
notes = project / "releases" / f"{tag}.md"
if notes.is_file():
    shutil.copyfile(notes, output / "notes.md")
