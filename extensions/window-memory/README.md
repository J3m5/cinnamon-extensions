# Window Memory

[Français](README.fr.md)

Window Memory is an experimental Cinnamon 6.8 extension for Wayland and XWayland.
Drag a window by its title bar, close it and reopen it. The extension restores
its position within the work area and keeps the size requested by the application.

Run commands from the [workspace root](../../README.md). Use `window-memory`
for extension-specific tasks. File paths below are relative to this directory.

## Install from a GitHub release

On [GitHub Releases](https://github.com/J3m5/cinnamon-extensions/releases), choose
`window-memory/vX.Y.Z`. Download `window-memory-vX.Y.Z.zip` and `SHA256SUMS`
into a separate directory for this extension. Run `sha256sum -c SHA256SUMS` there.
Disable and back up any previous copy before replacing it. Keep source-managed
installations separate from manual installations.
After a successful check, extract the ZIP into `~/.local/share/cinnamon/extensions/`.
Confirm that `window-memory@j3m5/metadata.json` is directly inside that directory.
For French, copy the extension's `locale/fr/LC_MESSAGES/window-memory@j3m5.mo`
to `~/.local/share/locale/fr/LC_MESSAGES/`. Enable it in Cinnamon's Extensions panel.

Run `mise run release:prepare window-memory` to build the ZIP and checksum under
`dist/release/vX.Y.Z/`. Run `mise run test:nested window-memory` on Mint before tagging.
A pushed stable `window-memory/vX.Y.Z` tag must match both version fields in `package.json`
and `resources/metadata.json`. CI creates a draft. Verify the attached ZIP
and publish the draft manually.

The mixed-scale test uses virtual 2560×1600 (125%) and 3840×2160 (100%) outputs.
For duplicate display names, Window Memory uses the connector when available.
Changing ports may require moving the window again.

## Build and install

On Linux Mint, install mise, Git, system Python with PyGObject, CJS and gettext.
Review the project configuration before trusting it. From the repository root, run

```sh
mise trust
mise install --locked
mise run install
mise run quality:project
mise run package window-memory
```

The archive at `dist/window-memory@j3m5.zip` contains the extension, metadata,
settings and French translation. To install and enable it for your account, run

```sh
mise run extension:install window-memory
mise run extension:enable window-memory
```

Open **System Settings → Extensions → Window Memory** to change the defaults.
Restoring the original monitor and protecting additional windows are enabled
by default. To exclude applications, enter comma-separated window classes or
instance identifiers.

## Behavior and limitations

- Window Memory watches frame and tile changes. At launch it waits for two
  stable samples. Starting a manual move cancels pending restoration.
- Free windows keep their requested size. Cinnamon restores halves and quarters
  through `Meta.Display.push_tile`. An occupied tile or missing target monitor
  prevents tiling. Free windows fall back to the current work area.
- Give each profile its own stable class when possible. For applications listed
  in **Allow a unique recently vacated slot**, one unambiguous vacancy can be
  reused for 30 seconds in the same session. This list is empty by default.
  This heuristic cannot identify a profile. Diagnostics are off by default.
- Activation observes existing windows without moving them. Dialogs, maximized
  windows without a tile and full-screen windows are excluded.

The first write after upgrading an array history saves `positions.v1.json`.
To roll back, disable the extension, keep a copy of the new file and restore
the backup as `positions.json` before enabling the previous version.

The extension stores up to 256 entries in
`$XDG_STATE_HOME/window-memory@j3m5/positions.json`, usually under
`~/.local/state`. It never saves window titles. Disable the extension before
editing the file or renaming it to reset the history.

## Development

The build uses TypeScript, local Muffin and Cinnamon declarations, and tsrs.
To compare results with TypeScript, run `mise exec -- pnpm run typecheck:tsc`.
Run the following tasks with `mise run <task>`.

| Task | Purpose |
| --- | --- |
| `dev` | Rebuild without reloading Cinnamon |
| `test:unit` | Test geometry, state and lint rules |
| `test:cjs` | Check the package and public entry points in CJS |
| `test:integration` | Exercise Gio storage with a simulated compositor |
| `test:properties` | Run 4,000 reproducible geometry cases with fast-check |
| `test:contracts` | Check methods, signals and tile modes against installed typelibs |
| `test:nested` | Run a private Cinnamon Wayland session |
| `test:live` | Exercise an active installation with no existing history |
| `extension:reload` | Rebuild, test and reactivate the extension |
| `extension:status`, `extension:logs` | Inspect loading and logs |
| `extension:disable`, `extension:uninstall` | Disable or remove files while keeping positions |
| `deps:check`, `deps:update` | Check or update project tools, npm packages and Actions |
| `types:gir` | Check the loader and Muffin API probe with tsrs and tsc |
| `test:mutation` | Run Stryker on the geometry and history modules |

### Desktop tests

The nested Vitest suite requires Bubblewrap (user namespaces enabled), Mesa,
Xvfb, xauth, XWayland, dbus-run-session, GTK 3 and
Cinnamon with nested Wayland support. It installs the ZIP in an isolated profile,
without access to the host bus or network. It creates private settings, user
directories, a virtual display and a session bus. It moves two GTK windows,
reloads the extension and reopens the clients in free and tiled modes.
It checks identity, monitor, position and size. Physical dragging and multi-GPU
rendering remain manual checks.

The live test requires GTK 3, XWayland and Cinnamon Eval. It creates temporary
position data and reactivates the extension in your desktop session.

### Git hooks and CI

Run `mise run hooks:install` with Git 2.54 or later to install the local hk
hooks. Run `mise run hooks:uninstall` to remove them. hk checks staged files
before commit and passes the outgoing refs to `ci:push` before pushing.

The pre-commit hook reports issues without rewriting files. To apply fixes
for Markdown, spelling and GitHub workflows, run `mise run fix:files`.
It runs `hk fix --safe --no-stage` on changed files. Review the diff before
staging. Use `mise run fix` to also run Vite+ fixes.

- `mise run ci:local` checks a temporary copy of your working files, including
  uncommitted changes and non-ignored untracked files.
- `mise run ci:local --ref HEAD` checks a detached Git worktree for that commit.
  The push hook uses this mode once per distinct outgoing tip, skips deletions
  and removes each worktree even if a check fails.

Arbitre runs [the GitHub workflow](../../.github/workflows/ci.yml) with networking
disabled in a temporary sandbox. Run `mise run install` first to populate the
pnpm store and policy cache. The launcher checks the original lockfile offline
and requires matching manifests and locks. Inside the sandbox, pnpm installs
from the read-only store using that verified lockfile.

Both environments run `pnpm run check` (Vite+, tsrs, coverage, Knip and build)
and package the extension. Arbitre sets `CINNAMON_LOCAL` to skip GitHub provisioning
and run the Cinnamon contracts and CJS tests. Run `mise run test:nested window-memory`
separately for a graphical session.

### Dependency maintenance

Run `mise run --continue-on-error deps:check` to see all available updates.
Use `mise run deps:update` to apply them, including major releases. Review
the diff and run `mise run quality:project` before committing. For one scope,
append `:mise`, `:pnpm` or `:actions` to either task.

- mise checks tools declared in this repository. Updates synchronize the Node
  version in CI and the pnpm version in package.json.
- Taze checks pinned development packages. Updates wait 24 hours after release.
- Arbitre checks GitHub Actions and preserves full commit pins and version comments.

Run `mise run audit` for Betterleaks on project files and OSV-Scanner on
pnpm-lock.yaml. Use `audit:secrets` or `audit:dependencies` individually.
The pre-commit hook scans staged files locally. Network checks run separately
[on Mondays at 07:27 UTC or on demand](../../.github/workflows/maintenance.yml).
Findings fail the corresponding check. The workflow never writes updates.

### Specialized tools

pnpm manages Stryker and ts-for-gir. Both tasks are outside the pre-push hook.
The GIR task downloads and extracts matching APT development packages without
installing them. Generated files under `dist/gir/` supplement local types.
The DisplayConfig decoder validates connector data before using it to distinguish
monitors with identical names. Mirrored outputs keep the original label.
Mutation results in `dist/mutation.json` cover the modules in `src/core/`.

Scripts using PyGObject run with `/usr/bin/python3` and Mint's `python3-gi`.
The GIR script uses the standard library and runs with the active Python.

## License

[GNU GPL version 3 or later](../../LICENSE).
