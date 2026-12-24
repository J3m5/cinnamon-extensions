const Main = imports.ui.main;
const {Gio, GLib, Meta, Cinnamon, CDesktopEnums} = imports.gi;
const POWER = 'XF86PowerOff';
const NAME = 'locked-power-suspend@local';
const MODES = Cinnamon.ActionMode.LOCK_SCREEN | Cinnamon.ActionMode.UNLOCK_SCREEN;
let signal = 0;
let power, active = false;
let last = -Infinity;

function init() {}

function suspend() {
    Gio.DBus.system.call('org.freedesktop.login1', '/org/freedesktop/login1',
        'org.freedesktop.login1.Manager', 'Suspend', new GLib.Variant('(b)', [false]),
        null, Gio.DBusCallFlags.NONE, -1, null, (bus, result) => {
            try { bus.call_finish(result); } catch (e) { global.logError(e, NAME); }
        });
}

function pressed() {
    const shield = Main.screensaverController;
    if (!shield.locked || !shield.allowKeyboardShortcuts ||
        !(Main.actionMode & MODES) || power.get_string('button-power') !== 'suspend')
        return;
    const now = GLib.get_monotonic_time();
    if (now - last < 1500000) return;
    last = now;
    suspend();
}

function reset() {
    if (!active) return;
    active = false;
    Main.keybindingManager.removeHotKey(NAME);
    Main.keybindingManager.setup_media_keys();
}

function syncLock() {
    reset();
    if (!Main.screensaverController.locked || power.get_string('button-power') !== 'suspend') return;
    const manager = Main.keybindingManager;
    const name = 'media-keys-' + CDesktopEnums.MediaKeyType.SHUTDOWN;
    const [, original] = manager._lookupEntry(name);
    if (!original || !original.bindings.includes(POWER)) return;
    const flags = Meta.KeyBindingFlags.IGNORE_AUTOREPEAT;
    active = true;
    try {
        const rest = original.bindings.filter(k => k !== POWER);
        if (!manager.addHotKeyArray(name, rest, original.callback, flags, original.allowedModes) ||
            !manager.addHotKeyArray(NAME, [POWER], pressed, flags, MODES))
            reset();
    } catch (e) {
        reset();
        global.logError(e, NAME);
    }
}

function enable() {
    if (signal || !Meta.is_wayland_compositor()) return;
    power = new Gio.Settings({schema_id:'org.cinnamon.settings-daemon.plugins.power'});
    signal = Main.screensaverController.connect('locked-changed', syncLock);
    syncLock();
}

function disable() {
    if (signal) Main.screensaverController.disconnect(signal);
    signal = 0;
    reset();
    power = null;
}
