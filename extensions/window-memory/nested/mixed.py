import time
import extension
from live import sample


def run(query, bus):
    name = "org.cinnamon.Muffin.DisplayConfig"
    layout = bus.call_sync(
        name,
        "/org/cinnamon/Muffin/DisplayConfig",
        name,
        "GetCurrentState",
        None,
        None,
        0,
        3000,
        None,
    ).unpack()[2]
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
