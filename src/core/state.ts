export interface Saved {
  readonly key: string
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
  const id = instance.trim().toLowerCase()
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
  Number.isSafeInteger(row.y)

export const decode = (raw: string): Saved[] => {
  const rows: unknown = JSON.parse(raw)
  if (!Array.isArray(rows) || !rows.every((row: unknown) => valid(row))) {
    throw new Error("Invalid Window Memory data")
  }
  return rows.slice(-256)
}

export const update = (rows: readonly Saved[], next: Saved): Saved[] => [
  ...rows.filter((row) => row.key !== next.key).slice(-255),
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
