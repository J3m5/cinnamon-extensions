"""Rebuild on source changes without reloading the active extension."""
import subprocess
from pathlib import Path

from gi.repository import Gio, GLib

pending = 0


def build():
    global pending
    pending = 0
    if subprocess.run(["pnpm", "run", "bundle"], check=False).returncode:
        print("Build failed. Waiting for changes.", flush=True)
    return GLib.SOURCE_REMOVE


def changed(*_args):
    global pending
    if pending:
        GLib.source_remove(pending)
    pending = GLib.timeout_add(200, build)


monitors = []
for directory in (Path("resources"), Path("src"), *Path("src").rglob("*")):
    if directory.is_dir():
        monitor = Gio.File.new_for_path(str(directory)).monitor_directory(
            Gio.FileMonitorFlags.NONE, None
        )
        monitor.connect("changed", changed)
        monitors.append(monitor)
build()
GLib.MainLoop().run()
