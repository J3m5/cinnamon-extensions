"""Run a trusted ZIP and scenario in private Cinnamon.

Adapted from vitest-cinnamon 94e7ada8e7ad62aa19e15ecfb723bacd7476bab0.
Shared by all extensions in this workspace.
"""

import json
import os
import runpy
import signal
import subprocess as sp
import sys
import tempfile
import time
from pathlib import Path


def launch():
    project = Path.cwd()
    scenario = Path(sys.argv[1]).resolve().relative_to(project / "nested")
    archive = (project / "dist" / sys.argv[2]).resolve(strict=True)
    if archive.parent != project / "dist" or archive.suffix != ".zip":
        raise RuntimeError("Expected a release ZIP in dist")
    with tempfile.TemporaryDirectory(prefix="vitest-cinnamon-") as work:
        root = Path("/tmp/session")
        for directory in ("home", "run", "tmp"):
            (Path(work) / directory).mkdir(mode=0o700)
        env = {
            "HOME": str(root / "home"),
            "XDG_RUNTIME_DIR": str(root / "run"),
            "TMPDIR": str(root / "tmp"),
            "PATH": "/usr/bin:/bin",
            "XDG_CURRENT_DESKTOP": "X-Cinnamon",
            "XDG_SESSION_TYPE": "wayland",
            "GSETTINGS_BACKEND": "keyfile",
            "GIO_USE_VFS": "local",
            "NO_AT_BRIDGE": "1",
            "LANG": "C.UTF-8",
            "LIBGL_ALWAYS_SOFTWARE": "1",
            "CINNAMON_TEST_ROOT": str(root),
            "DBUS_SYSTEM_BUS_ADDRESS": "unix:path=/run/no-system-bus",
            "__EGL_VENDOR_LIBRARY_FILENAMES": "/usr/share/glvnd/egl_vendor.d/50_mesa.json",
            "__GLX_VENDOR_LIBRARY_NAME": "mesa",
            "PYTHONDONTWRITEBYTECODE": "1",
        }
        # Mediate only the disposable daemon's private bus through its own
        # policy. The host bus and AppArmor filesystem are not mounted.
        config = Path(work) / "bus.conf"
        config.write_text(
            """<busconfig><apparmor mode="disabled"/><type>session</type><listen>unix:tmpdir="""
            + str(root / "run")
            + """</listen>
<policy context="default"><allow send_destination="*"/><allow receive_sender="*"/>
<allow own="*"/></policy></busconfig>"""
        )
        runner = sp.Popen(
            [
                # No host desktop sockets, system bus, network or GPU devices.
                "bwrap",
                "--die-with-parent",
                "--unshare-pid",
                "--unshare-net",
                "--ro-bind",
                "/usr",
                "/usr",
                "--ro-bind",
                "/etc",
                "/etc",
                "--symlink",
                "usr/bin",
                "/bin",
                "--symlink",
                "usr/lib",
                "/lib",
                "--symlink",
                "usr/lib64",
                "/lib64",
                "--proc",
                "/proc",
                "--dev",
                "/dev",
                "--tmpfs",
                "/run",
                "--tmpfs",
                "/tmp",
                "--bind",
                work,
                str(root),
                "--ro-bind",
                str(project / "package.json"),
                "/project/package.json",
                "--ro-bind",
                str(project.parents[1] / "packages/cinnamon-tooling/extension.py"),
                "/project/extension.py",
                "--ro-bind",
                str(project / "scripts"),
                "/project/scripts",
                "--ro-bind",
                str(project / "nested"),
                "/project/nested",
                "--ro-bind",
                __file__,
                "/project/session.py",
                "--ro-bind",
                str(archive),
                "/project/dist/" + archive.name,
                "--chdir",
                "/project",
                "xvfb-run",
                "-e",
                "/dev/stderr",
                "-a",
                "-s",
                "-screen 0 1600x1000x24 -nolisten tcp",
                "dbus-run-session",
                "--config-file=" + str(root / "bus.conf"),
                "--",
                sys.executable,
                "/project/session.py",
                "inner",
                str(Path("/project/nested") / scenario),
                *sys.argv[3:],
            ],
            env=env,
            start_new_session=True,
            stdout=sp.PIPE,
            stderr=sp.STDOUT,
            text=True,
        )
        try:
            output, _ = runner.communicate(timeout=50)
        finally:
            try:
                os.killpg(runner.pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
            runner.wait(timeout=5)
        uuid = archive.stem
        for line in output.splitlines():
            if uuid in line and "Loaded extension" not in line:
                print(line, file=sys.stderr)
        if runner.returncode:
            print(output[-3000:], file=sys.stderr)
            raise SystemExit(runner.returncode)
        results = [
            line.removeprefix("RESULT:")
            for line in output.splitlines()
            if line.startswith("RESULT:")
        ]
        if len(results) != 1:
            raise RuntimeError("Missing or duplicate scenario result")
        print(results[0])


def run_private():
    root = Path(os.environ["CINNAMON_TEST_ROOT"]).resolve()
    address = os.environ["DBUS_SESSION_BUS_ADDRESS"]
    if (
        not address.startswith("unix:path=" + str(root / "run") + "/")
        or Path.home() != root / "home"
        or root != Path("/tmp/session")
        or os.environ.get("GSETTINGS_BACKEND") != "keyfile"
        or Path("/run/dbus/system_bus_socket").exists()
        or Path("/run/user").exists()
    ):
        raise RuntimeError("Not a private session")
    os.environ["DBUS_SYSTEM_BUS_ADDRESS"] = address
    from gi.repository import Gio, GLib

    bus = Gio.bus_get_sync(Gio.BusType.SESSION)

    def query(script):
        ok, raw = bus.call_sync(
            "org.Cinnamon",
            "/org/Cinnamon",
            "org.Cinnamon",
            "Eval",
            GLib.Variant("(s)", (script,)),
            None,
            0,
            3000,
            None,
        ).unpack()
        if not ok:
            raise RuntimeError(raw)
        return json.loads(raw)

    scenario = Path(sys.argv[2])
    sys.path.insert(0, str(scenario.parent))
    sys.path.insert(0, "/project/scripts")
    case = runpy.run_path(str(scenario))
    env = os.environ.copy()
    for key, value in case.get("MONITORS", {}).items():
        if key not in {
            "MUFFIN_DEBUG_NUM_DUMMY_MONITORS",
            "MUFFIN_DEBUG_DUMMY_MODE_SPECS",
            "MUFFIN_DEBUG_DUMMY_MONITOR_SCALES",
        }:
            raise ValueError(key)
        env[key] = value
    shell = sp.Popen(["cinnamon", "--wayland", "--nested", "--sm-disable"], env=env)
    try:
        for _ in range(100):
            if shell.poll() is not None:
                raise RuntimeError("Nested shell stopped")
            try:
                if query(
                    "imports.ui.main.runState === imports.ui.main.RunState.RUNNING"
                ):
                    break
            except (GLib.Error, RuntimeError):
                pass
            time.sleep(0.2)
        else:
            raise RuntimeError("Nested Cinnamon did not reach RUNNING")
        if query("imports.gi.GLib.getenv('DBUS_SYSTEM_BUS_ADDRESS')") != address:
            raise RuntimeError("System bus is not isolated")
        if query("imports.gi.GLib.get_home_dir()") != str(root / "home"):
            raise RuntimeError("Unexpected home")
        display, wayland, auth = query(
            '["DISPLAY","WAYLAND_DISPLAY","XAUTHORITY"].map(k=>imports.gi.GLib.getenv(k))'
        )

        if not wayland or not (root / "run" / wayland).is_socket():
            raise RuntimeError("No private Wayland display")
        os.environ["WAYLAND_DISPLAY"] = wayland
        if display:
            os.environ["DISPLAY"] = display
        if auth:
            os.environ["XAUTHORITY"] = auth

        import extension
        from zipfile import ZipFile

        if not extension.LIVE.is_relative_to(Path.home()):
            raise RuntimeError("Unexpected install target")
        with ZipFile(extension.ARCHIVE) as bundle:
            names = [
                str(Path(extension.UUID) / item)
                for item in (
                    "metadata.json",
                    "extension.js",
                    extension.MO,
                    *sys.argv[3:],
                )
            ]
            if sorted(bundle.namelist()) != sorted(names):
                raise RuntimeError(f"Unexpected archive contents: {bundle.namelist()}")
            bundle.extractall(extension.DIST)
        run = case["run"]
        print("RESULT:" + json.dumps(run(query, bus)), flush=True)
    finally:
        if shell.poll() is None:
            shell.terminate()
            try:
                shell.wait(timeout=4)
            except sp.TimeoutExpired:
                shell.kill()
                shell.wait()


if __name__ == "__main__":
    if sys.argv[1] != "inner":
        launch()
    else:
        run_private()
