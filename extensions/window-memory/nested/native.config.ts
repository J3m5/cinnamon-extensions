import { cinnamon } from "vitest-cinnamon/config"
import { archive, monitors } from "./fixture.js"

const config: ReturnType<typeof cinnamon> = cinnamon({
  include: ["nested/*.cinnamon.ts"],
  desktop: (file) =>
    file.endsWith("/mixed.cinnamon.ts") ? { archive, monitors } : { archive },
})
export default config
