import { expect, test } from "vite-plus/test"
import { runCinnamon } from "vitest-cinnamon"

const fixture = {
  files: {
    "extension.py": "../../packages/cinnamon-tooling/extension.py",
    "package.json": "package.json",
    "live.py": "scripts/live.py",
  },
  archive: {
    path: "dist/window-memory@j3m5.zip",
    uuid: "window-memory@j3m5",
    assets: [
      "settings-schema.json",
      "locale/fr/LC_MESSAGES/window-memory@j3m5.mo",
    ],
  },
} as const

test("restores free and tiled GTK windows after reloading the ZIP in Cinnamon", async () => {
  const result = await runCinnamon("nested/windows.py", fixture)
  expect(result).toEqual({
    restored: { wayland: [128, 112], x11: [128, 112] },
    tiles: { wayland: 4, x11: 6 },
    removed: true,
  })
})

test("distinguishes equally named outputs at 125% and 100% after reload", async () => {
  const result = await runCinnamon("nested/mixed.py", {
    ...fixture,
    monitors: [
      { width: 2560, height: 1600, scale: 1.25 },
      { width: 3840, height: 2160, scale: 1 },
    ],
  })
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
