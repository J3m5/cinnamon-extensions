// The optional GIR check substitutes the generated namespaces for these types.
export type Native<Local> = Local & {
  readonly GLib: { readonly get_monotonic_time: () => number }
  readonly Gio: { readonly DBusCallFlags: { readonly NONE: number } }
}
