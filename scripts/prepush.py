"""Git supplies one line per outgoing ref. Validate every distinct non-deletion."""

import os
import subprocess
import sys

seen = set()
for line in sys.stdin:
    _, oid, _, _ = line.split()
    if not oid.strip("0"):
        continue
    commit = subprocess.check_output(
        ["git", "rev-parse", "--verify", "--end-of-options", oid + "^{commit}"],
        text=True,
    ).strip()
    if commit not in seen:
        seen.add(commit)
        subprocess.run(
            ["hk", "run", "pre-push", "--all"],
            env={**os.environ, "WM_REV": commit},
            stdin=subprocess.DEVNULL,
            check=True,
        )
