# Antigrative Dashboard v0.9.21

Lightweight on-demand context composition & occupancy trend inspector, customizable status bar visibility/placement (#32), accurate API-reported context usage, and IDE 2.9+ / Windows `.lnk` compatibility fixes (#30, #31):

### Added
- **On-demand context composition & occupancy trend inspector (#32):**
  - Click **Inspect ›** in the context card (or the collapsible section in the native sidecar panel) to open a two-column inspector (`compat/context-ui.cjs`) showing per-category context breakdown (`Messages`, `System tools`, `System prompt`, `MCP tools`, `Skills`, `Rules`, `Subagents`, `Plugins`, `Other`, `Free space`), expandable `GetTokenBase` item drilldowns, and a zero-RPC per-request occupancy trend SVG chart with compaction markers (`sidecars/panel/composition.mjs`, `sidecars/panel/history.mjs`).
  - Zero idle polling overhead: host composition (`StreamAgentStateUpdates` + `GetTokenBase`) is fetched lazily only when opened or manually refreshed, streams large 20+ MB conversation frames within `<= 256 KiB` retained memory (`sidecars/panel/client.mjs`), upgrades the context card's 4px bar into a segmented bar once loaded, and collapses quietly to the single-column trend view if host breakdown data is unavailable.
- **Customizable status bar visibility & placement (#32):**
  - Replaced the fixed Full / Minimal toggle with an in-place single-row settings morph (`⚙`, `+0px` card height) in the context card footer (`compat/inline-widget.cjs`, `compat/preferences.mjs`): independently show/hide **Speed** and **Cache** (`barHidden`, always keeping the context ring reachable) and switch placement between **Inline** (beside the model selector) and **Footer** (dedicated row below the composer actions in main Desktop conversations, falling back cleanly to inline in subagent/narrow/IDE views). Existing `stripMode: 'minimal'` settings migrate automatically.

### Fixed & Improved
- **API-reported context usage numerator:** Context occupancy now prefers API-reported prompt tokens (`usage.inputTokens + cacheReadTokens + cacheWriteTokens`) against the host's `maxContextTokens` denominator, falling back to `estimatedTokensUsed` while requests are in flight or when usage counters are absent/zero, while keeping the host estimate available in tooltips (`sidecars/panel/context.mjs`, `sidecars/panel/metrics.mjs`).
- **Standalone Antigravity IDE 2.9+ `#t=<hex>` Webview fragment support (#30, #31):** Accepted official IDE 2.9+ bootstrap token fragments (`#t=<16..128 hex>`) in both full URLs and split CDP `frame.url` + `frame.urlFragment` frames while rejecting untrusted hashes (`ide/webview-targets.mjs`, `compat/runtime-ui.mjs`).
- **Windows `.lnk` shortcut target resolution (#30, #31):** Joined `LocalBasePath` + `CommonPathSuffix` (UTF-16LE / ANSI), added `EnvironmentVariableDataBlock` (`0xA0000001`) fallback, and matched relative paths when `LinkInfo` is absent in both `compat/launch-config.mjs` and `compat/launch_config.py`.

## Install or update

- **Desktop App:** Download `antigrative-dashboard-0.9.21.zip`, extract it, and run `python manage.py install` (`python3` on Linux/macOS), then fully quit and reopen Antigravity from your shortcut / `Antigravity (Dashboard).app` (or run `python3 manage.py launch --restart`). Existing `v0.9.1+` installations can also update in-app via **⋯ → Check for updates**, then restart Antigravity once.
- **Standalone IDE:** Download `antigrative-dashboard-ide-0.9.21.vsix` and choose **Install from VSIX…** in the IDE extensions view, then fully quit and reopen the IDE.
- **CLI:** Extract `antigrative-dashboard-0.9.21.zip` and rerun `python manage.py install-cli` (`python3` on Linux/macOS), including any previously chosen `--language` or `--node` options.

Existing statistics, preferences and IDE extension storage are retained. SHA-256 checksum files accompany both packages.

[Compatibility](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/COMPATIBILITY.md) · [CLI guide](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/docs/CLI.md) · [IDE installation](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/ide/README.md)
