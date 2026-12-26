export interface Saved {
  readonly key: string
  readonly slot?: number
  readonly tile?: number
  readonly width?: number
  readonly height?: number
  readonly monitor: string
  readonly x: number
  readonly y: number
}

export const identity = (
  app: string,
  instance: string,
  excluded: string
): string => {
  const name = app.trim().toLowerCase()
  // Some XWayland clients append the absolute profile path to the instance.
  const id = instance.includes("/") ? name : instance.trim().toLowerCase()
  const blocked = new Set(
    excluded
      .toLowerCase()
      .split(",")
      .map((value) => value.trim())
  )
  if (name === "" || blocked.has(name) || (id !== "" && blocked.has(id))) {
    return ""
  }
  return JSON.stringify([name, id])
}

// Meta.TileMode to Meta.MotionDirection, validated against the installed typelib.
const pushes: readonly (readonly number[])[] = [
  [],
  [-3],
  [-4],
  [-3, -1],
  [-3, -2],
  [-4, -1],
  [-4, -2],
  [-1],
  [-2],
]
export const directions = (tile: number): readonly number[] =>
  pushes[tile] ?? []

export const overlaps = (a: number, b: number): boolean => {
  const x = directions(a)
  const y = directions(b)
  return (
    x.length > 0 &&
    y.length > 0 &&
    !x.some((dir) => y.includes(dir % 2 === 0 ? dir + 1 : dir - 1))
  )
}

export const select = (
  options: readonly Saved[],
  recent: readonly Saved[],
  duplicate: boolean,
  resume: boolean
): Saved | undefined => {
  if (duplicate && !resume) {
    return undefined
  }
  if (resume && (duplicate || options.length > 1)) {
    return recent.length === 1 ? recent[0] : undefined
  }
  return options.at(-1)
}

const positive = (n: unknown): boolean =>
  typeof n === "number" && Number.isSafeInteger(n) && n > 0
const slotNumber = (v: unknown): boolean => v === 0 || positive(v)
const valid = (row: unknown): row is Saved =>
  typeof row === "object" &&
  row !== null &&
  "key" in row &&
  typeof row.key === "string" &&
  "monitor" in row &&
  typeof row.monitor === "string" &&
  "x" in row &&
  Number.isSafeInteger(row.x) &&
  "y" in row &&
  Number.isSafeInteger(row.y) &&
  (!("slot" in row) || slotNumber(row.slot)) &&
  (!("tile" in row) ||
    (typeof row.tile === "number" && directions(row.tile).length > 0)) &&
  (!("width" in row) || positive(row.width)) &&
  (!("height" in row) || positive(row.height))

export const decode = (raw: string): Saved[] => {
  const data: unknown = JSON.parse(raw)
  const rows: unknown =
    typeof data === "object" &&
    data !== null &&
    "version" in data &&
    data.version === 2 &&
    "rows" in data
      ? data.rows
      : data
  if (!Array.isArray(rows) || !rows.every((row: unknown) => valid(row))) {
    throw new Error("Invalid Window Memory data")
  }
  return rows.slice(-256)
}

export const update = (rows: readonly Saved[], next: Saved): Saved[] => [
  ...rows
    .filter(
      (row) => row.key !== next.key || (row.slot ?? 0) !== (next.slot ?? 0)
    )
    .slice(-255),
  next,
]

export const findMonitor = (
  names: readonly string[],
  target: string,
  fallback: number
): number => {
  const index = names.indexOf(target)
  return index === -1 || target === "" || index !== names.lastIndexOf(target)
    ? fallback
    : index
}
