# Suspend with the power button

Experimental Cinnamon 6.8 Wayland extension. [Documentation française](README.fr.md).

When the screen locks, Cinnamon normally filters the power key along with Ctrl+Alt+End.
This extension temporarily separates XF86PowerOff and asks logind to suspend only when
the configured power action is suspend and lock-screen shortcuts are allowed. The remaining
shortcuts keep their normal permissions. The desktop restores the original bindings on
unlock or disable. No background service or system configuration change is required.

Run commands from the [workspace root](../../README.md). Use `locked-power`
for extension-specific tasks. File paths below are relative to this directory.

## Install from a GitHub release

On [GitHub Releases](https://github.com/J3m5/cinnamon-extensions/releases), choose
`locked-power/vX.Y.Z`. Download `cinnamon-locked-power-vX.Y.Z.zip` and `SHA256SUMS`
into a separate directory for this extension. Run `sha256sum -c SHA256SUMS` there.
Disable and back up any previous copy before replacing it. Keep source-managed
installations separate from manual installations.
After a successful check, extract the ZIP into `~/.local/share/cinnamon/extensions/`.
Confirm that `locked-power-suspend@local/metadata.json` is directly inside that directory.
For French, copy the extension's `locale/fr/LC_MESSAGES/locked-power-suspend@local.mo`
to `~/.local/share/locale/fr/LC_MESSAGES/`. Enable it in Cinnamon's Extensions panel.

Run `mise run release:prepare locked-power` to build the ZIP and checksum under
`dist/release/vX.Y.Z/`. Run `mise run test:nested locked-power` on Mint before tagging.
A pushed stable `locked-power/vX.Y.Z` tag must match both version fields in `package.json`
and `resources/metadata.json`. CI creates a draft. Verify the attached ZIP
and publish the draft manually.

## Local checks

Review the project, then use mise, Git 2.54+, Python with PyGObject, CJS and gettext.
The nested test also needs Bubblewrap with user namespaces, Mesa, Cinnamon,
Xvfb, xauth, XWayland and dbus-run-session.

```sh
mise trust
mise install --locked
mise run install
mise run hooks:install
mise run quality:project
mise run ci:local
mise run test:nested locked-power
```

On Mint, `mise run types:gir locked-power` checks the loader against the
generated types with tsrs and tsc. The CJS integration test simulates missing
connections, rejected requests and unexpected replies to Suspend.

The nested scenario uses a virtual keyboard and a fake login manager on a private bus.
It installs the ZIP, disables and re-enables it while locked, then checks cleanup.
Bubblewrap hides the host bus and network. Only run trusted scenarios.
The archive is `dist/locked-power-suspend@local.zip`. Building and testing leave
your desktop unchanged. Installation and activation are separate tasks.

The extension depends on Cinnamon's internal keybinding API. Test against each new
Cinnamon version. The physical button, sleep and resume require separate manual testing.
