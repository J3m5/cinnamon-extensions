"""Extract Mint GIR archives and compare generated types with the local adapter."""

import json
import os
import shutil
import subprocess as sp
import sysconfig
import tempfile
from pathlib import Path

root = Path.cwd()
output = root / "dist"
output.mkdir(exist_ok=True)


def run(*command):
    sp.run(command, check=True)


def generate():
    cli = root.parents[1] / "node_modules/.bin/ts-for-gir"
    version = sp.check_output(
        ["dpkg-query", "-W", "-f=${Version}", "gir1.2-meta-muffin-0.0"], text=True
    ).strip()
    run(
        "apt-get",
        "download",
        "libmuffin-dev=" + version,
        "gir1.2-glib-2.0-dev",
        "libgtk-3-dev",
        "libgraphene-1.0-dev",
        "libjson-glib-dev",
        "libpango1.0-dev",
        "libatk1.0-dev",
        "libcinnamon-desktop-dev",
        "libgdk-pixbuf-2.0-dev",
        "gir1.2-freedesktop-dev",
        "libharfbuzz-dev",
    )
    for package in Path.cwd().glob("*.deb"):
        run("dpkg-deb", "-x", package, "extracted")
    lib = Path("extracted/usr/lib") / sysconfig.get_config_var("MULTIARCH")
    run(
        cli,
        "generate",
        "Meta-0",
        "-g",
        lib / "muffin",
        lib / "gir-1.0",
        "extracted/usr/share/gir-1.0",
        "-o",
        "generated",
    )
    shutil.copyfile(root / "src/types/cinnamon.d.ts", "adapter.d.ts")
    shutil.copyfile(root / "scripts/gir-check.ts.in", "probe.ts")
    Path("tsconfig.json").write_text(
        json.dumps(
            {
                "compilerOptions": {
                    "strict": True,
                    "noEmit": True,
                    "skipLibCheck": True,
                    "types": [],
                    "module": "NodeNext",
                    "target": "ES2022",
                },
                "files": ["probe.ts", "generated/meta-0.d.ts"],
            }
        )
    )
    run(root.parents[1] / "node_modules/.bin/tsrs", "-p", "tsconfig.json")
    shutil.copytree("generated", output / "gir", dirs_exist_ok=True)
    print("Muffin", version, "adapter matches generated method signatures")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="cinnamon-gir-") as directory:
        os.chdir(directory)
        try:
            generate()
        finally:
            os.chdir(root)
