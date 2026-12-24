const { GLib } = imports.gi
const code = new TextDecoder().decode(
  GLib.file_get_contents("dist/bundle/extension.iife.js")[1]
)
const engine = new Function(code + "\nreturn LockedPower")()
function verify(value) {
  if (!value) throw Error("Unexpected binding lifecycle")
}
for (const failure of ["none", "first", "second", "throw", "absent"]) {
  let sync,
    press,
    suspended = 0,
    restored = 0,
    disconnected = false,
    reported = 0
  const shield = {
    locked: false,
    allowKeyboardShortcuts: true,
    connect(name, fn) {
      sync = fn
      return 5
    },
    disconnect(id) {
      disconnected = id === 5
    },
  }
  const manager = {
    _lookupEntry: () => [
      9,
      failure === "absent"
        ? undefined
        : { bindings: ["Ctrl", "XF86PowerOff"], allowedModes: 1 },
    ],
    addHotKeyArray(name, keys, fn, flags, modes) {
      if (name === "original") {
        verify(keys.join() === "Ctrl" && modes === 1)
        return failure !== "first"
      }
      if (failure === "throw") throw Error("registration")
      press = fn
      return failure !== "second"
    },
    removeHotKey(name) {
      verify(name === "test")
    },
    setup_media_keys() {
      restored++
    },
  }
  const stop = engine.start({
    name: "test",
    shutdownName: "original",
    flags: 16,
    modes: 24,
    manager,
    shield,
    action: () => "suspend",
    inLockMode: () => true,
    now: () => 1,
    suspend: () => suspended++,
    report: () => reported++,
  })
  shield.locked = true
  sync()
  if (failure === "none") {
    press()
    press()
    verify(suspended === 1)
  }
  shield.locked = false
  sync()
  if (press) press()
  stop()
  verify(
    suspended === (failure === "none" ? 1 : 0) &&
      restored === (failure === "absent" ? 0 : 1) &&
      disconnected &&
      reported === (failure === "throw" ? 1 : 0)
  )
}
print("CJS activation, duplicate events, unlock and rollback OK")
