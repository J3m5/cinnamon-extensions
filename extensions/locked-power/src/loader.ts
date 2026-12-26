import { start } from "./extension.js"
import type { Shell } from "./types/loader.js"

declare const imports: Shell
declare const global: {
  readonly logError: (error: unknown, name: string) => void
}

let stop: (() => void) | null = null
let name = ""

export const init = (metadata: { readonly uuid: string }): void => {
  name = metadata.uuid
}

const suspend = (): void => {
  const { Gio, GLib } = imports.gi
  Gio.DBus.system.call(
    "org.freedesktop.login1",
    "/org/freedesktop/login1",
    "org.freedesktop.login1.Manager",
    "Suspend",
    new GLib.Variant("(b)", [false]),
    null,
    Gio.DBusCallFlags.NONE,
    -1,
    null,
    (bus, result) => {
      try {
        if (bus === null) {
          throw new Error("Missing D-Bus connection for Suspend")
        }
        if (bus.call_finish(result).get_type_string() !== "()") {
          throw new Error("Unexpected Suspend reply")
        }
      } catch (error) {
        global.logError(error, name)
      }
    }
  )
}

export const enable = (): void => {
  const { Gio, GLib, Meta, Cinnamon, CDesktopEnums } = imports.gi
  if (stop !== null || !Meta.is_wayland_compositor()) {
    return
  }
  const { main } = imports.ui
  const { LOCK_SCREEN, UNLOCK_SCREEN } = Cinnamon.ActionMode
  const power = new Gio.Settings({
    schema_id: "org.cinnamon.settings-daemon.plugins.power",
  })
  stop = start({
    manager: main.keybindingManager,
    shield: main.screensaverController,
    name,
    shutdownName: `media-keys-${CDesktopEnums.MediaKeyType.SHUTDOWN}`,
    flags: Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
    modes: LOCK_SCREEN | UNLOCK_SCREEN,
    inLockMode: () =>
      main.actionMode === LOCK_SCREEN || main.actionMode === UNLOCK_SCREEN,
    action: () => power.get_string("button-power"),
    now: () => GLib.get_monotonic_time(),
    suspend,
    report: (error) => {
      global.logError(error, name)
    },
  })
}

export const disable = (): void => {
  stop?.()
  stop = null
}
