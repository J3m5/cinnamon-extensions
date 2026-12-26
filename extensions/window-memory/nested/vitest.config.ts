import { defineConfig } from "vite-plus"

const config: ReturnType<typeof defineConfig> = defineConfig({
  test: { include: ["nested/*.test.ts"], testTimeout: 65_000 },
})
export default config
