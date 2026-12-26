import { test } from "vite-plus/test"
import { verifyInstaller } from "../../../packages/cinnamon-tooling/nested/installer.js"
import { archive } from "./fixture.js"

test("installs, reloads and removes the managed ZIP", async () => {
  await verifyInstaller(archive)
})
