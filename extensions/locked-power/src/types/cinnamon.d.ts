interface Entry {
  readonly bindings: readonly string[]
  readonly callback: (...args: readonly never[]) => void
  readonly allowedModes: number
}
interface Manager {
  readonly _lookupEntry: (name: string) => readonly [number, Entry | undefined]
  readonly addHotKeyArray: (
    name: string,
    keys: readonly string[],
    callback: Entry["callback"],
    flags: number,
    modes: number
  ) => boolean
  readonly removeHotKey: (name: string) => void
  readonly setup_media_keys: () => void
}
export interface Platform {
  readonly manager: Manager
  readonly shield: {
    readonly locked: boolean
    readonly allowKeyboardShortcuts: boolean
    readonly connect: (signal: "locked-changed", fn: () => void) => number
    readonly disconnect: (id: number) => void
  }
  readonly name: string
  readonly shutdownName: string
  readonly flags: number
  readonly modes: number
  readonly inLockMode: () => boolean
  readonly action: () => string
  readonly now: () => number
  readonly suspend: () => void
  readonly report: (error: unknown) => void
}
