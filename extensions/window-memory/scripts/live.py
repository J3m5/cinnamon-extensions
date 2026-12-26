"""Opt-in live test. Open only disposable GTK windows, never move existing apps."""

import json
import os
import subprocess
import sys
import time
from pathlib import Path

from extension import UUID, running, toggle
from gi.repository import Gio, GLib

bus = Gio.bus_get_sync(Gio.BusType.SESSION)
state = Path(GLib.get_user_state_dir()) / UUID / "positions.json"
window_code = """
import gi
gi.require_version('Gtk','3.0')
from gi.repository import GLib, Gtk
GLib.set_prgname('j3m5-window-memory-probe')
win=Gtk.Window(title='Window Memory test')
win.set_default_size(360,220)
win.set_accept_focus(False)
win.show_all()
GLib.timeout_add_seconds(8, Gtk.main_quit)
Gtk.main()
"""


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


def sample(backend, on_ready=None, *, expected=None, monitor=None, observe=None):
    process = subprocess.Popen(
        [sys.executable, "-c", window_code], env={**os.environ, "GDK_BACKEND": backend}
    )
    try:
        script = """(() => {
        const w = global.get_window_actors().map(a=>a.get_meta_window()).find(w=>w && w.get_pid() === PROBE_PID && w.get_title() === "Window Memory test");
        if (!w) return null;
        const r=w.get_frame_rect(), i=w.get_monitor(), a=w.get_work_area_for_monitor(i);
        return [(w.get_wm_class() || "").toLowerCase(),(w.get_wm_class_instance() || "").toLowerCase(),
        global.display.get_monitor_name(i), r.x-a.x, r.y-a.y, r.width, r.height, w.get_client_type(),i];
        })()""".replace("PROBE_PID", str(process.pid))
        # The extension waits for stable geometry after mapping. Starting that
        # clock at process creation races GTK startup on a busy compositor.
        deadline = time.monotonic() + 3
        while not (row := query(script)) or not row[0]:
            if process.poll() is not None or time.monotonic() >= deadline:
                raise RuntimeError(f"No {backend} probe")
            time.sleep(0.05)
        if on_ready is not None:
            time.sleep(0.85)
            on_ready(process.pid)
        elif expected is None:
            time.sleep(1)
        deadline = time.monotonic() + 3
        while True:
            row = query(script)
            if (
                row
                and (expected is None or row[:-1] == expected)
                and (monitor is None or row[-1] == monitor)
            ):
                if observe is not None:
                    observe(process.pid)
                return row[:-1]
            if time.monotonic() >= deadline:
                raise RuntimeError(
                    f"{backend}: expected {expected} on {monitor}, got {row}"
                )
            time.sleep(0.08)
    finally:
        process.terminate()
        process.wait(timeout=3)
        time.sleep(0.3)


def run():
    if not running():
        raise SystemExit("Enable Window Memory first")
    # Do not replace real history. Only seed a new file, remove it only if unchanged.
    state.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    if state.exists():
        raise SystemExit(
            "Live seed test requires a fresh installation with no saved positions"
        )
    baseline = {name: sample(name) for name in ("wayland", "x11")}
    print("Baseline", baseline, flush=True)
    monitors = query(
        "Array.from({length:global.display.get_n_monitors()},(_,i)=>global.display.get_monitor_name(i))"
    )
    targets = {
        name: next((m for m in monitors if m != row[2]), row[2])
        for name, row in baseline.items()
    }
    data = json.dumps(
        [
            {
                "key": json.dumps(row[:2], separators=(",", ":")),
                "monitor": targets[name],
                "x": 128,
                "y": 112,
            }
            for name, row in baseline.items()
        ]
    )
    with state.open("x") as f:
        f.write(data)
    try:
        toggle(False)
        toggle(True)
        for name, row in baseline.items():
            new = sample(name)
            print("Restored", name, new, flush=True)
            assert new[2:7] == [targets[name], 128, 112, *row[5:7]], new
    finally:
        if state.read_text() == data:
            toggle(False)
            state.unlink()
            toggle(True)
        else:
            print("History changed during test. Kept the new file.")


if __name__ == "__main__":
    run()
