"""Build and manage the local Cinnamon extension without changing other applets."""

import json
import os
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "resources"
UUID = "window-memory@j3m5"
DIST = ROOT / "dist"
OUT = DIST / UUID
DATA = Path(os.getenv("XDG_DATA_HOME") or Path.home() / ".local/share")
LIVE = DATA / "cinnamon/extensions" / UUID
MO = Path("locale/fr/LC_MESSAGES") / (UUID + ".mo")
TRANSLATION = Path.home() / ".local/share" / MO
ARCHIVE = DIST / (UUID + ".zip")


def assemble():
    metadata = json.loads((RES / "metadata.json").read_text())
    if (
        metadata["uuid"] != UUID
        or metadata["version"]
        != json.loads((ROOT / "package.json").read_text())["version"]
    ):
        raise SystemExit("Package metadata mismatch")
    OUT.mkdir(exist_ok=True)
    for name in ("metadata.json", "settings-schema.json"):
        shutil.copyfile(RES / name, OUT / name)
    code = (DIST / "bundle/extension.iife.js").read_text()
    (OUT / "extension.js").write_text(code + "\n" + (RES / "loader.js.in").read_text())
    (OUT / MO).parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["msgfmt", RES / "fr.po", "-o", OUT / MO], check=True)


def package():
    with zipfile.ZipFile(ARCHIVE, "w", zipfile.ZIP_DEFLATED) as bundle:
        for name in ("metadata.json", "settings-schema.json", "extension.js", MO):
            bundle.write(OUT / name, Path(UUID) / name)
    with zipfile.ZipFile(ARCHIVE) as bundle:
        if bundle.testzip() is not None:
            raise SystemExit("Invalid archive")
    print(ARCHIVE)


def running():
    from gi.repository import Gio

    bus = Gio.bus_get_sync(Gio.BusType.SESSION)
    from gi.repository import GLib

    return (
        UUID
        in bus.call_sync(
            "org.Cinnamon",
            "/org/Cinnamon",
            "org.Cinnamon",
            "GetRunningXletUUIDs",
            GLib.Variant("(s)", ("extension",)),
            None,
            0,
            4000,
            None,
        ).unpack()[0]
    )


def toggle(on):
    from gi.repository import Gio

    config = Gio.Settings.new("org.cinnamon")
    old = config.get_strv("enabled-extensions")
    new = [entry for entry in old if entry not in (UUID, "!" + UUID)]
    if on:
        if not (LIVE / "extension.js").is_file():
            raise SystemExit("Install Window Memory first")
        if UUID in old and running():
            return
        new.append(UUID)
    if new != old:
        if not config.set_strv("enabled-extensions", new):
            raise SystemExit("Cinnamon settings are read-only")
        Gio.Settings.sync()
    for _ in range(50):
        if running() == on:
            return
        time.sleep(0.1)
    if on:
        toggle(False)
    raise SystemExit("Unexpected Cinnamon state. Check extension:logs")


def manage(action):
    if action in ("enable", "disable"):
        toggle(action == "enable")
    elif action == "status":
        print("active" if running() else "inactive")
    elif action in ("install", "reload", "uninstall"):
        if LIVE.is_symlink() or (
            LIVE.exists() and not (LIVE / ".managed-by-window-memory").is_file()
        ):
            raise SystemExit("Refusing to overwrite an unmanaged installation")
        if action == "uninstall":
            toggle(False)
            if LIVE.exists():
                if (
                    TRANSLATION.is_file()
                    and TRANSLATION.read_bytes() == (LIVE / MO).read_bytes()
                ):
                    TRANSLATION.unlink()
                shutil.rmtree(LIVE)
            return
        if not LIVE.exists() and TRANSLATION.exists():
            raise SystemExit("Translation already exists")
        if action == "reload":
            toggle(False)
        elif running():
            raise SystemExit("Use extension:reload while active")
        shutil.copytree(OUT, LIVE, dirs_exist_ok=True)
        (LIVE / ".managed-by-window-memory").touch()
        TRANSLATION.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(OUT / MO, TRANSLATION)
        if action == "reload":
            toggle(True)
    else:
        raise SystemExit("Unknown action")


if __name__ == "__main__":
    action = sys.argv[1]
    if action == "assemble":
        assemble()
    elif action == "package":
        package()
    else:
        manage(action)
