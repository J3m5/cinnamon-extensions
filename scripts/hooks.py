"""Install repository-local Git 2.54+ hooks only, without modifying global config."""

import subprocess as sp
import sys

hooks = {
    "pre-push": "mise exec -- /usr/bin/python3 scripts/ci.py --pre-push",
    "pre-commit": "mise exec -- hk run pre-commit",
}
for event, command in hooks.items():
    key = "hook.window-memory-" + event
    values = sp.run(
        ["git", "config", "--local", "--get-all", key + ".command"],
        text=True,
        capture_output=True,
        check=False,
    ).stdout.splitlines()
    legacy = event == "pre-push" and values == [
        "mise exec -- /usr/bin/python3 scripts/prepush.py"
    ]
    if values and values != [command] and not legacy:
        raise SystemExit("Existing custom hook: " + key)
    if sys.argv[1] == "install":
        sp.run(["git", "config", "--local", key + ".command", command], check=True)
        sp.run(["git", "config", "--local", key + ".event", event], check=True)
    elif values:
        sp.run(["git", "config", "--local", "--remove-section", key], check=True)
