import type { Actor, ClientWindow, Platform } from "./types/cinnamon.js"
import { rememberPosition, restorePosition } from "./core/geometry.js"
import { decode, findMonitor, identity, update } from "./core/state.js"

const eligible = (win: ClientWindow): boolean =>
  win.get_monitor() >= 0 &&
  win.get_maximized() === 0 &&
  !win.is_fullscreen() &&
  win.allows_move()

export const start = (platform: Platform): (() => void) => {
  const { desktop, settings } = platform
  const { display, window_manager: manager } = desktop
  let rows = decode(platform.read())
  const seen = new WeakSet<ClientWindow>()
  const pending = new Map<ClientWindow, () => void>()
  const guard = (fn: () => void): void => {
    try {
      fn()
    } catch (error) {
      platform.report(error)
    }
  }
  const keyOf = (win: ClientWindow): string => {
    if (
      win.get_window_type() !== platform.normal ||
      win.get_transient_for() !== null
    ) {
      return ""
    }
    return identity(
      win.get_wm_class() ?? win.get_gtk_application_id() ?? "",
      win.get_wm_class_instance() ?? "",
      String(settings.getValue("exclude"))
    )
  }
  const monitorName = (index: number): string =>
    display.get_monitor_name(index) ?? ""
  const save = (win: ClientWindow): void => {
    const cancelPending = pending.get(win)
    if (cancelPending !== undefined) {
      cancelPending()
    }
    const key = keyOf(win)
    if (key === "" || !eligible(win)) {
      return
    }
    const index = win.get_monitor()
    const offset = rememberPosition(
      win.get_frame_rect(),
      win.get_work_area_for_monitor(index)
    )
    const next = update(rows, { key, monitor: monitorName(index), ...offset })
    platform.write(JSON.stringify(next))
    rows = next
  }
  const restore = (win: ClientWindow): void => {
    const key = keyOf(win)
    const saved = rows.find((row) => row.key === key)
    if (saved === undefined || !eligible(win)) {
      return
    }
    if (
      settings.getValue("skip-duplicates") === true &&
      desktop.get_window_actors().some((actor) => {
        const other = actor.get_meta_window()
        return other !== null && other !== win && keyOf(other) === key
      })
    ) {
      return
    }
    const current = win.get_monitor()
    const names = Array.from({ length: display.get_n_monitors() }, (_, i) =>
      monitorName(i)
    )
    const index =
      settings.getValue("monitor") === true
        ? findMonitor(names, saved.monitor, current)
        : current
    const position = restorePosition(
      saved,
      win.get_frame_rect(),
      win.get_work_area_for_monitor(index)
    )
    win.move_frame(false, position.x, position.y)
  }
  for (const actor of desktop.get_window_actors()) {
    const win = actor.get_meta_window()
    if (win !== null) {
      seen.add(win)
    }
  }
  const schedule = (actor: Actor): void => {
    const win = actor.get_meta_window()
    if (
      win === null ||
      seen.has(win) ||
      win.get_window_type() !== platform.normal
    ) {
      return
    }
    seen.add(win)
    // One first-map delay lets Wayland clients supply their app ID and size.
    let closed = 0
    const timer = platform.delay(() => {
      guard(() => {
        pending.delete(win)
        win.disconnect(closed)
        restore(win)
      })
    })
    closed = win.connect("unmanaged", () => {
      pending.delete(win)
      platform.cancel(timer)
    })
    pending.set(win, () => {
      pending.delete(win)
      platform.cancel(timer)
      win.disconnect(closed)
    })
  }
  const map = manager.connect("map", (_, actor) => {
    guard(() => {
      schedule(actor)
    })
  })
  let grab = 0
  try {
    grab = display.connect("grab-op-end", (_source, _display, win) => {
      if (win !== null) {
        guard(() => {
          save(win)
        })
      }
    })
  } catch (error) {
    manager.disconnect(map)
    throw error
  }
  return () => {
    manager.disconnect(map)
    display.disconnect(grab)
    for (const cancel of pending.values()) {
      guard(cancel)
    }
  }
}
