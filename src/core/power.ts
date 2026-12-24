export const powerKey = "XF86PowerOff"

export interface Context {
  readonly locked: boolean
  readonly shortcuts: boolean
  readonly lockMode: boolean
  readonly action: string
}

export const canSuspend = (context: Context, elapsedUs: number): boolean =>
  context.locked &&
  context.shortcuts &&
  context.lockMode &&
  context.action === "suspend" &&
  elapsedUs >= 1_500_000

export const remainingKeys = (keys: readonly string[]): string[] | undefined =>
  keys.includes(powerKey) ? keys.filter((key) => key !== powerKey) : undefined
