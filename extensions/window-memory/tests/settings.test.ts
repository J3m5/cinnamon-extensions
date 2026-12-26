import { expect, expectTypeOf, test } from "vite-plus/test"
import schema from "../resources/settings-schema.json" with { type: "json" }
import type { Platform } from "../src/types/cinnamon.js"

test("the placement settings preserve each Cinnamon default type", () => {
  type Get = Platform["settings"]["getValue"]
  expectTypeOf<Get>().parameter(0).toEqualTypeOf<keyof typeof schema>()
  const read = (get: Get): readonly [boolean, string] => [
    get("monitor"),
    get("resume-apps"),
  ]
  expect(read((key) => schema[key].default)).toEqual([true, ""])
})
