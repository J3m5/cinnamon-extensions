import { describe, expect, test } from "vite-plus/test"
import { runCinnamon } from "vitest-cinnamon"

describe("Cinnamon Wayland", () => {
  test("loads the release and requests non-interactive suspension only while allowed", async () => {
    const result = await runCinnamon("nested/locked.py", {
      files: {
        "extension.py": "../../packages/cinnamon-tooling/extension.py",
        "package.json": "package.json",
      },
      archive: {
        path: "dist/locked-power-suspend@local.zip",
        uuid: "locked-power-suspend@local",
        assets: ["locale/fr/LC_MESSAGES/locked-power-suspend@local.mo"],
      },
    })
    const call = ["Suspend", false]
    expect(result).toEqual({
      normal: true,
      restoredWhileLocked: true,
      locked: [call],
      disabled: [call],
      prompt: [call, call],
      afterChange: [call, call],
      stillLocked: true,
      restored: true,
    })
  })
})
