import time
from gi.repository import GLib
import extension
from live import sample

MONITORS = {
    "MUFFIN_DEBUG_NUM_DUMMY_MONITORS": "2",
    "MUFFIN_DEBUG_DUMMY_MODE_SPECS": "2560x1600:3840x2160",
    "MUFFIN_DEBUG_DUMMY_MONITOR_SCALES": "1.25,1",
}


def configure(bus):
    name = "org.cinnamon.Muffin.DisplayConfig"

    def call(method, args=None):
        return bus.call_sync(
            name,
            "/org/cinnamon/Muffin/DisplayConfig",
            name,
            method,
            args,
            None,
            0,
            3000,
            None,
        ).unpack()

    serial, physical, *_ = call("GetCurrentState")
    layout = []
    for i, (width, height, scale, x) in enumerate(
        [(2560, 1600, 1.25, 0), (3840, 2160, 1.0, 2048)]
    ):
        spec, modes, _ = physical[i]
        mode = next(m[0] for m in modes if m[1:3] == (width, height))
        layout.append((x, 0, scale, 0, i == 0, [(spec[0], mode, {})]))
    call(
        "ApplyMonitorsConfig",
        GLib.Variant("(uua(iiduba(ssa{sv}))a{sv})", (serial, 1, layout, {})),
    )
    time.sleep(0.8)
    return call("GetCurrentState")[2]


def run(query, bus):
    layout = configure(bus)
    extension.manage("install")
    extension.toggle(True)
    result = {
        "sameName": query(
            "global.display.get_monitor_name(0) === global.display.get_monitor_name(1)"
        ),
        "scales": [row[2] for row in sorted(layout)],
        "widths": query("[0,1].map(i=>global.display.get_monitor_geometry(i).width)"),
    }

    def window(pid):
        return f"global.get_window_actors().map(a=>a.get_meta_window()).find(w=>w?.get_pid()==={pid})"

    def roundtrip(backend, target):
        def move(pid):
            query(
                "(()=>{const w="
                + window(pid)
                + f"; const i={target},a=w.get_work_area_for_monitor(i);"
                + "w.move_to_monitor(i);w.move_frame(true,a.x+192,a.y+160);return true})()"
            )
            time.sleep(0.5)
            if query(window(pid) + ".get_monitor()") != target:
                raise RuntimeError(f"Probe did not reach monitor {target}")

        before = sample(backend, move)
        extension.toggle(False)
        extension.toggle(True)
        indices = []

        def monitor(pid):
            indices.append(query(window(pid) + ".get_monitor()"))

        after = sample(backend, expected=before, monitor=target, observe=monitor)
        return [indices[0], *after[3:5]]

    for backend in ("wayland", "x11"):
        result[backend] = [roundtrip(backend, target) for target in (1, 0)]
    extension.manage("uninstall")
    return result
