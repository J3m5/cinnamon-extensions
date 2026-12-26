import { expect, test } from "vite-plus/test"
import { enable, remember, verifyReload } from "./probe.js"

declare const global: {
  display: {
    get_monitor_name: (n: number) => string
    get_monitor_geometry: (n: number) => { width: number; height: number }
  }
}
const checkLayout = (): void => {
  const { display } = global
  expect(display.get_monitor_name(0)).toBe(display.get_monitor_name(1))
  expect(display.get_monitor_geometry(0).width).toBe(2048)
  expect(display.get_monitor_geometry(0).height).toBe(1280)
  expect(display.get_monitor_geometry(1).width).toBe(3840)
  expect(display.get_monitor_geometry(1).height).toBe(2160)
}

test("restores both outputs at 125% and 100% in Muffin", async () => {
  checkLayout()
  await enable(true)
  await verifyReload(await remember("wayland", 1, false, true))
  await verifyReload(await remember("wayland", 0, false, true))
  await verifyReload(await remember("x11", 1, false, true))
  await verifyReload(await remember("x11", 0, false, true))
  await enable(false)
})
