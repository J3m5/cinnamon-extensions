import { canSuspend, powerKey, remainingKeys } from "./core/power.js"
import type { Platform } from "./types/cinnamon.js"

export const start = (platform: Platform): (() => void) => {
  const { manager, shield, name, shutdownName, flags, modes } = platform
  let active = false
  let last = Number.NEGATIVE_INFINITY
  const press = (): void => {
    if (!active) {
      return
    }
    const now = platform.now()
    const context = {
      locked: shield.locked,
      shortcuts: shield.allowKeyboardShortcuts,
      lockMode: platform.inLockMode(),
      action: platform.action(),
    }
    if (canSuspend(context, now - last)) {
      last = now
      platform.suspend()
    }
  }
  const reset = (): void => {
    if (active) {
      active = false
      manager.removeHotKey(name)
      manager.setup_media_keys()
    }
  }
  const sync = (): void => {
    reset()
    if (!shield.locked || platform.action() !== "suspend") {
      return
    }
    // oxlint-disable-next-line eslint/no-underscore-dangle -- Cinnamon 6.8 binding API.
    const [, original] = manager._lookupEntry(shutdownName)
    if (original === undefined) {
      return
    }
    const rest = remainingKeys(original.bindings)
    if (rest === undefined) {
      return
    }
    active = true
    try {
      if (
        !manager.addHotKeyArray(
          shutdownName,
          rest,
          original.callback,
          flags,
          original.allowedModes
        ) ||
        !manager.addHotKeyArray(name, [powerKey], press, flags, modes)
      ) {
        reset()
      }
    } catch (error) {
      reset()
      platform.report(error)
    }
  }
  const signal = shield.connect("locked-changed", sync)
  sync()
  return () => {
    shield.disconnect(signal)
    reset()
  }
}
