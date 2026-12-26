import { test } from "vite-plus/test"
import { enable, remember, verifyReload } from "./probe.js"

test("restores free and tiled GTK windows across reloads", async () => {
  await enable(true)
  const wayland = await remember("wayland", 0, false, false)
  const x11 = await remember("x11", 0, false, false)
  await verifyReload(wayland, x11)
  await verifyReload(await remember("wayland", 0, true, false))
  await verifyReload(await remember("x11", 0, true, false))
  await enable(false)
})
