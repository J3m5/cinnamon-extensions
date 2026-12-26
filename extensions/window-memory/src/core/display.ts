// Muffin GetCurrentState returns (serial, physical, logical, properties).
// Validate the full list before using any connector to rename a display.
const list = (value: unknown): value is readonly unknown[] =>
  Array.isArray(value)

const outputName = (spec: unknown): string => {
  if (!list(spec) || spec.length !== 4) {
    throw new Error("Invalid DisplayConfig output")
  }
  const [name, ...description] = spec
  if (
    typeof name !== "string" ||
    name.trim() === "" ||
    !description.every((field) => typeof field === "string")
  ) {
    throw new Error("Invalid DisplayConfig connector")
  }
  return name
}

export const connectors = (state: unknown): string[] => {
  if (
    !list(state) ||
    state.length !== 4 ||
    !Number.isSafeInteger(state[0]) ||
    !list(state[1]) ||
    !list(state[2])
  ) {
    throw new Error("Invalid GetCurrentState reply")
  }
  const { 2: logical } = state
  return logical.flatMap((monitor: unknown) => {
    if (!list(monitor) || monitor.length !== 7 || !list(monitor[5])) {
      throw new Error("Invalid DisplayConfig logical monitor")
    }
    const { 5: outputs } = monitor
    if (outputs.length === 0) {
      throw new Error("Missing DisplayConfig output")
    }
    const names = outputs.map((spec) => outputName(spec))
    // A mirrored group has no unique connector for this logical monitor.
    return names.length === 1 ? names : []
  })
}
