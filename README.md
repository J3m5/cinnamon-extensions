# Suspend with the power button

Experimental Cinnamon 6.8 Wayland extension. [Documentation française](README.fr.md).

When the screen locks, Cinnamon normally filters the power key along with Ctrl+Alt+End.
This extension temporarily separates XF86PowerOff and asks logind to suspend only when
the configured power action is suspend and lock-screen shortcuts are allowed. The remaining
shortcuts keep their normal permissions. The desktop restores the original bindings on
unlock or disable. No background service or system configuration change is required.

## Local checks

Review the project, then use mise, Git 2.54+, Python with PyGObject, CJS and gettext.
The nested test also needs Cinnamon, Xvfb, xauth, XWayland and dbus-run-session.

```sh
mise trust
mise install --locked
mise run install
mise run hooks:install
mise run quality:project
mise run ci:local
mise run test:nested
```

The nested scenario uses a virtual keyboard and a fake login manager on a private bus.
Only run trusted scenarios. They retain your user's file permissions.
The archive is `dist/locked-power-suspend@local.zip`. Building and testing leave
your desktop unchanged. Installation and activation are separate tasks.

The extension depends on Cinnamon's internal keybinding API. Test against each new
Cinnamon version. The physical button, sleep and resume require separate manual testing.
