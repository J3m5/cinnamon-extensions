"""Start Cinnamon under Xvfb with a private session bus, home, runtime and settings."""

import os
import signal
import subprocess as sp
import sys
import tempfile
import time
from pathlib import Path


def launch():
    with tempfile.TemporaryDirectory(prefix="wm-nested-") as work:
        root = Path(work)
        for directory in ("home", "run", "tmp"):
            (root / directory).mkdir(mode=0o700)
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
            "WM_PRIVATE_ROOT": work,
            "PYTHONDONTWRITEBYTECODE": "1",
        }
        config = root / "bus.conf"
        config.write_text(
            """<busconfig><type>session</type><listen>unix:tmpdir="""
            + str(root / "run")
            + """</listen>
<policy context="default"><allow send_destination="*"/><allow receive_sender="*"/>
<allow own="*"/></policy></busconfig>"""
        )
        runner = sp.Popen(
            [
                "xvfb-run",
                "-a",
                "-s",
                "-screen 0 1600x1000x24 -nolisten tcp",
                "dbus-run-session",
                "--config-file=" + str(config),
                "--",
                sys.executable,
                __file__,
                "inner",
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
        if runner.returncode:
            print(output[-3000:])
            raise SystemExit(runner.returncode)
        for line in output.splitlines():
            if line.startswith(("WM:", "Restored", "Baseline")):
                print(line)


def run_private():
    import shutil

    from extension import LIVE, OUT, running, toggle
    from gi.repository import GLib
    from live import query, sample, state

    root = Path(os.environ["WM_PRIVATE_ROOT"])
    if (
        not LIVE.is_relative_to(root)
        or str(root / "run") not in os.environ["DBUS_SESSION_BUS_ADDRESS"]
    ):
        raise RuntimeError("Not a private session")
    shutil.copytree(OUT, LIVE)
    shell = sp.Popen(["cinnamon", "--wayland", "--nested", "--sm-disable"])
    try:
        for _ in range(100):
            if shell.poll() is not None:
                raise RuntimeError("Nested shell stopped")
            try:
                running()
                break
            except GLib.Error:
                time.sleep(0.2)
        else:
            raise RuntimeError("No nested Cinnamon bus")
        time.sleep(2)
        toggle(True)
        if query("imports.gi.GLib.get_user_state_dir()") != str(state.parents[1]):
            raise RuntimeError("Unexpected session state path")
        display, wayland, auth = query(
            '["DISPLAY","WAYLAND_DISPLAY","XAUTHORITY"].map(k=>imports.gi.GLib.getenv(k))'
        )
        print("WM: nested", display, wayland, flush=True)
        if not wayland or not (root / "run" / wayland).is_socket():
            raise RuntimeError("No private Wayland display")
        os.environ["WAYLAND_DISPLAY"] = wayland
        if display:
            os.environ["DISPLAY"] = display
        if auth:
            os.environ["XAUTHORITY"] = auth

        # These are genuine compositor events, without a synthetic grab-op-end.
        def act(pid, command):
            return query(
                """(() => {
                const w = global.get_window_actors().map(a=>a.get_meta_window()).find(w=>w && w.get_pid() === PROBE_PID && w.get_title() === "Window Memory test");
                if (!w) throw Error("No matching probe");
                const area = w.get_work_area_for_monitor(w.get_monitor());
                ACTION
                return w.tile_mode;
            })()""".replace("PROBE_PID", str(pid)).replace("ACTION", command)
            )

        def move(pid):
            act(pid, "w.move_frame(true, area.x+128, area.y+112);")
            time.sleep(0.25)

        baseline = {name: sample(name, move) for name in ("wayland", "x11")}
        print("Baseline", baseline, flush=True)
        if not state.is_file():
            raise RuntimeError("No position saved")
        toggle(False)
        toggle(True)
        for name, old in baseline.items():
            current = sample(name)
            print("Restored", name, current, flush=True)
            if old[3:5] != [128, 112] or old != current:
                raise RuntimeError("Position or dimensions changed")
        if baseline["wayland"][-1] == baseline["x11"][-1]:
            raise RuntimeError("Expected distinct window backends")
        for name, direction, mode in (("wayland", "LEFT", 4), ("x11", "RIGHT", 6)):

            def tile(pid):
                act(
                    pid,
                    f"global.display.push_tile(w, imports.gi.Meta.MotionDirection.{direction});",
                )
                act(
                    pid,
                    "global.display.push_tile(w, imports.gi.Meta.MotionDirection.DOWN);",
                )
                time.sleep(0.35)
                assert act(pid, "") == mode

            def check_tile(pid):
                actual = act(pid, "")
                if actual != mode:
                    raise RuntimeError(f"{name} expected tile {mode}, got {actual}")
                print("WM: native tile restored", name, actual, flush=True)

            old = sample(name, tile)
            new = sample(name, check_tile)
            if old != new:
                raise RuntimeError(f"Different tile frame {old} -> {new}")
        toggle(False)
        print("WM: nested activation, restoration and removal OK", flush=True)
    finally:
        if shell.poll() is None:
            shell.terminate()
            try:
                shell.wait(timeout=4)
            except sp.TimeoutExpired:
                shell.kill()
                shell.wait()


if __name__ == "__main__":
    if len(sys.argv) == 1:
        launch()
    else:
        run_private()
