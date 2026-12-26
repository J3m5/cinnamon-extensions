import { expect, test } from "vite-plus/test"
import { connectors } from "../src/core/display.js"

const panel = ["eDP-1", "Lenovo", "Panel", "1"]
const external = ["HDMI-1", "External", "Panel", "2"]
const logical = (outputs: unknown): readonly unknown[] => [
  0,
  0,
  1.25,
  0,
  true,
  outputs,
  {},
]
const state = (monitors: unknown): readonly unknown[] => [1, [], monitors, {}]

test("resolves only the logical monitors with one connector", () => {
  const extended = state([logical([panel]), logical([external])])
  const mirrored = state([logical([panel, external])])
  expect(connectors(extended)).toEqual(["eDP-1", "HDMI-1"])
  expect(connectors(mirrored)).toEqual([])
  expect(connectors(state([]))).toEqual([])
})

test("rejects malformed or incomplete display state before resolving labels", () => {
  for (const invalid of [
    undefined,
    [],
    [1, [], []],
    ["1", [], [], {}],
    [1, {}, [], {}],
    state("invalid"),
    state([{}]),
    state([[0, 0, 1, 0, true, [panel]]]),
    state([logical("invalid")]),
    state([logical([])]),
    state([logical([{}])]),
    state([logical([["eDP-1"]])]),
    state([logical([[" ", "", "", ""]])]),
    state([logical([panel]), logical([[42, "", "", ""]])]),
    state([logical([panel, ["HDMI-1", "", "", 2]])]),
  ]) {
    expect(() => connectors(invalid)).toThrow(/DisplayConfig|GetCurrentState/u)
  }
})
