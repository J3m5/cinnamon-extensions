"""Build and manage the local Cinnamon extension without changing other applets."""

import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

ROOT = Path.cwd()
PROJECT = json.loads((ROOT / "package.json").read_text())
RES = ROOT / "resources"
UUID = PROJECT["cinnamon"]["uuid"]
if not re.fullmatch(r"[a-z0-9-]+@[a-z0-9-]+", UUID):
    raise SystemExit("Invalid extension UUID")
MARKER = ".managed-by-" + PROJECT["name"]
ASSETS = ["metadata.json"]
if PROJECT["cinnamon"].get("settings"):
    ASSETS.append("settings-schema.json")
DIST = ROOT / "dist"
OUT = DIST / UUID
DATA = Path(os.getenv("XDG_DATA_HOME") or Path.home() / ".local/share")
LIVE = DATA / "cinnamon/extensions" / UUID
MO = Path("locale/fr/LC_MESSAGES") / (UUID + ".mo")
TRANSLATION = Path.home() / ".local/share" / MO
ARCHIVE = DIST / (UUID + ".zip")


def build_files():
    files = {name: (RES / name).read_bytes() for name in ASSETS}
    metadata = json.loads(files["metadata.json"])
    if metadata["uuid"] != UUID or metadata["version"] != PROJECT["version"]:
        raise SystemExit("Package metadata mismatch")
    files["extension.js"] = (DIST / "bundle/extension.js").read_bytes()
    files[str(MO)] = subprocess.check_output(["msgfmt", RES / "fr.po", "-o", "-"])
    for name, data in files.items():
        if not data.strip():
            raise SystemExit(f"Empty installation file: {name}")
    return files


def assemble():
    for name, data in build_files().items():
        target = OUT / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)


def verified_zip():
    # Compare against fresh build inputs, including the translation, before
    # exporting the exact bytes that passed validation.
    data = ARCHIVE.read_bytes()
    expected = {f"{UUID}/{name}": content for name, content in build_files().items()}
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as bundle:
            if sorted(bundle.namelist()) != sorted(expected):
                raise SystemExit("Missing, additional or duplicate installation files")
            for item in bundle.infolist():
                content = expected[item.filename]
                if (
                    item.external_attr >> 16 != 0o100644
                    or item.file_size != len(content)
                    or bundle.read(item) != content
                ):
                    raise SystemExit(f"Unexpected installation file: {item.filename}")
    except zipfile.BadZipFile as error:
        raise SystemExit(f"Invalid installation ZIP: {error}") from error
    return data


def package():
    with zipfile.ZipFile(ARCHIVE, "w", zipfile.ZIP_DEFLATED) as bundle:
        for name in (*ASSETS, "extension.js", MO):
            # Keep archive timestamps and permissions independent of the builder.
            entry = zipfile.ZipInfo(str(Path(UUID) / name))
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, (OUT / name).read_bytes(), zipfile.ZIP_DEFLATED)
    verified_zip()
    print(ARCHIVE)


def release(tag):
    project = PROJECT
    version = project["version"]
    if (
        not re.fullmatch(r"v(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}", tag)
        or tag != f"v{version}"
    ):
        raise SystemExit(f"Expected stable tag v{version}")
    data = verified_zip()
    output = DIST / "release" / tag
    output.mkdir(parents=True, exist_ok=True)
    asset = output / f"{project['name']}-{tag}.zip"
    asset.write_bytes(data)
    digest = hashlib.sha256(data).hexdigest()
    (output / "SHA256SUMS").write_text(f"{digest}  {asset.name}\n")
    print(asset)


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
            raise SystemExit("Install the extension first")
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
        if LIVE.is_symlink() or (LIVE.exists() and not (LIVE / MARKER).is_file()):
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
        (LIVE / MARKER).touch()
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
    elif action == "release":
        release(sys.argv[2] if len(sys.argv) > 2 else "v" + PROJECT["version"])
    elif action == "package":
        package()
    else:
        manage(action)
