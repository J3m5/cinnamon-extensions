"""Rehearse the local push workflow in a fresh copy; no GitHub connection."""

import os
import shutil
import subprocess as sp
import sys
import tarfile
import tempfile
from pathlib import Path

root = Path.cwd()
pnpm = Path(shutil.which("pnpm")).resolve().parent
node = Path(shutil.which("node")).resolve().parent


def outgoing(lines):
    seen = set()
    for line in lines:
        _, oid, _, _ = line.split()
        if not oid.strip("0"):
            continue
        commit = sp.check_output(
            ["git", "rev-parse", "--verify", "--end-of-options", oid + "^{commit}"],
            text=True,
        ).strip()
        if commit not in seen:
            seen.add(commit)
            yield commit


def check(revision, tmp):
    work = Path(tmp) / "work"
    work.mkdir()
    if revision:
        archive = Path(tmp) / "source.tar"
        sp.run(["git", "archive", "-o", archive, revision], check=True)
        with tarfile.open(archive) as source:
            source.extractall(work, filter="data")
    else:
        for name in (
            sp.check_output(["git", "ls-files", "-co", "--exclude-standard", "-z"])
            .decode()
            .split("\0")
        ):
            if name and (root / name).is_file():
                (work / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(root / name, work / name)
    # pnpm caches policy verification against the original lockfile path.
    # Check that exact input before the sandbox reuses it at a different path.
    for name in ("pnpm-lock.yaml", "package.json", "pnpm-workspace.yaml", "mise.lock"):
        if (work / name).read_bytes() != (root / name).read_bytes():
            raise SystemExit(
                f"Review and install the revision's dependencies first ({name})"
            )
    sp.run(
        [
            "pnpm",
            "install",
            "--offline",
            "--frozen-store",
            "--frozen-lockfile",
            "--lockfile-only",
            "--no-trust-lockfile",
            "--ignore-scripts",
            "--ignore-pnpmfile",
        ],
        env={**os.environ, "XDG_RUNTIME_DIR": tmp},
        check=True,
        stdin=sp.DEVNULL,
    )
    store = Path(sp.check_output(["pnpm", "store", "path"], text=True).strip())
    marker = revision or "working-tree"
    (work / "revision.txt").write_text(marker)
    (work / "verified.txt").unlink(missing_ok=True)
    env = {
        "WM_PATH": f"{node}:{pnpm}:/usr/bin:/bin",
        "WM_STORE": str(store.parent),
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
            "WM_PATH",
            "--pass-env",
            "WM_STORE",
            "--var",
            "WM_LOCAL=1",
            "--allow-read",
            str(node.parent),
            "--allow-read",
            str(store),
            "--allow-read",
            str(pnpm),
            ".github/workflows/ci.yml",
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
    print("Verified", marker, flush=True)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--pre-push"]:
        revisions = list(outgoing(sys.stdin))
    else:
        revisions = [os.getenv("WM_REV")]
    for revision in revisions:
        sp.run(["arbitre", "run", "--check-sandbox"], check=True)
        with tempfile.TemporaryDirectory(prefix="window-memory-ci-") as tmp:
            check(revision, tmp)
