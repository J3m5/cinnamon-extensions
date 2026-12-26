"""Generate matching Mint declarations once and check the selected CJS loaders."""

import json
import os
import shutil
import subprocess as sp
import sys
import sysconfig
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
BIN = HERE.parents[1] / "node_modules/.bin"


def generate(work):
    def run(*command):
        sp.run(command, cwd=work, check=True)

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
    for package in work.glob("*.deb"):
        run("dpkg-deb", "-x", package, "extracted")
    lib = Path("extracted/usr/lib") / sysconfig.get_config_var("MULTIARCH")
    run(
        BIN / "ts-for-gir",
        "generate",
        "Meta-0",
        "-g",
        lib / "muffin",
        lib / "gir-1.0",
        "extracted/usr/share/gir-1.0",
        "-o",
        "generated",
    )
    return version


def check(work, project):
    # Compile the actual loader and its imports. Only the type-only namespace
    # binding changes, so no generated declarations enter the ordinary build.
    config = work / "tsconfig.json"
    shutil.copyfile(project / "scripts/gir-check.ts.in", work / "probe.ts")
    config.write_text(
        json.dumps(
            {
                "extends": str(project / "src/tsconfig.json"),
                "compilerOptions": {
                    "rootDir": os.path.commonpath([work, project]),
                    "paths": {
                        "#cinnamon-native": ["./native.d.ts"],
                        "#adapter": [str(project / "src/types/cinnamon.d.ts")],
                    },
                },
                "include": [],
                "files": ["probe.ts", "generated/meta-0.d.ts", str(project / "src/loader.ts")],
            }
        )
    )
    for compiler in ("tsrs", "tsc"):
        sp.run([BIN / compiler, "-p", config], cwd=work, check=True)
        print(project.name, compiler, "GIR check passed", flush=True)


def main(projects):
    with tempfile.TemporaryDirectory(prefix="cinnamon-gir-") as directory:
        work = Path(directory)
        version = generate(work)
        shutil.copyfile(HERE / "native.gir.d.ts.in", work / "native.d.ts")
        for project in projects:
            check(work, project)
        for project in projects:
            shutil.copytree(work / "generated", project / "dist/gir", dirs_exist_ok=True)
        print("Muffin", version, "verified", len(projects), "extension(s)")


if __name__ == "__main__":
    main([Path(arg).resolve() for arg in sys.argv[1:]] or [Path.cwd()])
