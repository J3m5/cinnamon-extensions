"""Check only the Muffin and Cinnamon API used by Window Memory."""

import os
import re
import sys
import sysconfig
from pathlib import Path

lib = Path("/usr/lib") / sysconfig.get_config_var("MULTIARCH")
paths = os.pathsep.join(str(lib / name) for name in ("muffin", "cinnamon"))
if os.getenv("GI_TYPELIB_PATH") != paths or os.getenv("LD_LIBRARY_PATH") != paths:
    os.execve(
        sys.executable,
        [sys.executable, __file__],
        {
            **os.environ,
            "GI_TYPELIB_PATH": paths,
            "LD_LIBRARY_PATH": paths,
            "GSETTINGS_BACKEND": "memory",
        },
    )

import gi

gi.require_version("Meta", "0")
gi.require_version("Cinnamon", "0.1")
from gi.repository import Cinnamon, Meta

methods = {
    Meta.Window: {
        "get_wm_class": "->utf8",
        "get_wm_class_instance": "->utf8",
        "get_gtk_application_id": "->utf8",
        "get_frame_rect": "out:Meta.Rectangle->void",
        "move_to_monitor": "gint32->void",
        "get_workspace": "->Meta.Workspace",
        "is_on_all_workspaces": "->gboolean",
        "get_monitor": "->gint32",
        "get_work_area_for_monitor": "gint32,out:Meta.Rectangle->void",
        "get_window_type": "->Meta.WindowType",
        "get_transient_for": "->Meta.Window",
        "get_maximized": "->Meta.MaximizeFlags",
        "is_fullscreen": "->gboolean",
        "allows_move": "->gboolean",
        "move_frame": "gboolean,gint32,gint32->void",
    },
    Meta.MonitorManager: {"get_monitor_for_connector": "utf8->gint32"},
    Meta.Display: {
        "push_tile": "Meta.Window,Meta.MotionDirection->void",
        "get_n_monitors": "->gint32",
        "get_monitor_name": "gint32->utf8",
    },
    Meta.WindowActor: {"get_meta_window": "->Meta.Window"},
    Cinnamon.Global: {"get_window_actors": "->glist"},
}
signals = {
    Meta.MonitorManager: {"monitors-changed": "->void"},
    Meta.Display: {
        "grab-op-begin": "Meta.Display,Meta.Window,Meta.GrabOp->void",
        "grab-op-end": "Meta.Display,Meta.Window,Meta.GrabOp->void",
    },
    Meta.Window: {
        "unmanaged": "->void",
        "unmanaging": "->void",
        "position-changed": "->void",
        "size-changed": "->void",
        "monitor-changed": "gint32->void",
    },
    Cinnamon.WM: {"map": "Meta.WindowActor->void"},
}


def tag(info):
    if info.get_tag_as_string() == "interface":
        ref = info.get_interface()
        return ref.get_namespace() + "." + ref.get_name()
    return info.get_tag_as_string()


def signature(info):
    args = [
        ("", "out:", "inout:")[int(arg.get_direction())] + tag(arg.get_type_info())
        for arg in info.get_arguments()
    ]
    return ",".join(args) + "->" + tag(info.get_return_type())


issues = []
from gi.repository import GObject

prop = Meta.Window.find_property("tile-mode")
if (
    not prop
    or prop.flags & GObject.ParamFlags.WRITABLE
    or not prop.flags & GObject.ParamFlags.READABLE
):
    issues.append("Expected read-only tile-mode")
for cls, names, values in [
    (Meta.TileMode, "NONE LEFT RIGHT ULC LLC URC LRC TOP BOTTOM MAXIMIZED", range(10)),
    (Meta.MotionDirection, "UP DOWN LEFT RIGHT", [-1, -2, -3, -4]),
]:
    if [int(getattr(cls, name)) for name in names.split()] != list(values):
        issues.append("Unexpected tile enum")

for kind, spec in (("methods", methods), ("signals", signals)):
    for cls, expected in spec.items():
        members = getattr(cls.__info__, "get_" + kind)()
        actual = {
            item.get_name(): signature(item)
            for item in members
            if item.get_name() in expected
        }
        for name, value in expected.items():
            if actual.get(name) != value:
                issues.append(
                    f"{cls.__name__}.{name} expected {value}, got {actual.get(name)}"
                )
adapter = Path("src/types/cinnamon.d.ts").read_text()
names = set(re.findall(r"readonly ([a-z]+_[a-z_]+): \(", adapter))
checked = {name for spec in methods.values() for name in spec}
# MonitorManager is accessed by the Cinnamon loader, outside the TS adapter.
adapter_methods = checked - set(methods[Meta.MonitorManager])
if names != adapter_methods:
    issues.append(f"Adapter/API method list mismatch: {names ^ adapter_methods}")
if issues:
    raise SystemExit("\n".join(issues))
print(
    f"Verified {len(checked)} methods and {sum(map(len, signals.values()))} signals against Meta-0 and Cinnamon-0.1"
)
