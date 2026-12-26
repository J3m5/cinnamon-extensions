import type { CinnamonOptions } from "vitest-cinnamon"

export const uuid = "locked-power-suspend@local"
export const archive: NonNullable<CinnamonOptions["archive"]> = {
  path: `dist/${uuid}.zip`,
  uuid,
  assets: [`locale/fr/LC_MESSAGES/${uuid}.mo`],
} as const
