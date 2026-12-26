# Cinnamon Extensions

Two independently versioned extensions for Cinnamon 6.8 on Linux Mint.
[Documentation française](README.fr.md) · [GPL-3.0-or-later](LICENSE)

| Extension | What it does | Cinnamon UUID |
| --- | --- | --- |
| [Window Memory](extensions/window-memory/) | Restores window positions and native tiles for Wayland and XWayland clients | `window-memory@j3m5` |
| [Locked Power](extensions/locked-power/) | Allows the power button to request suspend while locked on Wayland | `locked-power-suspend@local` |

## Install

Choose an extension above for instructions and limitations. Each
[release](https://github.com/J3m5/cinnamon-extensions/releases) includes its own installation ZIP
and `SHA256SUMS`. Download each pair into a separate directory to avoid overwriting
the other extension’s checksum. GitHub source archives contain the whole workspace.
Existing installations
keep their UUID, settings, translations and history.

To build from source on Mint, install mise, system Python with PyGObject, CJS
and gettext. Review the project before trusting it. Run from the repository root.

```sh
mise trust
mise install --locked
mise run install
mise run package window-memory
mise run extension:install window-memory
mise run extension:enable window-memory
```

Substitute `locked-power` for the other extension. Installation and activation
are separate. To update an active managed installation, use
`mise run extension:reload window-memory`. Every desktop action requires a name.

## Development

The root owns the pnpm workspace, lockfiles, hooks and CI. Each directory in
`extensions/` owns its manifest, resources, local API declarations and tests.
Shared packaging and Vite+ settings live in `packages/cinnamon-tooling/`.
The Cinnamon compiler settings and GIR verification tool live in
`packages/cinnamon-types/`.

pnpm installs [both v0.3.0 packages][release]
from GitHub Releases without a token and checks their integrity against the
lockfile. `vp build` uses `vite-plugin-cinnamon` to compile each extension.

Each `src/loader.ts` imports the extension engine. The shared Vite config
uses Rolldown to expose `init`, `enable` and `disable` at script scope.
Python copies the finished `dist/bundle/extension.js` into the package.
Window Memory derives its setting keys and return types from
`resources/settings-schema.json`. CI checks the sources with tsrs and tsc.

The native `vitest-cinnamon` pool runs trusted TypeScript suites in a separate
Cinnamon desktop per file. Keep Vite+ 1.12.0 pinned for its Vitest 5.1.2 APIs.
Run `test:nested` before tagging. It runs the native tests, then checks the
real Python installer on another private desktop. This shared test compares
installed files against the ZIP, reloads the extension and checks that removal
restores the enabled list and removes the translation. All graphical tests
use Bubblewrap with private displays and buses. Neither ZIP ships test tools.

| Command | Scope |
| --- | --- |
| `mise run quality:project` | Locks, file checks, lint, tsrs, coverage, Knip and builds |
| `mise run test` | Shared lint contract and both unit suites |
| `mise run build locked-power` | One extension, without reloading Cinnamon |
| `mise run package` | Build and test both ZIPs under CJS |
| `mise run test:native window-memory` | Run the ZIP's TypeScript tests inside Cinnamon |
| `mise run test:nested window-memory` | Run native tests and verify the installer |
| `mise run hooks:install` | Install hk locally with Git 2.54 or later |
| `mise run ci:local` | Run the verification workflow offline via Arbitre |
| `mise run ci:local --ref HEAD` | Verify a committed revision in a detached worktree |

Build, test, package and release preparation accept an optional extension name.
Omit it to run both. Graphical tests require Bubblewrap with user namespaces,
Mesa, Cinnamon Wayland, GTK 3, Xvfb, xauth, XWayland and dbus-run-session.
The installer test also needs system Python 3 with PyGObject.
They remain separate from the pre-push checks. On Mint, pre-push checks
the actual outgoing commits, including native API contracts and CJS tests.
GitHub runs the portable checks and builds both packages on every pull request
and push to main.

## Optional native type check on Mint

Run `mise run types:gir` for both extensions or append `window-memory` or
`locked-power`. The task downloads development packages through APT into a
temporary directory without installing them. It requires a libmuffin-dev
version matching the installed typelib. One ts-for-gir run supplies both
loaders. Each selected extension gets a copy of the declarations in `dist/gir/`.

The check remaps the type-only import `#cinnamon-native` for tsrs and tsc.
It checks each loader and API probe against Meta, Gio, GLib and the desktop
enums where applicable. Normal builds use local declarations and need no GIR
files. Keep the local Cinnamon UI and window contracts, including the nullable
parent window. The generated GJS signature omits that case.

## Independent releases

1. Match the extension's version in its `package.json` and `resources/metadata.json`.
   Add bilingual draft notes in the extension’s `releases/vX.Y.Z.md`. Without
   this file GitHub generates the notes.
2. Run `mise run release:prepare window-memory` and `mise run test:nested window-memory`.
3. Check `extensions/window-memory/dist/release/vX.Y.Z/`. Tag the tested commit
   with `window-memory/vX.Y.Z` or `locked-power/vX.Y.Z` for the corresponding extension.
4. Pushing that tag creates one GitHub draft after verification. Review its
   ZIP and checksum before publishing manually. A push to main creates no release.

[release]: https://github.com/J3m5/vitest-cinnamon/releases/tag/v0.3.0
