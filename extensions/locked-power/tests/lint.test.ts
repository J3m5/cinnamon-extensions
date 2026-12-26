import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

import { describe, expect, test } from "vite-plus/test"

describe("Vite+ lint contract", () => {
  test("reports compiler and typed lint errors", () => {
    const cli = fileURLToPath(
      new URL("bin/vp", import.meta.resolve("vite-plus/package.json"))
    )
    // oxlint-disable-next-line node/no-sync -- Isolated CLI process for this test only.
    const result = spawnSync(
      process.execPath,
      [
        cli,
        "lint",
        "--no-ignore=config",
        "--format=json",
        "tests/fixtures/lint/invalid.ts",
      ],
      { encoding: "utf8" }
    )
    expect(result.status, result.stderr).toBe(1)
    expect(JSON.parse(result.stdout)).toHaveProperty(
      "diagnostics",
      expect.arrayContaining(
        [
          "eslint(no-unneeded-ternary)",
          "typescript(TS2322)",
          "typescript(no-misused-promises)",
          "typescript(no-unnecessary-type-conversion)",
          "typescript(no-explicit-any)",
          "typescript(no-floating-promises)",
          "typescript(no-unnecessary-condition)",
          "typescript(no-unnecessary-type-assertion)",
          "typescript(no-unsafe-member-access)",
          "typescript(no-unsafe-return)",
          "typescript(strict-boolean-expressions)",
          "typescript(switch-exhaustiveness-check)",
        ].map((rule): unknown =>
          expect.objectContaining({
            code: rule,
            severity: "error",
          })
        )
      )
    )
  })
})
