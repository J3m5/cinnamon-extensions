import { connectors } from "./core/display.js"
import { start } from "./extension.js"
import type { Platform } from "./types/cinnamon.js"
import type { Request, Shell, StateFile } from "./types/loader.js"

// The deterministic CJS placement scenarios also exercise the engine directly.
export { start } from "./extension.js"
declare const imports: Shell
declare const global: Platform["desktop"] & {
  readonly logError: (error: unknown, uuid: string) => void
  readonly log: (message: string) => void
}
declare const TextEncoder: new () => {
  readonly encode: (text: string) => Uint8Array
}
declare const TextDecoder: new () => {
  // oxlint-disable-next-line typescript/prefer-readonly-parameter-types -- CJS provides a native byte array.
  readonly decode: (data: Uint8Array) => string
}

let uuid = ""
let stop: (() => void) | null = null

export const init = (metadata: { readonly uuid: string }): void => {
  ;({ uuid } = metadata)
}

const readState = (file: StateFile): string => {
  if (!file.query_exists(null)) {
    return "[]"
  }
  const [, bytes] = file.load_contents(null)
  return new TextDecoder().decode(bytes)
}

const writeState = (
  directory: string,
  file: StateFile,
  value: string
): void => {
  const { GLib, Gio } = imports.gi
  if (GLib.mkdir_with_parents(directory, 0o700) !== 0) {
    throw new Error("Cannot create Window Memory state directory")
  }
  file.replace_contents(
    new TextEncoder().encode(value),
    null,
    false,
    Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION,
    null
  )
}

// Muffin can give two outputs the same label. Query connectors asynchronously.
// DisplayConfig runs on the same main loop.
const monitorLabels = (): {
  readonly name: Platform["monitorName"]
  readonly dispose: () => void
} => {
  const { Gio, Meta } = imports.gi
  const { display } = global
  const manager = Meta.MonitorManager?.get()
  let pending: Request | null = null
  let labels: string[] = []
  const refresh = (): void => {
    pending?.cancel()
    pending = null
    const names = Array.from(
      { length: display.get_n_monitors() },
      (_, i) => display.get_monitor_name(i) ?? ""
    )
    labels = names
    if (
      manager === null ||
      manager === undefined ||
      new Set(names).size === names.length
    ) {
      return
    }

    const request = new Gio.Cancellable()
    pending = request
    const service = "org.cinnamon.Muffin.DisplayConfig"
    Gio.DBus.session.call(
      service,
      "/org/cinnamon/Muffin/DisplayConfig",
      service,
      "GetCurrentState",
      null,
      null,
      Gio.DBusCallFlags.NONE,
      2000,
      request,
      (bus, result) => {
        if (request.is_cancelled()) {
          return
        }
        try {
          if (bus === null) {
            throw new Error("Missing D-Bus connection for GetCurrentState")
          }
          const outputs = connectors(bus.call_finish(result).deepUnpack())
          const next = [...names]
          for (const connector of outputs) {
            const index = manager.get_monitor_for_connector(connector)
            const label = names[index]
            if (
              label !== undefined &&
              names.indexOf(label) !== names.lastIndexOf(label)
            ) {
              next[index] = `${label} [${connector}]`
            }
          }
          labels = next
        } catch (error) {
          global.logError(error, uuid)
        }
      }
    )
  }
  refresh()
  const id = manager?.connect("monitors-changed", refresh)
  return {
    name: (index) => labels[index] ?? "",
    dispose(): void {
      pending?.cancel()
      if (id !== undefined) {
        manager?.disconnect(id)
      }
    },
  }
}

export const enable = (): void => {
  if (stop !== null) {
    return
  }
  const { GLib, Gio, Meta } = imports.gi
  const directory = GLib.build_filenamev([GLib.get_user_state_dir(), uuid])
  const fileAt = (name: string): StateFile =>
    Gio.File.new_for_path(GLib.build_filenamev([directory, name]))
  const file = fileAt("positions.json")
  const settings = new imports.ui.settings.ExtensionSettings({}, uuid)
  let monitors: ReturnType<typeof monitorLabels> | null = null
  try {
    monitors = monitorLabels()
    let legacy: string | null = null
    const shutdown = start({
      monitorName: monitors.name,
      desktop: global,
      normal: Meta.WindowType.NORMAL,
      settings,
      now: () => GLib.get_monotonic_time() / 1000,
      debug: (reason) => {
        if (settings.getValue("diagnostics")) {
          global.log(`${uuid}: ${reason}`)
        }
      },
      read: () => {
        const raw = readState(file)
        if (file.query_exists(null) && raw.trimStart().startsWith("[")) {
          legacy = raw
        }
        return raw
      },
      write: (value) => {
        if (legacy !== null) {
          const backup = fileAt("positions.v1.json")
          if (!backup.query_exists(null)) {
            writeState(directory, backup, legacy)
          }
          legacy = null
        }
        writeState(directory, file, value)
      },
      report: (error) => {
        global.logError(error, uuid)
      },
      delay: (callback) =>
        GLib.timeout_add(GLib.PRIORITY_DEFAULT, 180, () => {
          callback()
          return GLib.SOURCE_REMOVE
        }),
      cancel: (id) => {
        GLib.source_remove(id)
      },
    })
    stop = (): void => {
      try {
        monitors?.dispose()
        shutdown()
      } finally {
        settings.finalize()
      }
    }
  } catch (error) {
    monitors?.dispose()
    settings.finalize()
    throw error
  }
}

export const disable = (): void => {
  const shutdown = stop
  stop = null
  shutdown?.()
}
