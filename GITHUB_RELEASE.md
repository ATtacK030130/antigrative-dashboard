# Antigrative Dashboard v0.9.24

Adds click-to-toggle average vs. latest cache hit rate on the Token usage card, overlays per-request cache hit curves and `USER_INPUT` turn markers on the context occupancy trend with on-demand long-session zoom & pan, and refactors the Context Inspector modal to mount lazily and destroy itself on close (#33):

### New & Improved
- **Click-to-toggle average / latest cache hit rate (#33, `sidecars/panel/metrics.mjs`, `sidecars/panel/history.mjs`, `compat/preferences.mjs`, `compat/inline-widget.cjs`, `sidecars/panel/app.js`):**
  - The Token usage card's cache hit pill is now clickable (`Avg xx%` ↔ `Latest xx%` / `均 xx%` ↔ `最新 xx%`), synchronized with the bottom status strip and persisted via `PreferencesStore` (`cacheRateMode`) across inline and sidebar renderers, with dual-metric tooltips.
  - Multi-subagent aggregated tasks retain their aggregate task cache rate without mixing scopes.
- **Context occupancy trend: cache hit curve, `USER_INPUT` turn nodes & on-demand zoom/pan (#33, `sidecars/panel/composition.mjs`, `sidecars/panel/store.mjs`, `sidecars/panel/disk-statistics.mjs`, `compat/context-ui.cjs`, `sidecars/panel/app.js`):**
  - Overlays a per-request cache hit rate curve, hollow blue user-turn nodes, vertical turn guides, legend, and an independent non-truncating hover readout above the chart.
  - Preserves zero polling bloat and the existing 64-point / 64 KiB `history-v1` cap: full conversation trends (up to 2,048 requests, cached in a bounded 4-session LRU) are delivered **on demand** only while the Context Inspector modal is open (`includeComposition: true`).
  - Long sessions default to the latest 64 requests (`Last 64 / {total}`) with one-click `All` / `Last 64` toggle, anchor-based wheel zoom, drag/trackpad panning, and double-click switching.
- **Lazy-mounted Context Inspector modal with automatic resource cleanup (#33, `compat/context-ui.cjs`, `compat/inline-widget.cjs`):**
  - Creates the `<dialog>`, Shadow DOM, SVG layers, `MutationObserver`, and global `document` listeners only when `open()` is called, and completely removes them (plus clears cached `fullContextTrend` references in the renderer) on `close()` / `dispose()`.

## Install or update

- **Desktop App:** Download `antigrative-dashboard-0.9.24.zip`, extract it, and run `python manage.py install` (`python3` on Linux/macOS), then fully quit and reopen Antigravity from your shortcut / `Antigravity (Dashboard).app` (or run `python3 manage.py launch --restart`). Existing `v0.9.1+` installations can also update in-app via **⋯ → Check for updates**, then restart Antigravity once.
- **Standalone IDE:** Download `antigrative-dashboard-ide-0.9.24.vsix` and choose **Install from VSIX…** in the IDE extensions view, then fully quit and reopen the IDE.
- **CLI:** Extract `antigrative-dashboard-0.9.24.zip` and rerun `python manage.py install-cli` (`python3` on Linux/macOS), including any previously chosen `--language` or `--node` options.

Existing statistics, preferences and IDE extension storage are retained. SHA-256 checksum files accompany both packages.

[Compatibility](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/COMPATIBILITY.md) · [CLI guide](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/docs/CLI.md) · [IDE installation](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/ide/README.md)
