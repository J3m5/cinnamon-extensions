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
    sys.path.insert(
        0, str(Path(__file__).resolve().parents[1] / "window-memory" / "scripts")
    )
    import shutil

    from extension import LIVE, running, toggle
    from gi.repository import GLib
    from live import query, state

    root = Path(os.environ["WM_PRIVATE_ROOT"])
    if (
        not LIVE.is_relative_to(root)
        or str(root / "run") not in os.environ["DBUS_SESSION_BUS_ADDRESS"]
    ):
        raise RuntimeError("Not a private session")

    import extension

    extension.UUID = "locked-power-suspend@local"
    extension.LIVE = LIVE.parent / extension.UUID
    extension.LIVE.mkdir(parents=True)
    base = Path(__file__).parent
    shutil.copy2(base / "metadata.json", extension.LIVE)
    js = (base / "extension.js").read_text()
    js = (
        js[: js.index("function suspend()")]
        + "function suspend(){global.fakeSuspend++;}\n"
        + js[js.index("function pressed()") :]
    )
    assert "Gio.DBus.system" not in js
    (extension.LIVE / "extension.js").write_text(js)
    os.environ["DBUS_SYSTEM_BUS_ADDRESS"] = os.environ["DBUS_SESSION_BUS_ADDRESS"]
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

        def ev(cmd):
            return query(
                "(()=>{const m=imports.ui.main,k=m.keybindingManager,c=imports.gi.Cinnamon;"
                + cmd
                + "})()"
            )

        def read():
            return ev(
                "return Array.from(k.bindings.entries()).filter(([i,e])=>e.bindings?.some(b=>b==='XF86PowerOff'||b==='<Control><Alt>End')).map(([i,e])=>[e.name,e.bindings,e.allowedModes]);"
            )

        ev(
            "global.fakeSuspend=0;new imports.gi.Gio.Settings({schema_id:'org.cinnamon.settings-daemon.plugins.power'}).set_string('button-power','suspend');return true;"
        )
        baseline = read()
        toggle(True)
        assert read() == baseline
        print("WM: normal", baseline, flush=True)
        ev("m.screensaverController.lockScreen(false);return true;")
        time.sleep(2)
        print(
            "WM: locked",
            ev("return [m.screensaverController.locked,m.actionMode]"),
            read(),
            flush=True,
        )
        assert ev("return m.screensaverController.locked")
        assert ev("return m.actionMode===c.ActionMode.LOCK_SCREEN")
        for mode in ("LOCK_SCREEN", "UNLOCK_SCREEN"):
            result = ev(
                "m.actionMode=c.ActionMode."
                + mode
                + ";const [id,b]=k._lookupEntry('locked-power-suspend@local');if(m._shouldFilterKeybinding(b)||!m._shouldFilterKeybinding(k._lookupEntry('media-keys-29')[1]))return -1;k.invoke_keybinding_action_by_id(id);k.invoke_keybinding_action_by_id(id);return global.fakeSuspend;"
            )
            print("WM:", mode, result, flush=True)
            assert result == (1 if mode == "LOCK_SCREEN" else 2)
            time.sleep(1.6)
        assert ev("return m.screensaverController.locked")
        ev(
            "new imports.gi.Gio.Settings({schema_id:'org.cinnamon.settings-daemon.plugins.power'}).set_string('button-power','shutdown');return true;"
        )
        time.sleep(0.25)
        assert (
            ev(
                "const [id]=k._lookupEntry('locked-power-suspend@local');k.invoke_keybinding_action_by_id(id);return global.fakeSuspend;"
            )
            == 2
        )
        print("WM: non-suspend action blocked")
        toggle(False)
        assert read() == baseline
        print("WM: reset OK")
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
