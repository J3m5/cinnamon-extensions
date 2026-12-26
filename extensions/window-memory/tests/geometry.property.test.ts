import {
  assert as checkProperty,
  constantFrom,
  integer,
  nat,
  property,
  record,
} from "fast-check"
import { describe, expect, test } from "vite-plus/test"
import { rememberPosition, restorePosition } from "../src/core/geometry.js"

const origin = integer({ min: -32_768, max: 32_768 })
const position = record({ x: origin, y: origin })
const dimension = integer({ min: 1, max: 16_384 })
const size = record({ width: dimension, height: dimension })
const area = record({
  start: position,
  physical: size,
  scale: constantFrom(1, 1.25, 1.5, 1.6, 2, 2.5),
}).map(
  ({ start, physical, scale }) =>
    ({
      x: start.x,
      y: start.y,
      width: Math.max(1, Math.floor(physical.width / scale)),
      height: Math.max(1, Math.floor(physical.height / scale)),
    }) as const
)
const options = { numRuns: 2000, seed: 8_268_125 }

describe("Restoration properties", () => {
  test("keeps the top left accessible and fits each dimension independently", () =>
    checkProperty(
      property(position, size, area, (offset, frame, display) => {
        const original = { ...frame }
        const result = restorePosition(offset, frame, display)
        expect(frame).toEqual(original)
        expect(result.x).toBeGreaterThanOrEqual(display.x)
        expect(result.y).toBeGreaterThanOrEqual(display.y)
        expect(
          result.x + Math.min(frame.width, display.width)
        ).toBeLessThanOrEqual(display.x + display.width)
        expect(
          result.y + Math.min(frame.height, display.height)
        ).toBeLessThanOrEqual(display.y + display.height)
        const saved = rememberPosition({ ...result, ...frame }, display)
        expect(restorePosition(saved, frame, display)).toEqual(result)
      }),
      options
    ))
  test("moves valid offsets across displays without drifting", () =>
    checkProperty(
      property(area, position, nat(8192), nat(8192), (from, to, x, y) => {
        const dx = x % from.width
        const dy = y % from.height
        const frame = {
          x: from.x + dx,
          y: from.y + dy,
          width: from.width - dx,
          height: from.height - dy,
        }
        const saved = rememberPosition(frame, from)
        expect(saved).toEqual({ x: dx, y: dy })
        expect(restorePosition(saved, frame, { ...from, ...to })).toEqual({
          x: to.x + dx,
          y: to.y + dy,
        })
      }),
      options
    ))
})
