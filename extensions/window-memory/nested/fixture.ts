import type { CinnamonOptions } from "vitest-cinnamon"

export const uuid = "window-memory@j3m5"
export const archive: NonNullable<CinnamonOptions["archive"]> = {
  path: `dist/${uuid}.zip`,
  uuid,
  assets: ["settings-schema.json", `locale/fr/LC_MESSAGES/${uuid}.mo`],
} as const
export const monitors = [
  { width: 2560, height: 1600, scale: 1.25 },
  { width: 3840, height: 2160, scale: 1 },
] as const
