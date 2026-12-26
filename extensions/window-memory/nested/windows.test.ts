import { expect, test } from "vite-plus/test"
import { runCinnamon } from "../../../vendor/vitest-cinnamon/session.js"

test("restores free and tiled GTK windows after reloading the ZIP in Cinnamon", async () => {
  const result = await runCinnamon(
    "nested/windows.py",
    "window-memory@j3m5.zip",
    "settings-schema.json"
  )
  expect(result).toEqual({
    restored: { wayland: [128, 112], x11: [128, 112] },
    tiles: { wayland: 4, x11: 6 },
    removed: true,
  })
})

test("distinguishes equally named outputs at 125% and 100% after reload", async () => {
  const result = await runCinnamon(
    "nested/mixed.py",
    "window-memory@j3m5.zip",
    "settings-schema.json"
  )
  expect(result).toEqual({
    sameName: true,
    scales: [1.25, 1],
    widths: [2048, 3840],
    wayland: [
      [1, 192, 160],
      [0, 192, 160],
    ],
    x11: [
      [1, 192, 160],
      [0, 192, 160],
    ],
  })
})
