"""Run a task from one extension's directory or across the workspace."""

import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / "packages/cinnamon-tooling"
PROJECTS = {
    p.parent.name: p.parent
    for p in sorted((ROOT / "extensions").glob("*/package.json"))
}
DESKTOP = {"install", "reload", "enable", "disable", "uninstall", "status", "logs"}


def task(project, action):
    print(f"[{project.name}] {action}", flush=True)

    def run(*cmd):
        subprocess.run(cmd, cwd=project, check=True)

    def manage(command):
        run(sys.executable, TOOLS / "extension.py", command)

    if action in {
        "build",
        "package",
        "test:cjs",
        "test:integration",
        "test:nested",
        "test:native",
        "release:prepare",
        "install",
        "reload",
    }:
        run("pnpm", "run", "bundle")
        if action == "build":
            return
        run("cjs", "scripts/smoke.cjs")
        if action == "test:cjs":
            return
        integrate(run, project)
        if action == "test:integration":
            return
        manage("package")
        if action == "package":
            return
    if action == "ci:package":
        manage("package")
    elif action == "ci:native":
        run(sys.executable, "scripts/contracts.py")
        run("cjs", "scripts/smoke.cjs")
        integrate(run, project)
    elif action == "release:prepare":
        manage("release")
    elif action == "test:contracts":
        run(sys.executable, "scripts/contracts.py")
    elif action == "test:properties":
        run(
            "pnpm",
            "exec",
            "vp",
            "test",
            "run",
            *sorted((project / "tests").glob("*.property.test.ts")),
        )
    elif action == "test:live":
        if project.name != "window-memory":
            raise SystemExit("Live GTK probes are only available for Window Memory")
        os.environ["PYTHONPATH"] = str(TOOLS)
        run(sys.executable, "scripts/live.py")
    elif action == "dev":
        run(sys.executable, TOOLS / "watch.py")
    elif action == "logs":
        uuid = json.loads((project / "package.json").read_text())["cinnamon"]["uuid"]
        run("journalctl", "--user", "-b", "--no-pager", "-n", "40", "--grep", uuid)
    elif action in DESKTOP:
        manage(action)
    elif action in {"test", "test:native", "test:nested", "test:mutation", "coverage", "typecheck"}:
        run("pnpm", "run", action)
    else:
        raise SystemExit(f"Unknown action: {action}")


def integrate(run, project):
    run("cjs", "scripts/integration.cjs")
    if (project / "scripts/placement.cjs").exists():
        run("cjs", "scripts/placement.cjs")


def main(action, name="all"):
    if name == "all" and action not in DESKTOP | {"dev", "test:live"}:
        if action in {"test", "coverage", "typecheck"}:
            subprocess.run(["pnpm", "run", action], cwd=ROOT, check=True)
            return
        targets = PROJECTS.values()
    elif name in PROJECTS:
        targets = [PROJECTS[name]]
    else:
        raise SystemExit("Select an extension: " + ", ".join(PROJECTS))
    if action == "types:gir":
        subprocess.run(
            [sys.executable, ROOT / "packages/cinnamon-types/gir.py", *targets],
            check=True,
        )
        return
    for project in targets:
        task(project, action)


if __name__ == "__main__":
    try:
        main(*sys.argv[1:])
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode) from None
