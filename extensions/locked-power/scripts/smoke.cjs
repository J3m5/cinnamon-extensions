const { GLib } = imports.gi
const path = "dist/locked-power-suspend@local/"
function read(name) {
  return new TextDecoder().decode(GLib.file_get_contents(path + name)[1])
}
const metadata = JSON.parse(read("metadata.json"))
if (
  metadata.uuid !== "locked-power-suspend@local" ||
  !metadata["cinnamon-version"].includes("6.8")
)
  throw Error("metadata")
const api = new Function(
  "imports",
  read("extension.js") + "\nreturn {init,enable,disable}"
)({
  gi: {
    Cinnamon: { ActionMode: { LOCK_SCREEN: 8, UNLOCK_SCREEN: 16 } },
    Meta: { is_wayland_compositor: () => false },
  },
  ui: { main: {} },
})
api.init(metadata)
api.enable()
api.disable()
print("CJS metadata, entry points and X11 fallback OK")
