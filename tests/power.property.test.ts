import {
  array,
  assert as checkProperty,
  constantFrom,
  property,
} from "fast-check"
import { describe, expect, test } from "vite-plus/test"
import { remainingKeys } from "../src/core/power.js"

const accelerators = array(
  constantFrom("XF86PowerOff", "<Control><Alt>End", "F1", "XF86Sleep")
)
describe("Accelerator partition", () => {
  test("removes only the power key without reordering or mutating", () =>
    checkProperty(
      property(accelerators, (keys: readonly string[]) => {
        const original = [...keys]
        const rest = remainingKeys(keys)
        expect(keys).toEqual(original)
        expect(rest ?? keys).toEqual(
          original.filter((key) => key !== "XF86PowerOff")
        )
      }),
      { numRuns: 1000, seed: 42 }
    ))
})
