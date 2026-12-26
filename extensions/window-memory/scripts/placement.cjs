// Exercise the packaged TypeScript engine with deterministic Muffin signals.
const { GLib } = imports.gi
const code = new TextDecoder().decode(
  GLib.file_get_contents("dist/window-memory@j3m5/extension.js")[1]
)
const engine = new Function(code + "\nreturn WindowMemory")()
function verify(ok, reason) {
  if (!ok) throw new Error(reason)
}
const signals = () => {
  const events = new Map()
  return {
    events,
    connect(name, fn) {
      events.set(name, fn)
      return name
    },
    disconnect(id) {
      events.delete(id)
    },
    emit(name, ...args) {
      events.get(name)?.(this, ...args)
    },
  }
}
const windows = new Set()
const timers = new Map()
let id = 0,
  now = 0,
  data = "[]"
const drain = () => {
  for (let i = 0; i < 20 && timers.size; i++) {
    const pending = [...timers]
    now += 180
    for (const [key, fn] of pending) if (timers.delete(key)) fn()
  }
  verify(!timers.size, "Unbounded timer")
}
const settings = {
  monitor: true,
  "skip-duplicates": true,
  exclude: "",
  "resume-apps": "editor",
}
const display = {
  ...signals(),
  get_n_monitors: () => 2,
  get_monitor_name: (i) => ["panel", "HDMI"][i],
  push_tile(w, dir) {
    w.tile_mode = { "0,-3": 1, "0,-4": 2, "1,-2": 4, "2,-2": 6 }[
      [w.tile_mode, dir]
    ]
    w.emit("notify::tile-mode")
  },
}
const manager = signals()
const platform = {
  monitorName: (i) => display.get_monitor_name(i),
  desktop: {
    display,
    window_manager: manager,
    get_window_actors: () =>
      [...windows].map((w) => ({ get_meta_window: () => w })),
  },
  normal: 0,
  settings: { getValue: (k) => settings[k] },
  read: () => data,
  write: (v) => {
    data = v
  },
  report: (e) => {
    throw e
  },
  debug: () => {},
  now: () => now,
  delay: (fn) => {
    timers.set(++id, fn)
    return id
  },
  cancel: (key) => timers.delete(key),
}
function open(tile = 0, screen = 0, app = "editor") {
  const w = {
    ...signals(),
    tile_mode: tile,
    screen,
    app,
    x: 10,
    moves: 0,
    get_wm_class: () => w.app,
    get_wm_class_instance: () => w.app,
    get_gtk_application_id: () => null,
    get_workspace: () => null,
    is_on_all_workspaces: () => false,
    get_monitor: () => w.screen,
    get_window_type: () => 0,
    get_transient_for: () => null,
    allows_move: () => true,
    is_fullscreen: () => false,
    get_maximized: () => (w.tile_mode ? 2 : 0),
    get_work_area_for_monitor: (i) => ({
      x: i * 2000,
      y: 0,
      width: 2000,
      height: 1200,
    }),
    get_frame_rect: () => ({
      x: w.screen * 2000 + w.x,
      y: 100,
      width: 900,
      height: 550,
    }),
    move_to_monitor: (i) => {
      w.screen = i
    },
    move_frame: (_, x) => {
      w.moves++
      w.x = x - 2000 * w.screen
    },
    close() {
      w.emit("unmanaging")
      windows.delete(w)
      w.emit("unmanaged")
    },
  }
  windows.add(w)
  manager.emit("map", { get_meta_window: () => w })
  return w
}
const left = open(4, 1),
  right = open(6, 1)
const stop = engine.start(platform)
drain()
left.close()
const next = open()
drain()
verify(
  next.screen === 1 && next.tile_mode === 4,
  "Missing lower-left tile after restart"
)
verify(right.tile_mode === 6 && !right.moves, "Sibling moved")
stop()
for (const scenario of [
  "protected",
  "expired",
  "occupied",
  "ambiguous",
  "missing",
  "manual",
]) {
  windows.clear()
  data = "[]"
  settings["resume-apps"] = scenario === "protected" ? "" : "editor"
  const a = open(4, 1),
    b = open(6, 1)
  const disable = engine.start(platform)
  a.close()
  if (scenario === "expired") now += 31000
  if (scenario === "occupied") open(1, 1, "other")
  if (scenario === "ambiguous") b.close()
  if (scenario === "missing") display.get_n_monitors = () => 1
  const w = open()
  if (scenario === "manual") display.emit("grab-op-begin", display, w)
  drain()
  verify(!w.moves && w.tile_mode === 0 && w.screen === 0, scenario)
  disable()
  display.get_n_monitors = () => 2
  verify(
    !timers.size &&
      !display.events.size &&
      !manager.events.size &&
      [...windows].every((w) => !w.events.size),
    "Signal leak"
  )
}
windows.clear()
data = "[]"
const disable = engine.start(platform)
const keyboard = open(0, 1)
drain()
keyboard.x = 321
keyboard.emit("position-changed")
keyboard.close()
const slow = open(0, 0, "")
const first = [...timers.values()][0]
timers.clear()
first()
slow.app = "editor"
drain()
verify(
  slow.x === 321 && slow.screen === 1 && slow.moves === 1,
  "Immediate close or late identity"
)
display.get_n_monitors = () => 1
slow.screen = 0
slow.emit("monitor-changed")
drain()
verify(JSON.parse(data).rows[0].monitor === "HDMI", "Disconnected monitor lost")
disable()
print("Placement OK")
