# Antigrative Dashboard v0.9.23

Fixes inline context bar segment visibility after loading context composition, adds standard manifest repository/homepage metadata, and prevents failed/quota-exhausted attempts from spiking context occupancy and trend charts:

### Fixed & Improved
- **Fixed disappearing segmented context bar in inline popover (#34, `compat/inline-widget.cjs`):**
  - Added `[hidden]{display:none!important}` to the inline widget Shadow DOM stylesheet (matching `sidecars/panel/styles.css`) so hiding `#context-fill` after context composition loads no longer leaves a `height: 100%` block pushing `#context-segments` below the `overflow: hidden` track.
- **Added `repository` / `homepage` manifest fields and collision docs (#35, `plugin.json`, `README.md`, `README.zh-CN.md`):**
  - Declared `"repository"` and `"homepage"` pointing to `https://github.com/ATtacK030130/antigrative-dashboard` while keeping `"name": "antigravity-pulse"` for backward compatibility with existing installations, update locks, and local data paths, and documented global `name` uniqueness.
- **Fixed context occupancy spikes and trend pollution after quota-exhausted / failed requests (#36, `sidecars/panel/context.mjs`, `sidecars/panel/metrics.mjs`, `sidecars/panel/disk-statistics.mjs`, `sidecars/panel/composition.mjs`):**
  - Non-running conversations ending with a failed attempt that has no valid API `usage` now retain the most recent completed request's API-reported prompt tokens instead of jumping to an inflated pre-request host estimate (unified across both foreground and `DiskStatistics` background worker paths). Host estimates remain used while a request is actively `RUNNING` or before any request completes.
  - `contextTrendMetrics()` now omits historical and non-running trailing failed host-estimate attempts once any API-reported usage exists, preventing single quota-exhausted spikes from distorting the trend line, peak occupancy KPI, or compaction deltas.

## Install or update

- **Desktop App:** Download `antigrative-dashboard-0.9.23.zip`, extract it, and run `python manage.py install` (`python3` on Linux/macOS), then fully quit and reopen Antigravity from your shortcut / `Antigravity (Dashboard).app` (or run `python3 manage.py launch --restart`). Existing `v0.9.1+` installations can also update in-app via **⋯ → Check for updates**, then restart Antigravity once.
- **Standalone IDE:** Download `antigrative-dashboard-ide-0.9.23.vsix` and choose **Install from VSIX…** in the IDE extensions view, then fully quit and reopen the IDE.
- **CLI:** Extract `antigrative-dashboard-0.9.23.zip` and rerun `python manage.py install-cli` (`python3` on Linux/macOS), including any previously chosen `--language` or `--node` options.

Existing statistics, preferences and IDE extension storage are retained. SHA-256 checksum files accompany both packages.

[Compatibility](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/COMPATIBILITY.md) · [CLI guide](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/docs/CLI.md) · [IDE installation](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/ide/README.md)
