import { describe, expect, test } from "vite-plus/test"

import { rememberPosition, restorePosition } from "../src/core/geometry.js"

const laptop = { x: 0, y: 0, width: 2048, height: 1280 }
const external = { x: 2048, y: 0, width: 3840, height: 2160 }
const size = { width: 800, height: 600 }

describe("Window Memory", () => {
  test("round trips on the external display next to the 125% laptop", () => {
    const frame = { ...size, x: 2300, y: 80 }
    const offset = rememberPosition(frame, external)
    expect(offset).toEqual({ x: 252, y: 80 })
    expect(restorePosition(offset, size, external)).toEqual({ x: 2300, y: 80 })
  })

  test("follows a relocated display and leaves space for its panel", () => {
    const area = { ...external, x: -3840, y: 40, height: 2120 }
    expect(restorePosition({ x: 252, y: 80 }, size, area)).toEqual({
      x: -3588,
      y: 120,
    })
  })

  test("keeps a window visible when falling back to the laptop", () => {
    expect(restorePosition({ x: 2900, y: 1400 }, size, laptop)).toEqual({
      x: 1248,
      y: 680,
    })
  })

  test("keeps the top left accessible for oversized windows", () => {
    expect(restorePosition({ x: -30, y: 12 }, external, laptop)).toEqual({
      x: 0,
      y: 0,
    })
  })
})
