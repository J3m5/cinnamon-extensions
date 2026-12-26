"""Exercise the release ZIP with real GTK clients under nested Muffin."""

import time

import extension
from extension import toggle
from live import sample, state


def run(query, _bus):
    if query("imports.gi.GLib.get_user_state_dir()") != str(state.parents[1]):
        raise RuntimeError("Unexpected session state path")
    extension.manage("install")
    toggle(True)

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
    restored = {}
    tiles = {}
    if not state.is_file():
        raise RuntimeError("No position saved")
    toggle(False)
    toggle(True)
    for name, old in baseline.items():
        current = sample(name, expected=old)
        restored[name] = current[3:5]
        if old[3:5] != [128, 112] or old != current:
            raise RuntimeError(
                f"{name}: position or dimensions changed {old} -> {current}"
            )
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
            tiles[name] = actual

        old = sample(name, tile)
        toggle(False)
        toggle(True)
        new = sample(name, expected=old, observe=check_tile)
        if old != new:
            raise RuntimeError(f"Different tile frame {old} -> {new}")
    extension.manage("uninstall")
    return {
        "restored": restored,
        "tiles": tiles,
        "removed": not extension.running()
        and not extension.LIVE.exists()
        and not extension.TRANSLATION.exists(),
    }
