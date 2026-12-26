import { expect } from "vite-plus/test"
import { runCinnamon } from "vitest-cinnamon"
import type { CinnamonOptions } from "vitest-cinnamon"

export const verifyInstaller = async (
  archive: NonNullable<CinnamonOptions["archive"]>
): Promise<void> => {
  const result = await runCinnamon(
    "../../packages/cinnamon-tooling/nested/installer.py",
    {
      files: {
        "extension.py": "../../packages/cinnamon-tooling/extension.py",
        "package.json": "package.json",
      },
      archive,
    }
  )
  expect(result).toEqual({
    uuid: archive.uuid,
    activeAfterReload: true,
    removed: true,
    restored: true,
  })
}
