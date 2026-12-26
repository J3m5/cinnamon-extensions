import { uuid } from "./fixture.js"
import {
  pause,
  toggle,
  until,
} from "../../../packages/cinnamon-tooling/nested/shell.js"
import { expect } from "vite-plus/test"

interface Rect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}
type Backend = "wayland" | "x11"
interface Window {
  readonly get_wm_class: () => string | null
  readonly get_wm_class_instance: () => string | null
  readonly get_title: () => string
  readonly get_pid: () => number
  readonly get_monitor: () => number
  readonly get_client_type: () => number
  readonly get_work_area_for_monitor: (index: number) => Rect
  readonly get_frame_rect: () => Rect
  readonly move_to_monitor: (index: number) => void
  readonly move_frame: (user: boolean, x: number, y: number) => void
  readonly tile_mode: number
}
declare const global: {
  get_window_actors: () => readonly {
    readonly get_meta_window: () => Window | null
  }[]
  display: {
    get_monitor_name: (index: number) => string
    push_tile: (win: Window, direction: number) => void
  }
}
declare const imports: {
  gi: {
    GLib: {
      get_user_state_dir: () => string
      file_test: (file: string, flags: number) => boolean
      FileTest: { IS_REGULAR: number }
    }
    Meta: {
      WindowClientType: { WAYLAND: number; X11: number }
      MotionDirection: { LEFT: number; RIGHT: number; DOWN: number }
    }
    Gio: {
      SubprocessLauncher: new (options: { flags: number }) => {
        setenv: (name: string, value: string, overwrite: boolean) => void
        spawnv: (args: readonly string[]) => {
          get_identifier: () => string
          force_exit: () => void
          wait: (cancel: null) => boolean
        }
      }
    }
  }
}
const script = `imports.gi.versions.Gtk="3.0"
const {Gtk,GLib}=imports.gi
GLib.set_prgname("j3m5-window-memory-"+GLib.getenv("GDK_BACKEND"))
Gtk.init(null)
const win=new Gtk.Window({title:"Window Memory test"})
win.set_default_size(360,220)
win.set_accept_focus(false)
win.show_all()
GLib.timeout_add_seconds(0,8,()=>{Gtk.main_quit();return false})
Gtk.main()`
export const enable = async (on: boolean): Promise<void> => {
  await toggle(uuid, on)
}
const findWindow = async (pid: number, backend: Backend): Promise<Window> => {
  const find = (): Window | undefined =>
    global
      .get_window_actors()
      .map((actor) => actor.get_meta_window())
      .filter((win) => win !== null)
      .find(
        (win) =>
          win.get_pid() === pid &&
          win.get_title() === "Window Memory test" &&
          Boolean(win.get_wm_class())
      )
  await until(() => find() !== undefined, `Missing ${backend} GTK window`)
  const win = find()
  if (win === undefined) {
    throw new Error("GTK window disappeared")
  }
  const types = imports.gi.Meta.WindowClientType
  expect(win.get_client_type()).toBe(
    backend === "wayland" ? types.WAYLAND : types.X11
  )
  return win
}
const sample = async (
  backend: Backend,
  use: (win: Window) => Promise<void>
): Promise<void> => {
  const launcher = new imports.gi.Gio.SubprocessLauncher({ flags: 0 })
  launcher.setenv("GDK_BACKEND", backend, true)
  const probe = launcher.spawnv(["cjs", "-c", script])
  try {
    const pid = Number(probe.get_identifier())
    const win = await findWindow(pid, backend)
    await use(win)
  } finally {
    probe.force_exit()
    // oxlint-disable-next-line unicorn/no-null -- No Gio.Cancellable.
    probe.wait(null)
    await pause(300)
  }
}
const frame = (win: Window): string => {
  const rect = win.get_frame_rect()
  const area = win.get_work_area_for_monitor(win.get_monitor())
  return JSON.stringify([
    win.get_wm_class(),
    win.get_wm_class_instance(),
    global.display.get_monitor_name(win.get_monitor()),
    rect.x - area.x,
    rect.y - area.y,
    rect.width,
    rect.height,
    win.get_monitor(),
    win.tile_mode,
    win.get_client_type(),
  ])
}
interface Placement {
  readonly backend: Backend
  readonly target: number
  readonly tiled: boolean
  readonly mixed: boolean
}
const coordinates = (mixed: boolean): readonly [number, number] =>
  mixed ? [192, 160] : [128, 112]
const place = (
  win: Window,
  { backend, target, tiled, mixed }: Placement
): void => {
  const [x, y] = coordinates(mixed)
  const area = win.get_work_area_for_monitor(target)
  if (tiled) {
    expect(win.tile_mode).toBe(0)
    const directions = imports.gi.Meta.MotionDirection
    global.display.push_tile(
      win,
      backend === "wayland" ? directions.LEFT : directions.RIGHT
    )
    global.display.push_tile(win, directions.DOWN)
  } else {
    if (mixed) {
      win.move_to_monitor(target)
    }
    win.move_frame(true, area.x + x, area.y + y)
  }
}

const checkPlacement = (
  win: Window,
  { backend, target, tiled, mixed }: Placement
): void => {
  const area = win.get_work_area_for_monitor(target)
  const [x, y] = coordinates(mixed)
  const mode = backend === "wayland" ? 4 : 6
  expect(win.get_monitor()).toBe(target)
  if (tiled) {
    expect(win.tile_mode).toBe(mode)
  } else {
    expect(win.get_frame_rect().x - area.x).toBe(x)
    expect(win.get_frame_rect().y - area.y).toBe(y)
  }
}

interface SavedWindow {
  readonly backend: Backend
  readonly before: string
}

export const remember = async (
  backend: Backend,
  target: number,
  tiled: boolean,
  mixed: boolean
): Promise<SavedWindow> => {
  let before = ""
  const placement = { backend, target, tiled, mixed }
  await sample(backend, async (win) => {
    await pause(850)
    place(win, placement)
    await pause(500)
    checkPlacement(win, placement)
    before = frame(win)
  })
  return { backend, before }
}

const restore = async ({ backend, before }: SavedWindow): Promise<void> => {
  await sample(backend, async (win) => {
    await until(
      () => frame(win) === before,
      `Failed ${backend} restoration of ${before}, initial frame ${frame(win)}`
    )
    expect(frame(win)).toBe(before)
  })
}

export const verifyReload = async (
  ...windows: readonly SavedWindow[]
): Promise<void> => {
  const { GLib } = imports.gi
  const state = GLib.get_user_state_dir()
  expect(state).toBe("/tmp/session/home/.local/state")
  expect(
    GLib.file_test(`${state}/${uuid}/positions.json`, GLib.FileTest.IS_REGULAR)
  ).toBe(true)
  await enable(false)
  await enable(true)
  for (const saved of windows) {
    // oxlint-disable-next-line no-await-in-loop -- Keep each GTK probe alone on the desktop.
    await restore(saved)
  }
}
