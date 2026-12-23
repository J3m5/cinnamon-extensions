"""Rehearse the local push workflow in a fresh copy; no GitHub connection."""

import os
import shutil
import subprocess as sp
import tarfile
import tempfile
from pathlib import Path

root = Path.cwd()
revision = os.getenv("WM_REV")
node = Path(shutil.which("node")).resolve().parent
store = (root / "node_modules/vite-plus").resolve()
links = next(path for path in store.parents if path.name == "links")
sp.run(["arbitre", "run", "--check-sandbox"], check=True)
with tempfile.TemporaryDirectory(prefix="window-memory-ci-") as tmp:
    work = Path(tmp) / "work"
    work.mkdir()
    if revision:
        revision = sp.check_output(
            [
                "git",
                "rev-parse",
                "--verify",
                "--end-of-options",
                revision + "^{commit}",
            ],
            text=True,
        ).strip()
        archive = Path(tmp) / "source.tar"
        sp.run(["git", "archive", "-o", archive, revision], check=True)
        with tarfile.open(archive) as source:
            source.extractall(work, filter="data")
        for name in (
            "pnpm-lock.yaml",
            "package.json",
            "pnpm-workspace.yaml",
            "mise.lock",
        ):
            if (work / name).read_bytes() != (root / name).read_bytes():
                raise SystemExit(
                    f"Review and install the revision's dependencies first ({name})"
                )
    else:
        for name in (
            sp.check_output(["git", "ls-files", "-co", "--exclude-standard", "-z"])
            .decode()
            .split("\0")
        ):
            if name and (root / name).is_file():
                (work / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(root / name, work / name)
    marker = revision or "working-tree"
    (work / "revision.txt").write_text(marker)
    (work / "verified.txt").unlink(missing_ok=True)
    (work / "node_modules").mkdir()
    for dep in (root / "node_modules").iterdir():
        if not dep.name.startswith("."):
            (work / "node_modules" / dep.name).symlink_to(
                dep.resolve(), target_is_directory=True
            )
    env = {
        "WM_NODE_BIN": str(node),
        "PATH": os.environ["PATH"],
        "HOME": tmp,
        "LANG": "C.UTF-8",
    }
    sp.run(["git", "init", "-q", "-b", "main"], cwd=work, env=env, check=True)
    sp.run(
        [
            "arbitre",
            "run",
            "--in-place",
            "--event",
            "push",
            "--net=none",
            "--sandbox=on",
            "--cache=off",
            "--pass-env",
            "WM_NODE_BIN",
            "--allow-read",
            str(node.parent),
            "--allow-read",
            str(links),
            "--allow-read",
            str(root / "node_modules"),
            "ci/local.yml",
        ],
        check=True,
        cwd=work,
        env=env,
    )
    if (
        not (work / "verified.txt").exists()
        or (work / "verified.txt").read_text() != marker
    ):
        raise SystemExit("The required verification job did not finish")
    print("Verified", marker)
