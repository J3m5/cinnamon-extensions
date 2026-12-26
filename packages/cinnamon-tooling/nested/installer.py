"""Exercise the actual local installer against the unpacked release ZIP."""

import extension


def check_installation():
    if not (extension.LIVE / extension.MARKER).is_file():
        raise RuntimeError("Missing ownership marker")
    for source in extension.OUT.rglob("*"):
        if source.is_file():
            installed = extension.LIVE / source.relative_to(extension.OUT)
            if installed.read_bytes() != source.read_bytes():
                raise RuntimeError(f"Installed file differs from ZIP: {source.name}")
    if extension.TRANSLATION.read_bytes() != (extension.OUT / extension.MO).read_bytes():
        raise RuntimeError("Installed translation differs from ZIP")


def run(query, _bus):
    def enabled():
        return query('global.settings.get_strv("enabled-extensions")')

    baseline = enabled()
    extension.manage("install")
    check_installation()
    if extension.running() or enabled() != baseline:
        raise RuntimeError("Installing the extension activated it")
    extension.manage("enable")
    extension.manage("reload")
    check_installation()
    active = extension.running()
    extension.manage("uninstall")
    return {
        "uuid": extension.UUID,
        "activeAfterReload": active,
        "removed": not extension.LIVE.exists() and not extension.TRANSLATION.exists(),
        "restored": not extension.running() and enabled() == baseline,
    }
