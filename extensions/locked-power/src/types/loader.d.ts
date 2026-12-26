import type { Native } from "#cinnamon-native"
import type { Bus } from "../../../../packages/cinnamon-types/dbus.js"
import type { Platform } from "./cinnamon.js"

export interface Shell {
  readonly ui: {
    readonly main: {
      readonly keybindingManager: Platform["manager"]
      readonly screensaverController: Platform["shield"]
      readonly actionMode: number
    }
  }
  readonly gi: Native<{
    readonly Cinnamon: {
      readonly ActionMode: {
        readonly LOCK_SCREEN: number
        readonly UNLOCK_SCREEN: number
      }
    }
    readonly CDesktopEnums: {
      readonly MediaKeyType: { readonly SHUTDOWN: number }
    }
    readonly Meta: {
      readonly is_wayland_compositor: () => boolean
      readonly KeyBindingFlags: { readonly IGNORE_AUTOREPEAT: number }
    }
    readonly GLib: {
      readonly Variant: new (
        signature: "(b)",
        values: readonly [boolean]
      ) => object
    }
    readonly Gio: {
      readonly Settings: new (options: { readonly schema_id: string }) => {
        readonly get_string: (key: "button-power") => string
      }
      readonly DBus: { readonly system: Bus<"Suspend"> }
    }
  }>
}
