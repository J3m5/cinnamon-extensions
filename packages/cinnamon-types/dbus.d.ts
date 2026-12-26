// Gio.AsyncReadyCallback can supply a null source object.
interface Variant {
  readonly deepUnpack: () => unknown
  readonly get_type_string: () => string
}

export interface Bus<Method extends "Suspend" | "GetCurrentState"> {
  readonly call: (
    service: string,
    path: string,
    iface: string,
    method: Method,
    parameters: Method extends "Suspend" ? object : null,
    replyType: null,
    flags: number,
    timeout: number,
    cancellable: object | null,
    callback: (bus: Bus<Method> | null, result: unknown) => void
  ) => void
  readonly call_finish: (result: unknown) => Variant
}
