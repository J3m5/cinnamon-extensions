import type { Actor, ClientWindow, Platform } from "./types/cinnamon.js"
import type { Saved } from "./core/state.js"
import { rememberPosition, restorePosition } from "./core/geometry.js"
import {
  decode,
  directions,
  findMonitor,
  identity,
  overlaps,
  select,
  update,
} from "./core/state.js"

// One mutable record per live window owns the signal and timer lifecycle.
/* oxlint-disable typescript/prefer-readonly-parameter-types */
interface Watch {
  ids: number[]
  timer?: number
  row?: Saved
  state: "opening" | "watching" | "restoring" | "grabbing" | "closing"
  changed: boolean
}

export const start = (platform: Platform): (() => void) => {
  const {
    desktop: { display, window_manager: manager },
    settings,
  } = platform
  let rows = decode(platform.read())
  const watches = new Map<ClientWindow, Watch>()
  const released = new Map<Saved, number>()
  const guard = (fn: () => void): void => {
    try {
      fn()
    } catch (error) {
      platform.report(error)
    }
  }
  const keyOf = (win: ClientWindow): string =>
    win.get_window_type() === platform.normal &&
    win.get_transient_for() === null
      ? identity(
          win.get_wm_class() ?? win.get_gtk_application_id() ?? "",
          win.get_wm_class_instance() ?? "",
          String(settings.getValue("exclude"))
        )
      : ""
  const resume = (win: ClientWindow): boolean => {
    const name = (
      win.get_wm_class() ??
      win.get_gtk_application_id() ??
      ""
    ).toLowerCase()
    return (
      name !== "" &&
      String(settings.getValue("resume-apps"))
        .toLowerCase()
        .split(",")
        .some((value) => value.trim() === name)
    )
  }
  const names = (): string[] =>
    Array.from({ length: display.get_n_monitors() }, (_, i) =>
      platform.monitorName(i)
    )
  const others = (win: ClientWindow): ClientWindow[] =>
    [...watches.entries()]
      .filter(([w, track]) => w !== win && track.state !== "closing")
      .map(([w]) => w)
  const snapshot = (win: ClientWindow): Saved | undefined => {
    const key = keyOf(win)
    const index = win.get_monitor()
    const tile = win.tile_mode
    if (
      key === "" ||
      index < 0 ||
      win.is_fullscreen() ||
      (tile === 0
        ? win.get_maximized() !== 0 || !win.allows_move()
        : directions(tile).length === 0)
    ) {
      return undefined
    }
    const frame = win.get_frame_rect()
    if (frame.width <= 0 || frame.height <= 0) {
      return undefined
    }
    const monitor = platform.monitorName(index)
    return {
      key,
      monitor,
      ...rememberPosition(frame, win.get_work_area_for_monitor(index)),
      width: frame.width,
      height: frame.height,
      ...(tile === 0 ? {} : { tile }),
    }
  }
  const chooseSlot = (
    siblings: readonly ClientWindow[],
    existing: readonly Saved[],
    current: Saved,
    watch: Watch,
    initial: boolean
  ): number | undefined => {
    const held = new Set<number>()
    for (const w of siblings) {
      const peer = watches.get(w)
      if (peer === undefined) {
        continue
      }
      if (peer.row !== undefined) {
        held.add(peer.row.slot ?? 0)
      }
    }
    let slot = 0
    const match = existing.find(
      (r) =>
        r.tile === current.tile &&
        r.monitor === current.monitor &&
        r.x === current.x &&
        r.y === current.y
    )
    if (
      initial &&
      match === undefined &&
      existing.length > 0 &&
      siblings.length === 0
    ) {
      return undefined
    }
    const prior = watch.row ?? match
    if (prior !== undefined && !held.has(prior.slot ?? 0)) {
      slot = prior.slot ?? 0
    } else {
      while (held.has(slot) || existing.some((r) => (r.slot ?? 0) === slot)) {
        slot += 1
      }
    }
    return slot
  }
  const save = (win: ClientWindow, watch: Watch, initial = false): void => {
    const current = snapshot(win)
    if (current === undefined) {
      return
    }
    const siblings = others(win).filter((w) => keyOf(w) === current.key)
    const multi = resume(win)
    if (
      !multi &&
      siblings.length > 0 &&
      settings.getValue("skip-duplicates") === true
    ) {
      return
    }
    const existing = rows.filter((r) => r.key === current.key)
    if (initial && !multi && existing.length > 0) {
      const prior = existing.at(-1)
      if (prior !== undefined) {
        watch.row = prior
      }
      return
    }
    const prior = watch.row ?? existing.at(-1)
    if (
      prior !== undefined &&
      prior.monitor !== current.monitor &&
      prior.monitor !== display.get_monitor_name(win.get_monitor()) &&
      findMonitor(names(), prior.monitor, -1) < 0
    ) {
      return
    }
    const slot = multi
      ? chooseSlot(siblings, existing, current, watch, initial)
      : 0
    if (slot === undefined) {
      return
    }
    const row = { ...current, slot }
    const next = update(rows, row)
    platform.write(JSON.stringify({ version: 2, rows: next }))
    rows = next
    watch.row = row
    for (const entry of released.keys()) {
      if (!rows.includes(entry)) {
        released.delete(entry)
      }
    }
  }
  const cancel = (watch: Watch): void => {
    if (watch.timer !== undefined) {
      platform.cancel(watch.timer)
    }
    delete watch.timer
  }
  const later = (watch: Watch, fn: () => void): void => {
    cancel(watch)
    watch.timer = platform.delay(() => {
      delete watch.timer
      guard(fn)
    })
  }
  const apply = (
    win: ClientWindow,
    watch: Watch,
    saved: Saved,
    original: number,
    index: number,
    tile: number
  ): void => {
    watch.row = saved
    released.delete(saved)
    watch.state = "restoring"
    if (index !== original) {
      win.move_to_monitor(index)
    }
    const position = restorePosition(
      saved,
      win.get_frame_rect(),
      win.get_work_area_for_monitor(index)
    )
    if (tile === 0) {
      win.move_frame(false, position.x, position.y)
    } else if (win.get_monitor() === index) {
      for (const direction of directions(tile)) {
        display.push_tile(win, direction)
      }
    }
    later(watch, () => {
      watch.state = "watching"
      const frame = win.get_frame_rect()
      const ok =
        win.get_monitor() === index &&
        win.tile_mode === tile &&
        frame.width > 0 &&
        frame.height > 0 &&
        (tile !== 0 || (frame.x === position.x && frame.y === position.y))
      const reason = tile === 0 ? "position restored" : "native tile restored"
      platform.debug(ok ? reason : "placement not confirmed")
    })
  }
  const restore = (win: ClientWindow, watch: Watch, current: Saved): void => {
    const peers = others(win)
    const multi = resume(win)
    const duplicate =
      peers.some((w) => keyOf(w) === current.key) &&
      (multi || settings.getValue("skip-duplicates") === true)
    const options = rows.filter((r) => r.key === current.key)
    const recent = options.filter(
      (r) => (released.get(r) ?? 0) > platform.now()
    )
    const saved = select(options, recent, duplicate, multi)
    watch.state = "watching"
    if (current.tile !== undefined) {
      save(win, watch, true)
      return
    }
    if (saved === undefined) {
      platform.debug(
        duplicate ? "duplicate or ambiguous slot" : "no eligible placement"
      )
      return
    }
    const original = win.get_monitor()
    const target =
      settings.getValue("monitor") === true
        ? findMonitor(names(), saved.monitor, -1)
        : original
    const index = target < 0 ? original : target
    if (target < 0 && (duplicate || saved.tile !== undefined)) {
      platform.debug("monitor unavailable")
      return
    }
    const tile = saved.tile ?? 0
    if (
      peers.some((w) => {
        if (
          w.get_monitor() !== index ||
          (!w.is_on_all_workspaces() &&
            !win.is_on_all_workspaces() &&
            w.get_workspace() !== win.get_workspace())
        ) {
          return false
        }
        if (tile !== 0) {
          return overlaps(tile, w.tile_mode)
        }
        const tracker = watches.get(w)
        const other = tracker === undefined ? undefined : tracker.row
        return (
          multi &&
          other !== undefined &&
          other.key === saved.key &&
          other.x === saved.x &&
          other.y === saved.y
        )
      })
    ) {
      platform.debug("occupied")
      return
    }
    apply(win, watch, saved, original, index, tile)
  }
  const detach = (win: ClientWindow, watch: Watch): void => {
    cancel(watch)
    watches.delete(win)
    for (const id of watch.ids) {
      win.disconnect(id)
    }
  }
  const attach = (win: ClientWindow, initial: boolean): void => {
    if (
      watches.has(win) ||
      win.get_window_type() !== platform.normal ||
      win.get_transient_for() !== null
    ) {
      return
    }
    const watch: Watch = {
      ids: [],
      state: initial ? "watching" : "opening",
      changed: false,
    }
    watches.set(win, watch)
    const commit = (): void => {
      watch.changed = false
      save(win, watch)
    }
    const change = (): void => {
      if (watch.state !== "watching") {
        return
      }
      watch.changed = true
      later(watch, commit)
    }
    for (const name of [
      "position-changed",
      "size-changed",
      "monitor-changed",
      "notify::tile-mode",
    ] as const) {
      watch.ids.push(
        win.connect(name, () => {
          guard(change)
        })
      )
    }
    watch.ids.push(
      win.connect("unmanaging", () => {
        guard(() => {
          cancel(watch)
          if (watch.changed || watch.state === "grabbing") {
            commit()
          }
          watch.state = "closing"
          if (watch.row !== undefined && resume(win)) {
            released.set(watch.row, platform.now() + 30_000)
          }
        })
      }),
      win.connect("unmanaged", () => {
        guard(() => {
          detach(win, watch)
        })
      })
    )
    if (initial) {
      return
    }
    let tries = 0
    let previous = ""
    const ready = (): void => {
      const current = snapshot(win)
      tries += 1
      const signature = JSON.stringify(current)
      if (current !== undefined && signature === previous) {
        restore(win, watch, current)
      } else if (tries < 6) {
        previous = signature
        later(watch, ready)
      } else {
        watch.state = "watching"
        platform.debug("window not ready")
      }
    }
    later(watch, ready)
  }
  for (const actor of platform.desktop.get_window_actors()) {
    const win = actor.get_meta_window()
    if (win !== null) {
      guard(() => {
        attach(win, true)
      })
    }
  }
  for (const [win, watch] of watches) {
    guard(() => {
      save(win, watch, true)
    })
  }
  const map = manager.connect("map", (_, actor: Actor) => {
    guard(() => {
      const win = actor.get_meta_window()
      if (win !== null) {
        attach(win, false)
      }
    })
  })
  const begin = display.connect("grab-op-begin", (_source, _display, win) => {
    guard(() => {
      if (win === null) {
        return
      }
      const watch = watches.get(win)
      if (watch !== undefined) {
        cancel(watch)
        watch.state = "grabbing"
      }
    })
  })
  const end = display.connect("grab-op-end", (_source, _display, win) => {
    guard(() => {
      if (win === null) {
        return
      }
      const watch = watches.get(win)
      if (watch !== undefined) {
        cancel(watch)
        watch.state = "watching"
        watch.changed = false
        save(win, watch)
      }
    })
  })
  return () => {
    manager.disconnect(map)
    display.disconnect(begin)
    display.disconnect(end)
    for (const [win, watch] of watches) {
      guard(() => {
        detach(win, watch)
      })
    }
  }
}
