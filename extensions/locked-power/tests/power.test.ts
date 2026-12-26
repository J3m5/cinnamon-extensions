import { describe, expect, test } from "vite-plus/test"
import { canSuspend, remainingKeys } from "../src/core/power.js"

const context = {
  locked: true,
  shortcuts: true,
  lockMode: true,
  action: "suspend",
}
describe("Locked power key", () => {
  test("requires all three guards and a suspend action", () => {
    for (const change of [
      { locked: false },
      { shortcuts: false },
      { lockMode: false },
      { action: "shutdown" },
      { action: "" },
    ]) {
      expect(canSuspend({ ...context, ...change }, Infinity)).toBe(false)
    }
  })
  test("debounces duplicate events in monotonic microseconds", () => {
    expect(canSuspend(context, 1_499_999)).toBe(false)
    expect(canSuspend(context, 1_500_000)).toBe(true)
    expect(canSuspend(context, Infinity)).toBe(true)
  })
  test("preserves other accelerators and respects a disabled binding", () => {
    expect(remainingKeys(["<Control><Alt>End", "XF86PowerOff"])).toEqual([
      "<Control><Alt>End",
    ])
    expect(remainingKeys(["XF86PowerOff"])).toEqual([])
    expect(remainingKeys(["F1"])).toBeUndefined()
    expect(remainingKeys([])).toBeUndefined()
  })
})
