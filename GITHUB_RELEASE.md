# Antigrative Dashboard v0.9.27

### Fixes

- Side Questions (`/btw`) can show their own statistics when the conversation ID is missing from the page markup. Empty or ambiguous panes stay separate from the main conversation ([#39](https://github.com/ATtacK030130/antigrative-dashboard/issues/39)).
- After a confirmed context compaction, the meter can show the host's estimate before the next message. The next ordinary request restores API usage ([#41](https://github.com/ATtacK030130/antigrative-dashboard/issues/41)).
- The Windows installer bypasses `agy-node.cmd` when non-ASCII paths could prevent the sidecar from starting. It uses Antigravity's bundled Node runtime and leaves the host script untouched ([#42](https://github.com/ATtacK030130/antigrative-dashboard/issues/42)).

**Windows users affected by #42** should extract the Desktop ZIP, run `python manage.py install` once and fully restart Antigravity. The previous in-app updater skips this setup. Run `python manage.py status` to confirm `sidecarLaunch.directElectron` is `true`. No read-only workaround is needed.

## Install or update

- **Desktop App:** Use **⋯ → Check for updates** and restart Antigravity, or extract `antigrative-dashboard-0.9.27.zip` and run `python manage.py install` (`python3` on Linux/macOS).
- **Standalone IDE:** Download `antigrative-dashboard-ide-0.9.27.vsix`, select **Install from VSIX…**, then restart the IDE.
- **CLI:** Extract the Desktop ZIP and rerun `python manage.py install-cli` (`python3` on Linux/macOS), retaining any existing `--language` or `--node` options.

SHA-256 checksum files accompany both packages.
