import type schema from "../../resources/settings-schema.json"

// Narrow adapter for Cinnamon 6.8 and the Meta-0 typelib shipped by Muffin.
interface Frame {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}
export interface ClientWindow {
  readonly get_wm_class: () => string | null
  readonly get_wm_class_instance: () => string | null
  readonly get_gtk_application_id: () => string | null
  readonly get_frame_rect: () => Frame
  readonly tile_mode: number
  readonly move_to_monitor: (index: number) => void
  readonly get_workspace: () => object | null
  readonly is_on_all_workspaces: () => boolean
  readonly get_monitor: () => number
  readonly get_work_area_for_monitor: (index: number) => Frame
  readonly get_window_type: () => number
  // Muffin returns null for a top-level window even though the GIR type omits it.
  readonly get_transient_for: () => ClientWindow | null
  readonly get_maximized: () => number
  readonly is_fullscreen: () => boolean
  readonly allows_move: () => boolean
  readonly move_frame: (user: boolean, x: number, y: number) => void
  readonly connect: (
    name:
      | "unmanaged"
      | "unmanaging"
      | "position-changed"
      | "size-changed"
      | "monitor-changed"
      | "notify::tile-mode",
    callback: () => void
  ) => number
  readonly disconnect: (id: number) => void
}
export interface Actor {
  readonly get_meta_window: () => ClientWindow | null
}
interface Desktop {
  readonly get_window_actors: () => Actor[]
  readonly display: {
    readonly push_tile: (win: ClientWindow, direction: number) => void
    readonly get_n_monitors: () => number
    readonly get_monitor_name: (index: number) => string | null
    readonly connect: (
      name: "grab-op-end" | "grab-op-begin",
      callback: (
        source: unknown,
        display: unknown,
        client: ClientWindow | null
      ) => void
    ) => number
    readonly disconnect: (id: number) => void
  }
  readonly window_manager: {
    readonly connect: (
      name: "map",
      callback: (source: unknown, actor: Actor) => void
    ) => number
    readonly disconnect: (id: number) => void
  }
}
export interface MonitorManager {
  readonly get_monitor_for_connector: (connector: string) => number
  readonly connect: (signal: "monitors-changed", callback: () => void) => number
  readonly disconnect: (id: number) => void
}

type Schema = typeof schema
interface Preferences {
  readonly getValue: <Key extends keyof Schema>(
    key: Key
  ) => Schema[Key]["default"]
  readonly finalize: () => void
}
export interface Platform {
  readonly monitorName: (index: number) => string
  readonly desktop: Desktop
  readonly normal: number
  readonly settings: Preferences
  readonly read: () => string
  readonly write: (value: string) => void
  readonly delay: (cb: () => void) => number
  readonly cancel: (id: number) => void
  readonly now: () => number
  readonly debug: (reason: string) => void
  readonly report: (error: unknown) => void
}
