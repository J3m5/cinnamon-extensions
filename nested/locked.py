"""Drive the installed extension on a private Cinnamon desktop."""

import sys
import time
from pathlib import Path
from gi.repository import Gio, GLib

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import extension


def pump(seconds):
    ctx = GLib.MainContext.default()
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        ctx.iteration(False)
        time.sleep(0.01)


def run(query, bus):
    if not extension.LIVE.is_relative_to(Path.home()):
        raise RuntimeError("Unexpected install target")
    name = "org.freedesktop.login1"
    path = "/org/freedesktop/login1"
    xml = """<node><interface name="org.freedesktop.login1.Manager">
    <method name="Suspend"><arg type="b" direction="in"/></method></interface></node>"""
    calls = []

    def record(_bus, _sender, _path, _interface, method, params, invocation):
        calls.append([method, *params.unpack()])
        invocation.return_value(GLib.Variant("()", ()))

    iface = Gio.DBusNodeInfo.new_for_xml(xml).interfaces[0]
    bus.register_object(path, iface, record, None, None)
    reply = bus.call_sync(
        "org.freedesktop.DBus",
        "/org/freedesktop/DBus",
        "org.freedesktop.DBus",
        "RequestName",
        GLib.Variant("(su)", (name, 4)),
        None,
        0,
        3000,
        None,
    )
    if reply.unpack() != (1,):
        raise RuntimeError("Missing test login manager")

    def ev(cmd):
        return query(
            "(()=>{const m=imports.ui.main,k=m.keybindingManager,c=imports.gi.Cinnamon;"
            + cmd
            + "})()"
        )

    def read():
        return ev("""return Array.from(k.bindings.values()).filter(e=>
            e.bindings?.some(b=>b==='XF86PowerOff'||b==='<Control><Alt>End'))
            .map(e=>[e.name,e.bindings,e.allowedModes]);""")

    def press():
        ev("""const [,b]=k._lookupEntry('locked-power-suspend@local');
        const other=k._lookupEntry('media-keys-'+imports.gi.CDesktopEnums.MediaKeyType.SHUTDOWN)[1];
        if(!b||m._shouldFilterKeybinding(b)||!m._shouldFilterKeybinding(other))
            throw Error('Wrong binding modes');
        return true;""")
        send_power()

    def send_power():
        ev("""const {Clutter,GLib}=imports.gi;
        const seat=Clutter.get_default_backend().get_default_seat();
        global.testKeyboard ??= seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        for(let i=0;i<(m.actionMode===c.ActionMode.LOCK_SCREEN ? 1 : 2);i++){
            global.testKeyboard.notify_keyval(GLib.get_monotonic_time(),Clutter.KEY_PowerOff,Clutter.KeyState.PRESSED);
            global.testKeyboard.notify_keyval(GLib.get_monotonic_time(),Clutter.KEY_PowerOff,Clutter.KeyState.RELEASED);
        }
        return true;""")
        pump(0.3)

    pump(1)
    ev(
        "new imports.gi.Gio.Settings({schema_id:'org.cinnamon.settings-daemon.plugins.power'}).set_string('button-power','suspend');return true;"
    )
    baseline = read()
    extension.manage("install")
    extension.toggle(True)
    result = {"normal": read() == baseline}
    ev("m.screensaverController.lockScreen(false);return true;")
    for _ in range(50):
        if ev(
            "return m.screensaverController.locked && m.actionMode===c.ActionMode.LOCK_SCREEN"
        ):
            break
        pump(0.1)
    else:
        raise RuntimeError("Lock failed")
    pump(1.5)
    press()
    result["locked"] = calls.copy()
    pump(1.5)
    extension.toggle(False)
    result["restoredWhileLocked"] = read() == baseline
    send_power()
    result["disabled"] = calls.copy()
    extension.toggle(True)
    pump(0.3)
    ev("m.actionMode=c.ActionMode.UNLOCK_SCREEN;return true;")
    press()
    result["prompt"] = calls.copy()
    pump(1.5)
    ev(
        "new imports.gi.Gio.Settings({schema_id:'org.cinnamon.settings-daemon.plugins.power'}).set_string('button-power','shutdown');return true;"
    )
    pump(0.15)
    press()
    result["afterChange"] = calls.copy()
    result["stillLocked"] = ev("return m.screensaverController.locked")
    extension.manage("uninstall")
    result["restored"] = (
        read() == baseline
        and not extension.LIVE.exists()
        and not extension.TRANSLATION.exists()
        and not extension.running()
    )
    return result
