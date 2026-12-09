# Antigrative Dashboard v0.9.25

Adds a lightweight renderer-side integration API (`window.antigrativeDashboard`) and zero-`!important` CSS theming contract for third-party Antigravity themes and overlay plugins without adding extra UI toggles (#37):

### New & Improved
- **Runtime external integration API (`window.antigrativeDashboard`, #37, `compat/inline-widget.cjs`):**
  - Exposes a frozen `v1` API and dispatches `antigrative-dashboard:ready` on `window` (automatically cleaned up on disposal/upgrade).
  - Supports independent runtime-only visibility control (`setVisibility` / `getVisibility` / `getVisibilityOverrides` / `resetVisibility`) for `speed`, `cache`, `context`, and `quota` without mutating user `preferences.json`.
  - Hiding `quota` suppresses the embedded 5h/weekly quota block in the context card and skips hover quota refreshes; hiding `context` relocates the card settings footer to the last remaining visible card; hiding all chips collapses the host cleanly.
  - Provides `setTheme` / `resetTheme` (mode-aware `dark` / `light` / `common` token maps with strict CSS sanitization), `getState`, and `subscribe`.
- **Zero-`!important` third-party CSS theming & Shadow DOM parts (#37, `compat/theme.cjs`, `compat/usage-ui.cjs`, `compat/context-ui.cjs`, `docs/INTEGRATION.md`):**
  - Moves auto-derived host theme tokens for embedded strips into an internal Shadow DOM `<style data-ag-pulse-theme-vars>` layer (with `data-pulse-theme-rev` sync for nested modals), so external stylesheets targeting `[data-ag-pulse-bar]` override any `--pulse-*` token cleanly without `!important`.
  - Exposes stable `::part(bar|chip|speed-chip|cache-chip|context-chip|card|speed-card|cache-card|context-card|footer)` hooks and documents the full contract in `docs/INTEGRATION.md`.

## Install or update

- **Desktop App:** Download `antigrative-dashboard-0.9.25.zip`, extract it, and run `python manage.py install` (`python3` on Linux/macOS), then fully quit and reopen Antigravity from your shortcut / `Antigravity (Dashboard).app` (or run `python3 manage.py launch --restart`). Existing `v0.9.1+` installations can also update in-app via **⋯ → Check for updates**, then restart Antigravity once.
- **Standalone IDE:** Download `antigrative-dashboard-ide-0.9.25.vsix` and choose **Install from VSIX…** in the IDE extensions view, then fully quit and reopen the IDE.
- **CLI:** Extract `antigrative-dashboard-0.9.25.zip` and rerun `python manage.py install-cli` (`python3` on Linux/macOS), including any previously chosen `--language` or `--node` options.

Existing statistics, preferences and IDE extension storage are retained. SHA-256 checksum files accompany both packages.

[Integration guide](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/docs/INTEGRATION.md) · [Compatibility](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/COMPATIBILITY.md) · [CLI guide](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/docs/CLI.md) · [IDE installation](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/ide/README.md)
