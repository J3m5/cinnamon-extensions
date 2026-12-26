import { describe, expect, test } from "vite-plus/test"
import { runCinnamon } from "../../../vendor/vitest-cinnamon/session.js"

describe("Cinnamon Wayland", () => {
  test("loads the release and requests non-interactive suspension only while allowed", async () => {
    const result = await runCinnamon(
      "nested/locked.py",
      "locked-power-suspend@local.zip"
    )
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
