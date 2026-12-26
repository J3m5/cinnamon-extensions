import type { Native } from "#cinnamon-native"
import type { Bus } from "../../../../packages/cinnamon-types/dbus.js"
import type { MonitorManager, Platform } from "./cinnamon.js"

export interface StateFile {
  readonly query_exists: (cancel: null) => boolean
  readonly load_contents: (
    cancel: null
  ) => readonly [boolean, Uint8Array, string]
  readonly replace_contents: (
    // oxlint-disable-next-line typescript/prefer-readonly-parameter-types -- Gio accepts native byte arrays.
    data: Uint8Array,
    etag: null,
    backup: boolean,
    flags: number,
    cancel: null
  ) => unknown
}

export interface Request {
  readonly cancel: () => void
  readonly is_cancelled: () => boolean
}

export interface Shell {
  readonly ui: {
    readonly settings: {
      readonly ExtensionSettings: new (
        owner: object,
        uuid: string
      ) => Platform["settings"]
    }
  }
  readonly gi: Native<{
    readonly GLib: {
      readonly mkdir_with_parents: (path: string, mode: number) => number
      readonly get_user_state_dir: () => string
      readonly build_filenamev: (parts: readonly string[]) => string
      readonly timeout_add: (
        priority: number,
        ms: number,
        callback: () => boolean
      ) => number
      readonly source_remove: (id: number) => boolean
      readonly PRIORITY_DEFAULT: number
      readonly SOURCE_REMOVE: boolean
    }
    readonly Meta: {
      readonly MonitorManager?: { readonly get: () => MonitorManager | null }
      readonly WindowType: { readonly NORMAL: number }
    }
    readonly Gio: {
      readonly File: { readonly new_for_path: (path: string) => StateFile }
      readonly FileCreateFlags: {
        readonly PRIVATE: number
        readonly REPLACE_DESTINATION: number
      }
      readonly DBus: { readonly session: Bus<"GetCurrentState"> }
      readonly Cancellable: new () => Request
    }
  }>
}
