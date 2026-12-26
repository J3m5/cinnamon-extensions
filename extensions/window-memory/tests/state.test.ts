import { describe, expect, test } from "vite-plus/test"
import {
  decode,
  directions,
  findMonitor,
  identity,
  overlaps,
  select,
  update,
} from "../src/core/state.js"

const first = { key: "app", monitor: "HDMI", x: 50, y: 80 }
describe("Position history", () => {
  test("uses the application and instance but no window title", () => {
    expect(identity(" Zen ", "Browser", "")).toBe('["zen","browser"]')
    expect(identity("Zen", "Work", "")).not.toBe(identity("Zen", "Home", ""))
    expect(identity("", "Home", "")).toBe("")
    expect(identity("Zen", "Home", "chat, ZEN")).toBe("")
    expect(identity("Zen", "Home", "HOME")).toBe("")
  })
  test("updates one position per identity and bounds history", () => {
    const newer = { ...first, x: 10 }
    expect(update([first], newer)).toEqual([newer])
    const full = Array.from({ length: 256 }, (_, i) => ({
      ...first,
      key: String(i),
    }))
    expect(update(full, first)).toEqual([...full.slice(1), first])
  })
  test("round trips valid JSON and rejects corrupt data", () => {
    expect(decode(JSON.stringify([first]))).toEqual([first])
    for (const raw of [
      "{",
      "{}",
      "[null]",
      "[3]",
      '[{"key":"a"}]',
      JSON.stringify([{ ...first, x: 0.5 }]),
    ]) {
      expect(() => decode(raw)).toThrow()
    }
  })
  test("uses only unambiguous monitor names", () => {
    expect(findMonitor(["HDMI", "eDP"], "HDMI", 1)).toBe(0)
    expect(findMonitor(["eDP"], "HDMI", 0)).toBe(0)
    expect(findMonitor(["HDMI", "HDMI"], "HDMI", 1)).toBe(1)
    expect(findMonitor(["", "eDP"], "", 1)).toBe(1)
  })
})

describe("Saved data boundaries", () => {
  test("normalizes whitespace and ignores empty exclusions", () => {
    expect(identity("Editor", " Work ", "other")).toBe('["editor","work"]')
    expect(identity("   ", "Work", "other")).toBe("")
    expect(identity("Editor", "", "  , ")).toBe('["editor",""]')
    expect(identity("Editor", " Work ", "work,other")).toBe("")
  })
  test("keeps the most recent 256 entries when loading oversized history", () => {
    const rows = Array.from({ length: 260 }, (_, index) => ({
      ...first,
      x: index,
      key: String(index),
    }))
    expect(decode(JSON.stringify(rows))).toEqual(rows.slice(4))
    expect(decode("[]")).toEqual([])
  })
  test("rejects a corrupt record even beside a valid one", () => {
    for (const invalid of [
      undefined,
      1,
      false,
      "text",
      {},
      { ...first, key: 42 },
      { ...first, monitor: 9 },
      { ...first, x: "10" },
      { ...first, y: false },
      { ...first, y: 0.1 },
      { ...first, x: Number.MAX_SAFE_INTEGER + 1 },
    ]) {
      expect(() => decode(JSON.stringify([first, invalid]))).toThrow(
        "Invalid Window Memory data"
      )
    }
  })
})

describe("Native tile history", () => {
  test("stores independent slots, migrates free windows and omits paths", () => {
    const tile = { ...first, tile: 4, width: 1920, height: 1056, slot: 1 }
    const rows = update([first], tile)
    expect(decode(JSON.stringify({ version: 2, rows }))).toEqual([first, tile])
    expect(update(rows, { ...tile, tile: 6 })).toEqual([
      first,
      { ...tile, tile: 6 },
    ])
    expect(identity("notes-work", "notes (/tmp/fixture)", "")).toBe(
      '["notes-work","notes-work"]'
    )
    expect(() => decode('{"version":3,"rows":[]}')).toThrow()
    for (const patch of [
      { tile: 0 },
      { tile: 9 },
      { slot: -1 },
      { width: 0 },
      { height: -1 },
      { height: 1.2 },
      { width: "bad" },
    ]) {
      expect(() => decode(JSON.stringify([{ ...tile, ...patch }]))).toThrow()
    }
  })
  test("only reuses a single recent vacancy for opted-in duplicates", () => {
    const second = { ...first, slot: 1 }
    const both = [first, second]
    expect(select(both, [first], true, false)).toBeUndefined()
    expect(select(both, [first], true, true)).toBe(first)
    expect(select(both, both, false, true)).toBeUndefined()
    expect(select(both, [], true, true)).toBeUndefined()
    expect(select([first], [], false, true)).toBe(first)
    expect(select(both, [], false, false)).toBe(second)
    expect(select([], [], false, false)).toBeUndefined()
  })
  test("pushes each side before its corner and checks actual overlap", () => {
    expect(Array.from({ length: 10 }, (_, i) => directions(i))).toEqual([
      [],
      [-3],
      [-4],
      [-3, -1],
      [-3, -2],
      [-4, -1],
      [-4, -2],
      [-1],
      [-2],
      [],
    ])
    const occupied = ["", "ac", "bd", "a", "c", "b", "d", "ab", "cd", ""]
    for (const [a, mask] of occupied.entries()) {
      for (const [b, other] of occupied.entries()) {
        expect(overlaps(a, b)).toBe(
          ["a", "b", "c", "d"].some(
            (c) => mask.includes(c) && other.includes(c)
          )
        )
      }
    }
  })
})
