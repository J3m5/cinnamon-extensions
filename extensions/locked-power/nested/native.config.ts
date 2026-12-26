import { cinnamon } from "vitest-cinnamon/config"
import { archive } from "./fixture.js"

const config: ReturnType<typeof cinnamon> = cinnamon({
  include: ["nested/*.cinnamon.ts"],
  desktop: { archive },
})
export default config
