const { GLib } = imports.gi
const path = "dist/window-memory@j3m5/"
function read(name) {
  return new TextDecoder().decode(GLib.file_get_contents(path + name)[1])
}
const metadata = JSON.parse(read("metadata.json"))
const schema = JSON.parse(read("settings-schema.json"))
if (
  metadata.uuid !== "window-memory@j3m5" ||
  !metadata["cinnamon-version"].includes("6.8") ||
  !schema.monitor.default ||
  !schema["skip-duplicates"].default ||
  schema.exclude.default !== ""
) {
  throw new Error("Invalid extension metadata or defaults")
}
const api = new Function(
  "imports",
  `${read("extension.js")}\nreturn {init, enable, disable};`
)({
  gi: { GLib, Gio: imports.gi.Gio, Meta: {} },
  ui: { settings: {} },
})
api.init(metadata)
if (typeof api.enable !== "function") {
  throw new Error("No enable function")
}
api.disable()
print("CJS entry points and metadata OK")
