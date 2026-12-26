export const fallback = (name: string): string => name ?? "missing"
export const cast = (value: number): number => value as number
export const count = (value: number): string => (value ? "yes" : "no")
export const text = (value: string): number => (value ? 1 : 0)
export const mismatch = (): number => "bad"
export const unsafe = (raw: any): string => raw.name
export const unhandled = (): void => {
  Promise.resolve(1)
}
export const describeState = (state: "a" | "b"): number => {
  switch (state) {
    case "a":
      return 1
  }
  return 0
}
export const redundant = (value: string): string => String(value)
export const ternary = (ok: boolean): boolean => (ok ? true : false)
export const misplaced = (promise: Promise<boolean>): boolean =>
  promise ? true : false
