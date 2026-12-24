"""Check only the Muffin and Cinnamon API used by Locked Power."""

import os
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

gi.require_version("CDesktopEnums", "3.0")
from gi.repository import CDesktopEnums, Gio

assert callable(Meta.is_wayland_compositor)
assert Meta.KeyBindingFlags.IGNORE_AUTOREPEAT
assert Cinnamon.ActionMode.LOCK_SCREEN != Cinnamon.ActionMode.UNLOCK_SCREEN
assert CDesktopEnums.MediaKeyType.SHUTDOWN
schema = Gio.SettingsSchemaSource.get_default().lookup(
    "org.cinnamon.settings-daemon.plugins.power", True
)
assert "suspend" in schema.get_key("button-power").get_range().unpack()[1]
print("Cinnamon and Muffin contracts OK")
