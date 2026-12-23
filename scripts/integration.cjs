// Run the packaged code in CJS with a fake compositor and real GLib/Gio storage.
const { GLib, Gio } = imports.gi
const temp = GLib.dir_make_tmp("window-memory-XXXXXX")
const uuid = "window-memory@j3m5"
const file = `${temp}/${uuid}/positions.json`
const callbacks = new Map()
const timers = new Map()
function drain() {
  for (let n = 0; n < 10 && timers.size; n++) {
    const next = timers.get(1)
    timers.clear()
    next()
  }
}
let client = null
const moves = []
let finalized = 0
const signals = {
  connect(name, fn) {
    callbacks.set(name, fn)
    return name
  },
  disconnect(id) {
    callbacks.delete(id)
  },
}
const desktop = {
  display: {
    ...signals,
    get_n_monitors: () => 2,
    get_monitor_name: (i) => ["eDP", "HDMI"][i],
  },
  window_manager: signals,
  get_window_actors: () => [],
  logError(e) {
    throw e
  },
}
const mock = {
  gi: {
    Gio,
    Meta: { WindowType: { NORMAL: 0 } },
    GLib: {
      get_monotonic_time: () => 1,
      get_user_state_dir: () => temp,
      build_filenamev: (parts) => parts.join("/"),
      mkdir_with_parents: (name, mode) => GLib.mkdir_with_parents(name, mode),
      timeout_add(_priority, _ms, fn) {
        timers.set(1, fn)
        return 1
      },
      source_remove(id) {
        timers.delete(id)
      },
    },
  },
  ui: {
    settings: {
      ExtensionSettings: class {
        getValue(key) {
          return key === "exclude" || key === "resume-apps"
            ? ""
            : key !== "diagnostics"
        }
        finalize() {
          finalized++
        }
      },
    },
  },
}
function windowAt(index) {
  return {
    ...signals,
    get_wm_class: () => "Editor",
    get_wm_class_instance: () => "main",
    tile_mode: 0,
    get_monitor: () => index,
    move_to_monitor: (target) => {
      index = target
    },
    get_window_type: () => 0,
    get_transient_for: () => null,
    allows_move: () => true,
    is_fullscreen: () => false,
    get_maximized: () => 0,
    get_work_area_for_monitor: (i) => ({
      x: i * 2048,
      y: 30,
      width: 2048,
      height: 1250,
    }),
    get_frame_rect: () => ({ x: 2150, y: 130, width: 850, height: 650 }),
    move_frame(user, x, y) {
      moves.push([user, x, y])
    },
  }
}
function assert(ok, message) {
  if (!ok) {
    throw new Error(message)
  }
}
function map(win) {
  client = win
  callbacks.get("map")(null, { get_meta_window: () => client })
}
const code = new TextDecoder().decode(
  GLib.file_get_contents(`dist/${uuid}/extension.js`)[1]
)
const api = new Function(
  "imports",
  "global",
  `${code}\nreturn {init,enable,disable};`
)(mock, desktop)
try {
  GLib.mkdir_with_parents(`${temp}/${uuid}`, 0o700)
  GLib.file_set_contents(file, "[]")
  api.init({ uuid })
  api.enable()
  map(windowAt(1))
  callbacks.get("grab-op-end")(desktop.display, desktop.display, client, 0)
  assert(
    new TextDecoder().decode(
      GLib.file_get_contents(`${temp}/${uuid}/positions.v1.json`)[1]
    ) === "[]",
    "Missing original history"
  )
  api.disable()
  api.enable()
  map(windowAt(0))
  drain()
  assert(JSON.stringify(moves) === "[[false,2150,130]]", "Wrong saved position")
  map(client)
  assert(timers.size === 0, "Repeated mapping moved an existing client")
  callbacks.get("unmanaged")()
  map({ ...windowAt(0), get_maximized: () => 3 })
  drain()
  assert(moves.length === 1, "Maximized window moved")
  callbacks.get("unmanaged")()
  map(windowAt(0))
  callbacks.get("unmanaged")()
  callbacks.delete("unmanaged")
  assert(timers.size === 0, "Pending timer on closed window")
  map(windowAt(0))
  api.disable()
  assert(
    callbacks.size === 0 && timers.size === 0 && finalized === 2,
    "Cleanup failed"
  )
  print(
    "CJS integration OK: signals, disk persistence, restore, cancellation, disable"
  )
} finally {
  GLib.unlink(`${temp}/${uuid}/positions.v1.json`)
  GLib.unlink(file)
  GLib.rmdir(`${temp}/${uuid}`)
  GLib.rmdir(temp)
}
