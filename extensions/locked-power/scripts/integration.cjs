const { GLib } = imports.gi
const code = new TextDecoder().decode(
  GLib.file_get_contents("dist/locked-power-suspend@local/extension.js")[1]
)
const load = new Function(
  "imports",
  "global",
  code + "\nreturn {init, enable, disable}"
)
const uuid = "locked-power-suspend@local"
function verify(value) {
  if (!value) throw Error("Unexpected binding lifecycle")
}
for (const failure of [
  "none",
  "first",
  "second",
  "throw",
  "absent",
  "null-bus",
  "bad-reply",
  "rejected",
]) {
  const canPress = ["none", "null-bus", "bad-reply", "rejected"].includes(
    failure
  )
  let sync,
    press,
    suspended = 0,
    restored = 0,
    disconnected = false,
    reported = 0
  const shield = {
    locked: false,
    allowKeyboardShortcuts: true,
    connect(name, fn) {
      sync = fn
      return 5
    },
    disconnect(id) {
      disconnected = id === 5
    },
  }
  const manager = {
    _lookupEntry: () => [
      9,
      failure === "absent"
        ? undefined
        : { bindings: ["Ctrl", "XF86PowerOff"], allowedModes: 1 },
    ],
    addHotKeyArray(name, keys, fn, flags, modes) {
      if (name === "media-keys-7") {
        verify(keys.join() === "Ctrl" && modes === 1)
        return failure !== "first"
      }
      if (failure === "throw") throw Error("registration")
      verify(keys.join() === "XF86PowerOff" && flags === 16 && modes === 24)
      press = fn
      return failure !== "second"
    },
    removeHotKey(name) {
      verify(name === uuid)
    },
    setup_media_keys() {
      restored++
    },
  }
  const api = load(
    {
      ui: {
        main: {
          keybindingManager: manager,
          screensaverController: shield,
          actionMode: 8,
        },
      },
      gi: {
        Meta: {
          is_wayland_compositor: () => true,
          KeyBindingFlags: { IGNORE_AUTOREPEAT: 16 },
        },
        CDesktopEnums: { MediaKeyType: { SHUTDOWN: 7 } },
        Cinnamon: { ActionMode: { LOCK_SCREEN: 8, UNLOCK_SCREEN: 16 } },
        GLib: { Variant: GLib.Variant, get_monotonic_time: () => 1 },
        Gio: {
          Settings: class {
            get_string(key) {
              verify(key === "button-power")
              return "suspend"
            }
          },
          DBusCallFlags: { NONE: 0 },
          DBus: {
            system: {
              call(
                service,
                path,
                iface,
                method,
                args,
                reply,
                flags,
                timeout,
                cancel,
                done
              ) {
                verify(
                  service === "org.freedesktop.login1" &&
                    path === "/org/freedesktop/login1"
                )
                verify(
                  iface === "org.freedesktop.login1.Manager" &&
                    method === "Suspend"
                )
                verify(
                  args.get_type_string() === "(b)" &&
                    args.deepUnpack()[0] === false
                )
                suspended++
                const bus = {
                  call_finish() {
                    if (failure === "rejected") throw Error("Suspend rejected")
                    return failure === "bad-reply"
                      ? new GLib.Variant("(b)", [false])
                      : new GLib.Variant("()", [])
                  },
                }
                done(failure === "null-bus" ? null : bus, {})
              },
            },
          },
        },
      },
    },
    { logError: () => reported++ }
  )
  api.init({ uuid })
  api.enable()
  api.enable()
  shield.locked = true
  sync()
  if (canPress) {
    press()
    press()
    verify(suspended === 1)
  }
  shield.locked = false
  sync()
  if (press) press()
  api.disable()
  api.disable()
  verify(
    suspended === (canPress ? 1 : 0) &&
      restored === (failure === "absent" ? 0 : 1) &&
      disconnected &&
      reported ===
        (failure === "throw" || (canPress && failure !== "none") ? 1 : 0)
  )
}
print(
  "CJS activation, duplicate events, unlock, rollback and Suspend replies OK"
)
