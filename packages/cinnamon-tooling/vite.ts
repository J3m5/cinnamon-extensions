import { defineConfig } from "vite-plus"

export const extensionConfig = (
  globalName: string
): ReturnType<typeof defineConfig> =>
  defineConfig({
    test: {
      include: ["tests/**/*.test.ts"],
      environment: "node",
      coverage: {
        provider: "v8",
        include: ["src/core/**/*.ts"],
        reporter: ["text", "html", "lcov", "json-summary"],
        thresholds: { lines: 90, functions: 90, statements: 90, branches: 80 },
      },
    },
    pack: {
      entry: ["src/extension.ts"],
      platform: "neutral",
      format: ["iife"],
      globalName,
      target: "es2022",
      dts: false,
      outDir: "dist/bundle",
      tsconfig: "src/tsconfig.json",
    },
  })
