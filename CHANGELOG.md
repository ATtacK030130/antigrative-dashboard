# Changelog

## 0.9.33 — 2026-12-29

- Add Gemini Helium list pricing in `compat/pricing.cjs` (`/^gemini (?:4 )?helium\b/`, `[1.5, 0.075, 0, 7.5]`, `flat1m`) so `Gemini Helium` / `Gemini 4 Helium` usage is estimated at official API rates (#48).
- Clarify unpriced-model hints in `compat/usage-ui.cjs`: when a weekly quota window has token estimates but missing list pricing, report that the window includes unpriced models instead of implying insufficient samples; if other priced pools exist, note that unpriced pools were excluded (#48).
- Double `MAX_FULL_TREND_POINTS` from `2048` to `4096` in `sidecars/panel/composition.mjs` so on-demand full context trends can retain twice as many points, while the default view and persisted snapshot stay at `64` (#49).

## 0.9.32 — 2026-12-20

- Fix duplicate model rows and missing list pricing after Antigravity dropped the version number from Gemini codename display names (`compat/pricing.cjs`, `compat/i18n.cjs`, `sidecars/panel/usage.mjs`):
  - Merge unversioned Gemini codenames (`Gemini Neon`, `Gemini Hydrogen`, `Gemini Carbon`, `Gemini Argon`, `Gemini Helium`) with versioned (`Gemini 4 ...`), slug (`gemini-4-neon-high`, `gemini-neon-*`), and `Orchestrator (...)` variants into a single entry with concise codename labels (`Neon`, `Helium`, etc.) and official API pricing, while preserving generic tiers (`Gemini Flash`, `Gemini 3.8 Flash`, `Gemini Pro`) and keeping genuine multi-version codename conflicts distinct.
  - Normalize cross-vendor hyphen, word-order, and date-stamp variants (`GPT-5.4` / `gpt-5.4`, `GPT-4o` / `gpt-4o`, `GPT-4.1` / `gpt-4.1`, `GPT-OSS 120B` / `gpt-oss-120b`, `o3-pro` / `o4-mini`, `Claude 5.5 Opus` / `Claude Opus 5.5` / `claude-sonnet-4-6-YYYYMMDD`, `Gemini 3.5 Flash-Lite` / `gemini-3.5-flash-lite`) so they never split rows or drop pricing.
  - Recognize `Helium` in the Gemini quota family across `compat/pricing.cjs`, `compat/i18n.cjs`, and `sidecars/panel/usage.mjs`.
- Add read-only Antigravity CLI transcript usage ingestion and a dedicated **CLI** scope tab in the usage dashboard (`sidecars/panel/cli-usage.mjs`, `sidecars/panel/usage-scopes.mjs`, `sidecars/panel/transcript.mjs`, `sidecars/panel/usage.mjs`, `sidecars/panel/usage-index.mjs`, `compat/usage-ui.cjs`), keeping CLI usage isolated from **Current account** and quota-window attribution while aggregating it into **All local** when present.
- Add prompt-length banded pricing (`PROMPT_BAND_THRESHOLDS`, `promptBand`, `bandedTokenCost`) in `compat/pricing.cjs`, `cli/ledger.mjs`, `cli/report.mjs`, and `cli/lifecycle.py` so CLI `#usage` and `node cli/usage.mjs` report accurate estimated USD costs across long-context step-ups (`100K/200K/272K`) and date-based rate changes.
- Add regression coverage in `sidecars/panel/tests/pricing.test.mjs`, `sidecars/panel/tests/cli-usage.test.mjs`, `sidecars/panel/tests/ui-browser.test.mjs`, `sidecars/panel/tests/quota-groups.test.mjs`, `cli/tests/usage.test.mjs`, and `tests/test_cli_lifecycle.py`.

## 0.9.31 — 2026-12-17

- Stretch the Desktop side panel (`sidecars/panel/styles.css`) vertically to fill the aux pane viewport (while keeping the fixed `580px` height in standalone previews) and center it up to `960px` wide in wider panes (#43).
- Bundle and wire the shared token usage dashboard (`compat/usage-ui.cjs` + `compat/pricing.cjs`) into the side panel Cache card (`#usage-entry` → **View token usage**), so daily/weekly activity heatmaps, iceberg charts, and punch cards open directly from the side panel with full scope switching, theme sync, and `usageSync` forwarding (#43).
- Add responsive elastic charts (`@container ag-card (min-height: 400px)`) to fill tall side-panel whitespace without changing `580px` / compact layouts: a recent-request speed trend chart on the Speed card and a 14-day stacked token bar chart on the Cache card (clicking opens the full usage dashboard).
- Fix `SVGElement` `hidden` attribute toggling in `sidecars/panel/app.js` using `toggleAttribute('hidden', …)` so rendered SVG charts unhide reliably, and expand `sidecars/panel/tests/panel-source.test.mjs`, `sidecars/panel/tests/ui-browser.test.mjs`, and `tools/check-panel-ui.mjs` to verify asset cache-busting, vertical stretch, wide centering, usage dashboard views, and chart visibility.

## 0.9.30 — 2026-12-16

- Keep the context composition inspector (`compat/context-ui.cjs`) visible when the Desktop browser side panel is open. The panel is a native view drawn over the aux pane of `[data-testid=aux-pane-split]`, so the inspector now centers and sizes itself within the split child that holds the status bar instead of the whole window, and re-lays out via `ResizeObserver` while the panel opens, closes or is resized. Hosts without that split (panel sidecar, IDE webview) keep the viewport-centered modal.
- Switch the inspector's two-column breakpoint from a viewport `@media` query to a `@container` query, so the columns stack whenever the inspector itself is narrower than 600px.
- Show the inspector as a bottom sheet spanning the conversation pane when that pane is narrower than 480px.
- Add `tools/check-context-inspector-layout.mjs` (part of `npm run test:ui`) covering side-panel re-centering, container-query stacking, the bottom sheet and the viewport fallback.

## 0.9.29 — 2026-12-15

- Resolve `/btw` statistics in deeply nested Desktop side panes by allowing up to 128 React Fiber levels. Pane ownership, conflicting IDs and main conversation isolation checks still apply (#39).
- Probe context usage after a Desktop `CHECKPOINT` even without an explicit compaction step. Only a drop greater than 10% replaces the displayed reading with a host estimate. Retries remain bounded and the next normal request restores API usage (#41).

## 0.9.28 — 2026-12-14

- Fix repeated disk write amplification in usage indexing (`sidecars/panel/usage.mjs`, `sidecars/panel/usage-index.mjs`, `sidecars/panel/usage-disk-worker.mjs`, `sidecars/panel/main.mjs`, `ide/main.mjs`):
  - Clear dirty tracking for synchronized SQLite conversation ledgers so idle sessions stop rewriting the index and rollback journal on every poll.
  - Serialize ownership checks and aggregation through one update queue, eliminating duplicate full-session index rebuilds across the main thread and background worker.
  - Apply incremental delta updates to the SQLite usage index instead of deleting and reinserting an entire session when new requests arrive, and skip redundant scans when inputs are unchanged.
  - Add usage I/O regression tests (`sidecars/panel/tests/usage-index-delta.test.mjs`, `sidecars/panel/tests/usage-io-regression.test.mjs`, `tests/test_usage_io.py`).
- Harden memory, payload size and responsiveness for long conversations and large histories (`sidecars/panel/trajectory-json.mjs`, `sidecars/panel/trajectory-reader.mjs`, `sidecars/panel/store.mjs`, `compat/runtime-ui.mjs`, `compat/usage-ui.cjs`, `sidecars/panel/usage.mjs`):
  - Detach retained short strings from raw trajectory JSON slices to prevent large response chunks from lingering in the JS heap.
  - Remove unused conversation history lists from inline widget responses (with graceful summary fallback when payload budgets are still tight), preventing `Metrics response too large` offline states with thousands of saved sessions.
  - Reuse computed trajectory metrics when the reader confirms an unchanged trajectory while keeping subagent, transcript, quota and compaction updates live.
  - Offload interactive App and IDE usage aggregation and ownership checks to a reusable background index worker with a bounded foreground wait budget, showing syncing state instead of blocking or timing out on cold starts.

## 0.9.27 — 2026-12-13

- Bypass the host-generated agy-node.cmd on affected Windows installations with non-ASCII paths. Report wrapper diagnostics in manage.py status and retain the direct runtime on subsequent updates (#42).

- Restore independent statistics in a Side Question (`/btw`) when its pane ID is available from React but missing from the DOM. Never substitute the main conversation's statistics (#39).
- Refresh the context meter after explicit host compaction, without waiting for the next model request. Label the host reading as estimated until a newer request supplies usage (#41).

## 0.9.26 — 2026-12-10

- Fix the cache hit rate toggle for sessions with subagents: show the task weighted average or the main conversation's latest request, with both scopes labeled in the tooltip (#33).
- Fill in missing latest-request cache hit rates when refreshing older history without replacing the saved cumulative totals (#33).

## 0.9.25 — 2026-12-09

- Third-party integration API `window.antigrativeDashboard` (v1) without adding extra UI options (#37):
  - Expose frozen `window.antigrativeDashboard` (`version: 1`) and dispatch `antigrative-dashboard:ready` on `window` in `compat/inline-widget.cjs`, cleaned up automatically on `__agPulseDispose`.
  - Support runtime-only modular visibility overrides (`setVisibility`, `getVisibility`, `getVisibilityOverrides`, `resetVisibility`) for `speed`, `cache`, `context`, and `quota` without mutating user `preferences.json`.
  - Skip hover `quotaRefresh` when `quota` is hidden, automatically relocate the card settings footer (`#context-footer`) to the last visible card when `context` is hidden, and cleanly collapse the strip host when all three chips are hidden.
  - Provide `setTheme` / `resetTheme` (supporting `mode`, `common`, `dark`, `light` token maps with CSS injection sanitization) and `getState` / `subscribe`.
- Zero-`!important` third-party CSS theming & Shadow DOM parts (#37):
  - Move auto-derived host theme tokens for embedded strips from inline `target.style` into an internal Shadow DOM `<style data-ag-pulse-theme-vars>` in `compat/theme.cjs`, allowing external stylesheets targeting `[data-ag-pulse-bar]` to override any `--pulse-*` variable cleanly without `!important` (inheriting into hover cards and modals, with `data-pulse-theme-rev` sync in `compat/usage-ui.cjs` and `compat/context-ui.cjs`).
  - Expose stable `::part(bar|chip|speed-chip|cache-chip|context-chip|card|speed-card|cache-card|context-card|footer)` hooks and publish full integration reference in `docs/INTEGRATION.md`.

## 0.9.24 — 2026-12-04

- Token usage card: click-to-toggle session average vs. latest request cache hit rate (#33):
  - Record per-conversation `cache.latestHitRate` in `sidecars/panel/metrics.mjs` and validate/reconcile it alongside `cache.hitRate` in `sidecars/panel/history.mjs` (multi-subagent aggregated tasks keep the aggregate rate without mixing scopes).
  - Persist `cacheRateMode` (`avg` / `latest`) through `PreferencesStore` (`compat/preferences.mjs`, `compat/ipc-host.cjs`, `compat/runtime-ui.mjs`, `compat/i18n.cjs`) so the inline status strip and sidebar panel stay synchronized across restarts.
  - Turn the Token usage card hit-rate badge into a clickable pill (`Avg xx%` / `Latest xx%`, `均 xx%` / `最新 xx%`) synced with the bottom strip chip and bilingual dual-metric tooltips (`compat/inline-widget.cjs`, `sidecars/panel/app.js`, `sidecars/panel/index.html`, `sidecars/panel/styles.css`).
- Context occupancy trend: overlay per-request cache hit curve, `USER_INPUT` turn nodes, and on-demand long-session zoom/pan (#33):
  - Extend `contextTrendMetrics()` and `safeContextTrend()` (`sidecars/panel/composition.mjs`) with per-request `cacheHits` and two-pointer $O(S+P)$ `USER_INPUT` `turns` mapping while preserving `v0.9.23` failed-request filtering (`#36`).
  - Keep routine snapshots and `history-v1` strictly bounded at 64 points / 64 KiB; cache full session trends (up to 2,048 points, bounded 4-session LRU) in `MetricsStore` (`sidecars/panel/store.mjs`, `sidecars/panel/disk-statistics.mjs`) and deliver `fullContextTrend` **only on demand** when the Context Inspector modal requests `includeComposition: true`.
  - Overlay the cache hit curve, hollow blue user-turn nodes, vertical turn guides, legend, and an independent non-truncating readout bar in both the Context Inspector modal (`compat/context-ui.cjs`) and the compact sidebar mini-chart (`sidecars/panel/app.js`, capped at recent 64 points).
  - Default long-session trend views to the latest 64 requests (`Last 64 / {total}`) with one-click `All` / `Last 64` switching, anchor-based wheel zoom, pointer-capture drag pan, horizontal trackpad pan, and double-click toggle.
- Lazy-mounted Context Inspector modal with automatic destruction on close (#33):
  - Refactor `compat/context-ui.cjs` to mount `<dialog>`, Shadow DOM, SVG plot, `MutationObserver`, and global `document` listeners only on `open()`, and tear them down completely (along with releasing renderer `fullContextTrend` references) on `close()` / `dispose()`.

## 0.9.23 — 2026-12-04

- Fix inline context card segmented progress bar disappearing after loading context composition (#34):
  - Add `[hidden]{display:none!important}` to the inline widget Shadow DOM stylesheet (`compat/inline-widget.cjs`), matching `sidecars/panel/styles.css`, so a hidden `#context-fill` (`display: block; height: 100%`) no longer pushes `#context-segments` out of the `overflow: hidden` 4px `#context-track`.
- Add optional manifest metadata and clarify global plugin `name` collision handling (#35):
  - Populate standard `"repository"` and `"homepage"` fields in `plugin.json` pointing to `https://github.com/ATtacK030130/antigrative-dashboard` while keeping `"name": "antigravity-pulse"` for backward compatibility with existing installations, update locks, and local data paths, and document global `name` uniqueness in `README.md` / `README.zh-CN.md`.
- Fix context occupancy spike and trend pollution after quota-exhausted / failed requests (#36):
  - When a non-running conversation ends with a failed/aborted attempt carrying only a pre-request host estimate (no valid API `usage` or zero-input empty attempt), retain the most recent completed request's API-reported prompt tokens (`sidecars/panel/context.mjs`, `sidecars/panel/metrics.mjs`, `sidecars/panel/disk-statistics.mjs`); fall back to the host estimate only while the conversation is actively `RUNNING` or when no completed API usage exists yet.
  - Filter historical and non-running trailing failed host-estimate attempts out of `contextTrendMetrics()` (`sidecars/panel/composition.mjs`) so quota-exhausted spikes no longer pollute the occupancy trend chart, peak occupancy KPI, or compaction deltas.

## 0.9.22 — 2026-12-02

- Remove the `8 MiB` foreground per-conversation statistics ceiling so ultra-long conversations (e.g. 900M+ tokens / tens of thousands of steps) no longer fail with *"Retained-field estimate exceeded 8.00 MiB"* or fall back to degraded subagent views:
  - Set `TrajectoryJson` default `maxRetainedBytes = Infinity` and `TrajectoryReader` default `budgetBytes = Infinity` (`sidecars/panel/trajectory-json.mjs`, `sidecars/panel/trajectory-reader.mjs`, `sidecars/panel/client.mjs`), while keeping inactive cached prefixes bounded by `cacheBudgetBytes = 32 MiB` / `maxCachedEntries = 4` LRU eviction, keeping prompt/tool bodies discarded during streaming, and keeping parser depth (`64`) and scalar field (`16,384` chars) guards intact.
  - Compact `retryInfos[*].usage` projection in `sidecars/panel/trajectory-json.mjs` to retain only the 3 output token counters actually used for `retry-scope` detection (`outputTokens`, `responseOutputTokens`, `thinkingOutputTokens`) instead of duplicating all 10 `usage` fields on every non-retried request.
  - Raise large trajectory/step/metadata RPC socket idle timeout from `12s` to `60s` (`120s` wall deadline, also applied to `streamTrajectoryPage`) while keeping fast `12s / 30s` timeouts for quota/identity/summary calls.
- Fix `v0.9.20` background collection & usage index upgrade regressions and harden worker performance:
  - Replace fixed-interval `Atomics.wait` sleeps in `sidecars/panel/disk-statistics.mjs` and `sidecars/panel/usage-disk-worker.mjs` with time-gated yielding (`>= 25ms` CPU slices), eliminating 15.6 ms Windows timer stalls (16,000-step / 4,000-request reduction time drops from `15.0s` to `0.94s`).
  - Upgrade legacy `schema_version` `.usage-index-v1.sqlite` databases in-place inside `BEGIN IMMEDIATE` in `sidecars/panel/usage-index.mjs` instead of relying on unlinking potentially open files on Windows (`EBUSY`), and raise worker heap limits (`usage-disk-worker` `64 MB → 128 MB`, `background-worker` `96 MB → 160 MB`).
  - Allow `sidecars/panel/background-worker.mjs` to restart cleanly when an active conversation appends new steps during streaming (`steps > expected`, up to 5 revisions), distinguish `timeout` failures, and allow manual refresh (`force: true`) in `sidecars/panel/background-statistics.mjs` / `sidecars/panel/store.mjs` to retry after `10s` instead of waiting out the 5-minute cooldown.
  - Guard `MetricsStore.refreshIdentity()` (`sidecars/panel/store.mjs`) so transient empty `{}` `GetUserStatus` responses (missing `userStatus`) do not clear an established signed-in identity or cancel in-flight background workers.
- Streamline `.github/workflows/release.yml` so tag releases build, verify package integrity (`tests/test_ide.py` + `tools/publish-release.py`), and publish Desktop/CLI ZIP and IDE VSIX reliably without being blocked by flaky cloud runner timeouts.

## 0.9.21 — 2026-12-02

- Add on-demand **context composition & occupancy trend inspector** and **customizable status bar controls** (#32):
  - Add a shared modal inspector (`compat/context-ui.cjs`) opened via `Inspect ›` inside the context card, plus a matching collapsible section in the native sidecar panel (`sidecars/panel/app.js`, `sidecars/panel/index.html`, `sidecars/panel/styles.css`). Both keep idle polling untouched and lazily fetch `StreamAgentStateUpdates` (1st Connect frame projected via streaming `TrajectoryJson`, raised to a `256 MiB` wire ceiling with `<= 256 KiB` retained memory to handle large media/artifact conversations) and `GetTokenBase` (`sidecars/panel/client.mjs`, `sidecars/panel/composition.mjs`, `sidecars/panel/store.mjs`) only when opened or manually refreshed, cached per conversation and cleared on account switches.
  - Display a multi-segment color-coded bar (also upgrading the context card's 4px bar once loaded), per-category token breakdown (`Messages`, `System tools`, `System prompt`, `MCP tools`, `Skills`, `Rules`, `Subagents`, `Plugins`, `Other`, `Free space`) with expandable `GetTokenBase` item drilldowns (shortened two-segment path display with full-path tooltips), and a zero-RPC per-request occupancy trend SVG chart with compaction markers (`contextTrendMetrics` persisted across restarts in `sidecars/panel/history.mjs`). When host composition is unavailable, the inspector collapses quietly to a single-column trend view without displaying redundant warning banners.
  - Replace the fixed Full / Minimal strip toggle (`stripMode`) with an in-place single-row footer settings bar (`⚙`, `+0px` card height) inside the context card (`compat/inline-widget.cjs`, `compat/preferences.mjs`, `compat/ipc-host.cjs`, `compat/i18n.cjs`): toggle **Speed** and **Cache** visibility independently (`barHidden`, always keeping the context ring visible so settings remain reachable) and choose **Inline** (beside model selector) or **Footer** (dedicated row under the composer action bar in main Desktop conversations, gracefully falling back to inline in narrow/subagent/IDE layouts). Legacy `stripMode: 'minimal'` preferences migrate automatically to `barHidden: ['speed', 'cache']`.
- Use **API-reported prompt tokens** as the primary context window numerator (`sidecars/panel/context.mjs`, `sidecars/panel/metrics.mjs`, `sidecars/panel/composition.mjs`, `compat/inline-widget.cjs`, `sidecars/panel/app.js`):
  - Prefer `usage.inputTokens + cacheReadTokens + cacheWriteTokens` against the host's `maxContextTokens` denominator for completed requests (and align `contextTrendMetrics` to the same numerator), safely falling back to `chatStartMetadata.contextWindowMetadata.estimatedTokensUsed` while a request is in flight or when usage counters are missing/zero, and preserving the host pre-request estimate in tooltips for comparison.
- Fix **standalone Antigravity IDE 2.9+ Webview URL matching** and **Windows `.lnk` shortcut target parsing** (#30, #31):
  - Accept IDE 2.9+ bootstrap token URL fragments (`#t=<16..128 hex>`) in `ide/webview-targets.mjs` and `compat/runtime-ui.mjs` (including split CDP `frame.url` + `frame.urlFragment` frames) while continuing to reject untrusted fragments.
  - Harden Windows `.lnk` binary parsing in `compat/launch-config.mjs` and `compat/launch_config.py` to join `LocalBasePath` + `CommonPathSuffix` (UTF-16LE and ANSI), fall back to `EnvironmentVariableDataBlock` (`0xA0000001`), and fall back to relative paths (`info.rel`) when `LinkInfo` is omitted.

## 0.9.20 — 2026-11-30

- Overhaul multi-account usage isolation and historical backfill attribution so accounts no longer mix statistics:
  - Route unowned historical backfill records (`DesktopUsage.runSync()` → `ingestBackfill()` in `sidecars/panel/usage.mjs`) and pre-existing historical turns beyond `liveAttributionGraceMs` (`15m` startup / `30s` account switch) into `LOCAL_SCOPE` (**All local**) instead of attributing them to whichever account signs in first, while guarding `runSync()` against racing active `ingestLive` and delegated subagent collections.
  - Default `usageScope` to `'account'` (**Current account**) when no explicit preference has been saved (`compat/i18n.cjs`, `sidecars/panel/main.mjs`, `ide/main.mjs`), and show an unattributed-history footer hint when historical records exist in **All local** (`compat/usage-ui.cjs`).
  - Reconcile legacy pre-v0.9.16 cross-account duplicate records in `sidecars/panel/usage-index.mjs` (schema v3): automatically exclude `request_id`s duplicated across multiple authenticated buckets from single-account summaries and quota windows while keeping one deduplicated copy in **All local**.
  - Add cross-account ownership filtering and SQLite index serialization (`_indexQueue` / `diskIndexPending`) to large-conversation background ingestion (`DesktopUsage.ingestDisk()` / `sidecars/panel/usage-disk-worker.mjs`).
  - Shorten in-process account-switch detection (`MetricsStore.refreshIdentity()` with 5s TTL in `sidecars/panel/store.mjs`, awaited on `usageOnly` scope switches with PID-restart fallback in `sidecars/panel/main.mjs` and `ide/main.mjs`) and invalidate all `scopeCache` entries on `activeAccountKey` changes (`compat/usage-ui.cjs`, `compat/inline-widget.cjs`).
- Fix false mid-cycle quota reset triggers and weekly full-capacity token distortion caused by 0.5%–0.9% upstream quota jitter (#29):
  - Raise `MID_CYCLE_BOUNCE_DELTA` from `0.005` (0.5%) to `0.03` (3%) with two-reading `pendingBounce` confirmation (`MID_CYCLE_REVERT_TOLERANCE = 0.01`) in `sidecars/panel/quota-estimator.mjs`, preventing 1%-level API truncation oscillation and single-response cached glitches from wiping cycle samples.
  - Self-heal legacy unverified v0.9.17–v0.9.19 `midCycleReset: true` entries in `quota-calibration-v1.json` on load when pre-anchor cost/used ratios prove no genuine top-up occurred, while preserving authentic global resets and mid-cycle top-ups.
  - Smooth USD-to-token conversion rates (`windowRate`) with a quadratic ramp from whole-cycle rate to post-anchor rate during small post-reset spans (`< 10%` weekly / `< 12%` 5h) unless a major model-tier rate shift (`< 0.65x` or `> 1.55x`, `>= 5` requests) occurs, and harden sampling/Theil-Sen pair thresholds (`SAMPLE_MIN_STEP = 0.005`, `slopeMinPairDu = 0.01`).

## 0.9.19 — 2026-11-26

- Fix weekly quota full-capacity token estimates diverging from active cycle usage and used fraction after official global quota resets or across local multi-account views (#26, regression from #21):
  - Stop overriding weekly `QuotaEstimator` USD-to-token conversion in `finalizeQuotaWindows()` (`sidecars/panel/usage.mjs`) with the 7-day calendar `computeFamilyRates(days, today)` average, which bled pre-reset days and other local accounts (`scope: 'local'`) into the active account's current `[resetAt - 7d, resetAt]` quota window.
  - Convert cost-space `estimatedFullUsd` back to `estimatedFullTokens` inside `QuotaEstimator.estimate()` (`sidecars/panel/quota-estimator.mjs`) using the active window's own blended rate (`observedCostUsd / observedTokens`), and prefer the post-anchor delta rate (`effCost / effTokens` or post-upgrade cost sample delta) after mid-cycle resets (`midCycleReset`).
  - Align the Usage dashboard Overview KPI tooltip (`compat/usage-ui.cjs` → `computeOverviewFinance`) with the inline strip and side panel by preferring `win.estimatedFullTokens` (falling back to the window's own rate before 7-day `days` rates) and include `estimatedFullUsd` and `usedFraction` in `weeklyQuotaSig`.
- Fix standalone **Antigravity IDE** process discovery on **macOS** failing with *"IDE renderer port does not belong to Antigravity IDE"* (`当前调试端口不属于 Antigravity IDE`) on IDE 2.8.0+ (#28):
  - Add unquoted space-aware executable extraction (`commandExecutable()` / `isMacosIdeBundlePath()` in `ide/discovery.mjs`) so POSIX `ps` lines for `/Applications/Antigravity IDE.app/Contents/MacOS/Electron` (as well as `Antigravity IDE`, custom space-containing install paths, positional workspace arguments, and `-psn_*` flags) are no longer truncated at the space before `IDE.app` or rejected for using the `Electron` binary name, while continuing to exclude `Contents/Frameworks/... Helper` processes, Desktop `Antigravity.app`, nested `.app/` spoofing, and other apps passing the IDE path as an argument.
  - Reuse `commandExecutable()` in `agyServer()` and `ideHubPort()` so bundled `agy --hub` and `language_server_macos_*` under `/Applications/Antigravity IDE.app/Contents/...` or space-containing user directories also resolve cleanly.
  - Update macOS IDE launcher detection and `is_running()` in `compat/launch-config.mjs` to recognize both `Contents/MacOS/Antigravity IDE` and `Contents/MacOS/Electron`.

## 0.9.18 — 2026-11-25

- Fix Remote-SSH host discovery returning empty `daemonFiles` on Linux/macOS hosts (both `zsh` and `bash`/`sh` login shells) across **Antigravity Desktop App `(SSH: <host>)` windows** and **standalone Antigravity IDE Remote-SSH** (#25, follow-up to #23):
  - Switch `buildRemoteProbeArgs()` / `probeRemoteSshHost()` (`sidecars/panel/ssh-remote.mjs`) from passing `REMOTE_DISCOVERY_SCRIPT` in `ssh` argv (with `-n`) to invoking `ssh -T ... -- <destination> sh -s` and piping the script via `stdin` (safely swallowing early-exit `EPIPE`), keeping the script text out of remote `/proc/<pid>/cmdline` and `ps` output and isolating execution from `zsh` / `fish` / `csh` login shells while retaining all `BatchMode=yes` non-interactive authentication safeguards.
  - Harden `REMOTE_DISCOVERY_SCRIPT` to exclude its own PID and any echoed `===AGP_PS===` / `===AGP_DAEMON===` probe/awk command lines, collapse `/proc/<pid>/cmdline` newlines via `tr '\000\015\012' '   '`, enumerate newest-first `daemon/{hub,ls}_*.json` and `ls-*.log` files via glob-free `ls -1t` / `ls -1tr` + `while IFS= read -r` (avoiding `zsh` `NOMATCH` and `IFS` word-splitting while preserving symlink, 16 KiB size, and 64-file limits), and terminate cleanly with `exit 0`.
  - Anchor section markers (`===AGP_PS===` → `===AGP_DAEMON===` → `===AGP_LOGS===`) and file block delimiters (`===AGP_FILE:...===` / `===AGP_END===`) to full lines in `parseRemoteSshDiscovery()`, tolerating login banners, CRLF endings, and echoed script fragments; add unit and real-`sh` regressions in `sidecars/panel/tests/ssh-remote.test.mjs`.

## 0.9.17 — 2026-11-25

- Support live inline composer status bar in **Antigravity App `(SSH: <host>)` windows** (#23):
  - Add a zero-dependency loopback-only RFC 1928 SOCKS5 client (`sidecars/panel/socks5.mjs`) shared by ordinary RPC calls, `streamTrajectoryPage`, and background collection workers (`sidecars/panel/client.mjs`, `sidecars/panel/trajectory-reader.mjs`, `sidecars/panel/background-statistics.mjs`).
  - Automatically detect local `ssh -D` dynamic proxy tunnels (`sidecars/panel/ssh-remote.mjs`), strictly validate host destinations and allowlisted SSH flags, probe remote same-UID `language_server` processes and newest-first multi-line `~/.gemini/antigravity/daemon/{hub,ls}_*.json` files via non-interactive `ssh -T -n -o BatchMode=yes`, cache matched endpoints and renew leases via SOCKS5 probing without redundant SSH calls (silently backing off on password/2FA hosts).
  - Route local and remote SSH App windows into isolated `localContext` / `remoteContexts` (`compat/runtime-ui.mjs`, `sidecars/panel/main.mjs`, `sidecars/panel/usage.mjs`), disabling local disk transcript/archive scans for remote contexts while merging remote usage into the shared local same-account `UsageLedger` and evicting idle contexts when remote windows close.
- Support **Remote-SSH windows in standalone Antigravity IDE** (#23):
  - Extend `ide/webview-targets.mjs` to decode and validate `vscode-remote+ssh-002dremote-002b...vscode-resource.vscode-cdn.net` authorities and official remote `.antigravity-ide-server/{bin/*,cli/servers/*/server}/extensions/agy/bridge.js` paths, cross-checking against workbench configuration and forwarding `remoteAuthority`, `backendPort`, and `workspaceUri`.
  - Add `ide/remote-client.mjs` and per-window remote contexts in `ide/main.mjs` (toggleable via `antigrativeDashboard.ide.remoteSsh`) to read remote multi-line `daemon/{hub,ls}_*.json` blocks over `ssh -o BatchMode=yes` (supporting remote `agy 2.35+` without CLI `--csrf_token`) and pair candidate credentials against the IDE's locally forwarded loopback `backendPort`.
- Add **stale `DevToolsActivePort` TCP liveness probing and cross-platform launch-flag self-healing** for standalone Antigravity IDE (#23):
  - Probe `127.0.0.1:<port>` (`probeActiveDebugPort` in `compat/launch-config.mjs`) before spawning `ide/main.mjs`, distinguishing live ports from stale leftover files left behind after IDE auto-updates clear shortcut flags instead of silently spinning in `reconnecting`.
  - Add IDE-specific shortcut/launcher detection and repair (`isAntigravityIdeShortcut`, `inspectIdeLaunch`, `ensureIdeLaunchConfig` across Windows `.lnk`, Linux `antigravity-ide.desktop`, and macOS `Antigravity IDE (Dashboard).app`), strictly disjoint from Desktop App shortcuts, controlled by `antigrativeDashboard.ide.autoConfigureLaunch` (`prompt` / `auto` / `off`) and the new `Antigrative Dashboard: Repair IDE Launch Flags` command (`ide/launch-self-heal.mjs`, `ide/extension.cjs`, `ide/package.json`, `ide/package.py`).

## 0.9.16 — 2026-11-24

- Fix standalone Antigravity IDE VSIX packaging omitting `compat/host-theme.mjs` (`ide/package.py`, `tools/publish-release.py`), which caused the IDE background collector (`ide/main.mjs`) to exit immediately on startup with `ERR_MODULE_NOT_FOUND` (#19), and add automated VSIX relative-import completeness & real Node ESM import-resolution checks (`tests/test_ide.py`).
- Add manual inline status bar collapse mode (`compat/inline-widget.cjs`, `compat/preferences.mjs`, `compat/ipc-host.cjs`, `compat/i18n.cjs`, `tools/check-strip-collapse-ui.mjs`): toggle between **Full bar** and ultra-compact **Minimal bar** (`< ○ 47%`) directly from the strip chevron or context-card footer (persisted across reloads/restarts without flash), with graceful narrow/subagent compression down to `24px` (#20).
- Estimate full quota-window capacity directly in official API USD cost space (`compat/pricing.cjs`, `sidecars/panel/quota-estimator.mjs`, `sidecars/panel/usage-index.mjs`, `sidecars/panel/usage.mjs`, `compat/usage-ui.cjs`): extract a single shared pricing/model-tier source of truth packaged in both Desktop ZIP and IDE VSIX, so mixed-model usage no longer skews weekly USD full-capacity estimates (#21).
- Support Antigravity 2.34.0+ daemon discovery files (`~/.gemini/antigravity/daemon/{ls,hub}_*.json`, symlink-safe and PID/socket-verified) and Remote SSH / WSL headless hub detection (`sidecars/panel/discovery.mjs`, `sidecars/panel/client.mjs`, `ide/client.mjs`, `compat/platform.mjs`, `sidecars/panel/main.mjs`, `sidecars/panel/app.js`), skipping local launch-shortcut writes in remote hubs and showing clear localized side-panel status while keeping full statistics working.
- Upgrade the **Antigravity CLI (`agy`)** status line and add local usage details (`cli/ledger.mjs`, `cli/hook.mjs`, `cli/report.mjs`, `cli/usage.mjs`, `cli/render.mjs`, `cli/metrics.mjs`, `cli/statusline.mjs`, `cli/lifecycle.py`, `manage.py`):
  - Priority-driven responsive layout displaying conversation tokens (`↑`/`↓`), universal cache hit rate, estimated generation speed (`≈ t/s`), cost, and a live `Turn` / `Last turn` summary row while keeping narrow 40-column Termux screens, Argon weekly quota (`gemini-argon-wtu-weekly`), and `en`/`zh-CN`/`zh-TW` intact.
  - Local per-conversation usage ledger (`~/.gemini/antigravity-cli/antigrative-dashboard-data/`, one-way hashed keys, whitelisted numbers only, baseline handling for `/resume`) plus a zero-quota `#usage` / `#u` / `#用量` / `##` `PreInvocation` hook (`~/.gemini/config/hooks.json`, opt-out via `--no-hook`) and standalone terminal report (`python manage.py usage-cli [--watch]` / `node cli/usage.mjs`).
  - Termux `android` → Linux/XDG path mapping (`compat/platform.mjs`), automatic ASCII glyph fallback for legacy Windows `conhost` (`--ascii`/`--unicode`/`AG_PULSE_CLI_GLYPHS`), fast Windows `.cmd` shims (`statusline.cmd`/`hook.cmd`) for safe paths, exit-0 graceful degradation on bad stdin, `--doctor` diagnostics, and browser preview generator (`tools/preview-cli.mjs`).

## 0.9.15 — 2026-11-23

- Redesign the usage details view as a monochrome instrument (`compat/usage-ui.cjs`): an iceberg chart splits every time bucket into new tokens (uncached input + cache write + output) above the waterline and cache reads below on one shared scale, and a model × time punch card (circle area = tokens) replaces per-model colour stacking. All marks use the host ink colour; the host accent only marks the hovered day, cell or model.
- Replace the model table's cache-write column with a cache hit rate (inline bar + percentage) and an estimated USD cost at official API list prices, applying long-context tiers by average prompt size; models without a public price show `—`. The range summary adds an `≈ $` total, Orchestrator variants merge into their base model, Gemini 4 models use concise element names (Neon, Hydrogen, Argon…), and rows with several thinking tiers show a per-tier tooltip.
- Keep usage table cells bounded as totals grow (`compat/usage-ui.cjs`): token columns show exact values below 1,000 and three significant digits with K/M/B/T units above (`1.84M`, `41.4M`, `736M`); costs from `$1,000` use the same units (`$1.23K`). Exact values remain in each cell's tooltip.
- Show a connecting state on cold start (`compat/inline-widget.cjs`): a widget that has not hydrated yet and receives a transient offline reply shows `Connecting to Antigravity…` / `Loading quota…` instead of `context unknown` / `no quota`, and only marks itself hydrated after a non-transient reply.
- Offload every multi-file (`> 16`) foreground usage summary to the disk worker even when `.usage-index-v1.sqlite` already exists (`sidecars/panel/usage.mjs`, `sidecars/panel/usage-disk-worker.mjs`): wait up to `maxWaitMs` for the worker result, forward dirty conversation files so recent ingests are re-synced and cleared afterwards, and retry revision-stale summaries after `2s` instead of `30s`.
- Speed up account-scoped quota-window queries (`sidecars/panel/usage-index.mjs`): add `idx_source_rows_acct_at` and rewrite the CTE join as an indexed `IN` subquery, so the planner no longer full-scans `source_rows` or sorts through a temp B-tree.

## 0.9.14 — 2026-11-22

- Fix inline status bar suddenly disappearing mid-conversation during slow metrics polls or heavy sessions (`compat/runtime-ui.mjs`, `compat/inline-widget.cjs`): stop returning `enabled: false` from `rendererBridge` on 15s request timeouts, queue saturation (`pending.size >= 8`), or binding errors (reserving `enabled: false` strictly for explicit `dispose()` and user-disabled settings); reply immediately with a transient offline status when `connection.inflight >= 8` instead of dropping requests into a 15s hang; keep `#ag-pulse-status-bar` visible with its last valid metrics preserved (without showing a reconnecting warning banner in the context card) on transient bridge timeouts/reconnects; and tolerate a single 5s CDP heartbeat timeout on desktop pages while reconnecting without executing `window.__agPulseDispose?.()`.
- Eliminate main-thread SQLite blocking and lock-contention index loss (`sidecars/panel/usage-index.mjs`, `sidecars/panel/usage.mjs`, `sidecars/panel/main.mjs`, `ide/main.mjs`): reduce main-thread `PRAGMA busy_timeout` from `5000ms` to `250ms`, never unlink `.usage-index-v1.sqlite` on `SQLITE_BUSY` lock errors, yield between secondary index builds and aggregation queries, skip main-thread SQLite during active worker summaries, offload production cold bulk builds (`> 16` files) to the disk worker on foreground polls, and guard `usage.snapshot()` so transient index errors never drop live speed/context/quota metrics.
- Protect actively running large conversations (`4–8 MiB` projected cache) from thrashing back to full offset-0 repagination (`sidecars/panel/trajectory-reader.mjs`): restore the default `cacheBudgetBytes` to `budgetBytes` (`8 MiB`, still bounded by `maxCachedEntries = 4`) and evict settled conversations ahead of actively `RUNNING` conversations during `trim()`.

## 0.9.13 — 2026-11-21

- Add a hybrid quota full-capacity estimator (`sidecars/panel/quota-estimator.mjs`, wired into `sidecars/panel/usage.mjs`) for five-hour and weekly quota-window references: lowers weekly cold-start threshold from `5%` to `2%` (with `>= 5` requests), tracks monotonic post-anchor samples and Theil-Sen median slopes to isolate sudden mid-cycle quota resets (including request-count anchors) and initial unrecorded offsets, applies cross-cycle Empirical Bayes shrinkage (`1%` weekly / `1.5%` 5h warm start after resets) stored in `quota-calibration-v1.json`, and immediately follows official quota increases/cuts on display while requiring non-overlapping confirmation before fast-updating historical priors.
- Prevent first-time SQLite usage index builds (`.usage-index-v1.sqlite`) from blocking initial `/api/metrics` responses in both Desktop App (`sidecars/panel/main.mjs`) and standalone IDE (`ide/main.mjs`): bound foreground polling waits to `350ms` (`maxWaitMs`) so live context window, five-hour/weekly quotas, TPS, and cache hit rate appear immediately while historical indexing completes in the background and warms the summary cache.
- Fix Windows shortcut injection failing when shortcut paths contain Chinese or other non-ASCII characters (e.g. `Antigravity (代理).lnk`, Chinese usernames, or redirected `桌面` folders) under CP936/GBK OEM codepages: escape PowerShell stdin JSON payloads as pure ASCII `\uXXXX` (`toAsciiJson`) and explicitly configure UTF-8 input/output encoding in both `compat/launch-config.mjs` and `compat/launch_config.py` (#14).

## 0.9.12 — 2026-11-21

- Eliminate out-of-memory crashes on large conversation histories with a permanent O(1)-heap usage index (`sidecars/panel/usage-index.mjs`, `sidecars/panel/usage.mjs`, `sidecars/panel/usage-disk-worker.mjs`): replace full-history in-memory deduplication (`seen = new Map()`) and per-update temporary DB rebuilds with a persistent incremental SQLite index (`.usage-index-v1.sqlite`, bounded 8 MiB page cache, self-healing on corruption, atomic streaming for >1 MiB legacy JSON), add LRU caps to `MetricsStore.sessions` (`maxCachedSessions = 32`) and `TrajectoryReader` inactive caches (`4 MiB` / 4 entries), add 128 MiB heap soft-watermark backfill backpressure, and remove the brittle `--max-old-space-size=192` crash cap from `sidecars/panel/sidecar.json` and `ide/extension.cjs`.
- Merge thinking/effort tiers of the same model across the Token Usage dashboard (`compat/usage-ui.cjs`) — legend, stacked bar chart, tooltips, and breakdown table — using a strict tier allowlist (`XHigh` / `Extra High` / `High` / `Medium` / `Low` / `Minimal` / `Thinking` / `Max` / `Tiered` / `-n`, normalizing `claude-sonnet-4-6` ↔ `Claude Sonnet 4.6`) while preserving distinct roles/variants (`Orchestrator (...)`, `Gemini 4 Hydrogen (Orchestrator)`, `Mini`, `Flash` vs `Pro`) and untouched disk ledgers; hovering a multi-tier breakdown row shows a lightweight per-tier share breakdown tooltip (#13).
- Eliminate quota-window usage row flicker and context-card layout jumps (`sidecars/panel/usage.mjs`, `compat/inline-widget.cjs`, `sidecars/panel/app.js`): exclude idle (`remaining >= 1`) quota groups' sliding `resetAt` timestamps from cache signatures, keep per-window fallback cache entries across transient refreshes, and retain same-account/same-cycle window usage in the UI until fresh figures settle.
- Resolve Windows redirected Desktop and Start Menu Programs paths via Win32 Known Folder / Shell Folders APIs and `OneDrive*\Desktop` in both `compat/launch_config.py` and `compat/launch-config.mjs` so moved Desktop shortcuts are discovered and injected cleanly (#9).

## 0.9.11 — 2026-11-21

- Adapt **Antigravity Desktop 2.34.0+**, where `language_server` no longer exposes `--csrf_token` on the process command line and enforces scoped sidecar tokens: fall back to the host-injected `ANTIGRAVITY_CSRF_TOKEN` (and PID-verified loopback HTTP `ANTIGRAVITY_LS_ADDRESS` when logs are unavailable) in `AntigravityClient` and `IdeClient`, restoring live context window, five-hour/weekly quotas, TPS, and cache hit collection.
- Distinguish verified sidecar endpoints with single-RPC HTTP `403` restrictions (`RPC_RESTRICTED`) from genuine credential/socket loss so restricted procedures neither invalidate healthy endpoints nor loop process scans, and localize HTTP `403` restriction messages across English, Simplified Chinese, and Traditional Chinese.
- Add exact 2.34.0 `transcript.jsonl` token-count extraction (`TranscriptReader.readMetrics`) as a read-only fallback when trajectory RPCs are restricted (`403`) without retained prompt/reply text, and classify `Neon` model labels into the `gemini` quota family in `usage.mjs` and `compat/i18n.cjs`.

## 0.9.10 — 2026-11-20

- Show conversation compaction counts (`🗜`) in the inline context card, native sidecar panel, and chip/tab tooltips when `transcriptStats.compactionMarkers > 0`, localized across English, Simplified Chinese, and Traditional Chinese (#4, #7).
- Add `>= 75%` warning and `>= 90%` danger colors for the inline context ring and context progress bar against host-reported `maxContextTokens`, fix `localize()` so it skips dynamic `[data-card]` chip titles during polling, and dispose `speedStyle` on sidecar `pagehide` (#4, #7).
- Support Windows proxy shortcuts targeting `AntigravityLauncher.exe` (such as `yuaotian/antigravity-proxy`'s `Antigravity (代理).lnk`, `Antigravity (Proxy).lnk`, and `Antigravity (Прокси).lnk`) in both `compat/launch-config.mjs` and `compat/launch_config.py`, while continuing to exclude IDE shortcuts (#3, #6).

## 0.9.9 — 2026-11-20

- Eliminate redundant idle Windows `powershell.exe` / WMI process rescans across both the Desktop App (`AntigravityClient`) and standalone IDE (`IdeClient`): after the 15s discovery lease expires, verify the cached server's PID liveness (`isProcessAlive`) and loopback port reachability (`probeLoopbackPort`) first and renew the lease directly, only running a full process scan if the backend exited, closed its port, rejected credentials, or a forced refresh was requested.
- Sanitize process-discovery command timeouts, failures, and malformed JSON (`discoveryCommandError`) across Windows and macOS so raw `Command failed: powershell.exe ...` command lines are never leaked to the UI, and apply the same error-whitelist fallback in Simplified Chinese (`zh-CN`) as in English and Traditional Chinese (`compat/i18n.cjs`).
- Deduplicate connection/quota errors in the inline context card (`compat/inline-widget.cjs`): render global errors once in a dedicated `#quota-error` notice below the quota windows instead of repeating them inside both the 5-hour and weekly quota sections.

## 0.9.8 — 2026-11-19

- Completely remove the Neon (氖龙) plush mascot Easter egg code, embedded WebP assets, and toggles from the standard release (`antigrative-dashboard-0.9.8.zip` and `antigrative-dashboard-ide-0.9.8.vsix`), keeping default downloads and in-app updates clean and lightweight while preserving all v0.9.6 macOS launcher ergonomics and v0.9.5 memory/backfill optimizations. Users who want the Neon Easter Egg can continue using the dedicated `v0.9.7` release.

## 0.9.7 — 2026-11-19

- Add the **Neon (氖龙) interactive plush mascot Easter egg** in `compat/inline-widget.cjs`: when switching to a Neon model (e.g. `Orchestrator (Neon)`, `Gemini 4 Neon`), a compact baked two-frame WebP plushie (`~10.8 KB` total, zero external network assets) peeks out from the top-right border of the composer card inside an isolated Shadow DOM stage with zero host style mutations.
- Support tactile micro-interactions without interfering with chat controls: custom frosted `✦ 氖龙` hover speech bubble (replacing native tooltips), press-and-rub **headpat squish & damped spring jelly wobble**, quick-click toggle between sitting out and tucked-in peeking (persisted in `localStorage`), proximity curiosity head-tilt, rhythmic typing companion micro-nods, natural idle blinking, and dark-mode neon violet rim lighting.
- Keep scrolling and host UI unobstructed: ignore normal scrolling chat links/buttons inside message scrollers while still automatically hiding for genuine floating/fixed overlays, narrow cards (`< 320px`), subagent panes, or open Usage Dashboard modals, and cleanly tear down on `park()` / `dispose()`.

## 0.9.6 — 2026-11-19

- Add managed macOS launcher wrapper support for **Antigravity Desktop 2.33.0+**: `manage.py install` and the active sidecar runtime now create and self-heal `~/Applications/Antigravity (Dashboard).app` (preserving the signed `/Applications/Antigravity.app` bundle untouched, copying its icon, setting `LSUIElement`, and prompting to quit & relaunch if Antigravity is already running without remote debugging) so macOS users can launch from Spotlight or Dock without running terminal commands; `uninstall` and `--panel-only` cleanly remove only dashboard-managed wrappers.
- Enhance `manage.py launch` (and add a standalone installed helper at `~/.gemini/config/plugins/antigravity-pulse/compat/launch_config.py launch`): detect running macOS instances without an active `DevToolsActivePort` to avoid silent single-instance no-ops, add `--restart` to gracefully quit via AppleScript before relaunching, prefer `/usr/bin/open -a` for `.app` bundles, and automatically reuse saved `appResources` / `profile` settings in `launch` and `status`.

## 0.9.5 — 2026-11-18

- Switch historical Token usage backfill (`DesktopUsage` / `TrajectoryReader.readUsage`) to a metadata-only RPC channel (`GetCascadeTrajectoryGeneratorMetadata` with `includeMessages: false`), avoiding full `GetCascadeTrajectorySteps` (`verbosity: 3`) deserialization into host `language_server` memory and keeping foreground 8 MiB caches untouched (reading only bounded `[minStep..maxStep]` step slices on demand when `chatStartMetadata.createdAt` is absent). Skip unlisted orphan `brain/<id>` directories, mark settled (`>= 60s`) 0-request `.db` conversations as `complete` instead of retrying, pace slices (`1500ms` budget, up to `8` candidates/slice, `80ms` inter-item pause, `1200ms` continuation delay), and coalesce/throttle `UsageLedger.summary()` JSON scans during active sync.
- Reduce idle and startup memory footprint across the App sidecar and standalone IDE: cap collector main-process V8 old-space heap (`--max-old-space-size=192` in `sidecars/panel/sidecar.json` and `ide/extension.cjs`), share `GetAllCascadeTrajectories` summary caches between `Store` and `TrajectoryReader` with adaptive settled TTLs (`12s–15s` idle vs `1.8s` active) rather than re-fetching full trajectory lists every `2.2s` poll, renew healthy HTTP 200 discovery leases without `15s` `ps`/`lsof` respawns, bound `language_server.log` discovery reads to `256 KiB` backward tail chunks (`readLogTail`), and extract bundled SDK files via `2 MiB` chunked binary scans (`extractBundledSdkFromFile`) instead of reading full 150–200 MB host binaries into memory.

## 0.9.4 — 2026-11-18

- Harden `sidecars/panel/tests/ui-browser.test.mjs` against parallel Windows CI timeouts and orphan-browser hangs: guarantee headless Chromium/Edge child-process and `stderr` pipe cleanup when `launchBrowser` fails, raise the test `CdpConnection` timeout (`5s` → `30s`), relax 16-model stress render wait (`8s` → `20s`), and measure optimistic scope-switch latency in-page (`performance.now()`) rather than Node↔Edge WebSocket IPC wall time.
- Retain all **v0.9.2** Antigravity Desktop **2.33.0+** launch entry-point configuration, self-healing, `manage.py launch`, and `debug-port-disabled` diagnostics unchanged, and leave the `v0.9.2` and `v0.9.3` Git tags intact.

## 0.9.3 — 2026-11-18

- Stabilize Windows CI and Release verification gates on saturated `windows-latest` runners so the Antigravity Desktop **2.33.0+** adaptation publishes cleanly: replace the 30ms fixed sleep after `ingestLive` in `usage.test.mjs` with deterministic write-queue draining, raise the parallel-suite per-test timeout in `delegated-usage.test.mjs` (`5s` → `30s`, `bounded` `2s` → `10s`), and pre-warm cold-VM PowerShell `NetTCPIP` CIM providers in `tools/check-windows-discovery.mjs` while keeping production `8s` runtime discovery timeouts unchanged.
- Retain all **v0.9.2** Antigravity Desktop **2.33.0+** launch entry-point configuration, self-healing, `manage.py launch`, and `debug-port-disabled` diagnostics unchanged, and leave the `v0.9.2` Git tag intact.

## 0.9.2 — 2026-11-18

- Adapt Antigravity Desktop **2.33.0+**, where Electron no longer opens `--remote-debugging-port` by default and clears `DevToolsActivePort` unless launched with `--remote-debugging-port`.
- Automatically configure user-owned Antigravity Desktop launch entry points (`--remote-debugging-port=0 --remote-debugging-address=127.0.0.1` on Windows `.lnk` shortcuts and Linux `~/.local/share/applications/antigravity.desktop`) during `manage.py install` without modifying `resources/app.asar`, and cleanly roll back dashboard-managed flags on `uninstall` or `--panel-only`.
- Add `python[3] manage.py launch` across Windows, Linux and macOS to launch Antigravity Desktop with the required loopback CDP flags, and self-heal overwritten launch entry points from the active sidecar runtime (including after host auto-updates or in-app plugin updates).
- Surface structured `debug-port-disabled` diagnostics (`reason`, `hostVersion`, `launchConfigured`) in `integration-state.json`, `manage.py status`, and localized English / Simplified Chinese / Traditional Chinese side-panel notices.

## 0.9.1 — 2026-11-17

- Move the project's maintenance, release downloads and App update checks to `ATtacK030130/antigrative-dashboard`, while preserving the IDE extension identity (`you-should-know-me.antigrative-dashboard-ide`) and existing user data directories. Existing installations through `v0.8.20` should be updated manually once from the new repository; later App update checks use `ATtacK030130/antigrative-dashboard`.
- Add switchable **Pixel cat** (`cat`) and **Minimal** (`minimal`) speed card styles (`speedStyle` preference), featuring an animated stride-synced speed trail, peak speed readout and localized toggle across English, Simplified Chinese and Traditional Chinese.
- Add quota pace outlook badges (`Comfortable` / `Tight` / `Runs out early`), hatched linear depletion forecasts on five-hour and weekly quota bars, and active quota-window observed token volumes with proportional full-window reference estimates.
- Add `All local` / `Current account` scope switching (`usageScope` preference) in Token usage across desktop App and standalone IDE, aggregating across local accounts and unauthenticated sessions in `usage-v1`, alongside decoupled per-conversation persistence (`history-v1/conversations/<id>.json` with fallback).
- Synchronize inline widget, sidecar panel and IDE typography with Antigravity Appearance font settings (`--pulse-font`, `--pulse-font-mono`) via live host CSS variables and sanitized `config.json` fallbacks, invalidating density probes on font changes.
- Verify against Antigravity desktop App **2.32.2** host resources and embedded SDK, plus end-to-end Chromium CDP UI regressions (`ui-browser.test.mjs`) and Node/IDE/Python test suites.

## 0.8.20 — 2026-11-02

- Fix missing dashboard controls in standalone Antigravity IDE 2.6.0: discover the native Agent Webview and its cross-process conversation frame before mounting the shared widget. Keep the legacy workbench adapter for IDE 2.5.5.
- Identify the new IDE-owned `agy --hub` HTTP port from its explicit flag and the selected process's live listeners. Ignore stale legacy log ports for the hub while preserving legacy discovery and Windows TUN fallback.
- Restrict the nested bridge to the validated Agent pane, official wrapper and exact child frame; revoke access on navigation or teardown and discard late responses. Do not expose credentials or conversation text.
- Cover Webview identity, unrelated extensions, frame replacement, request cancellation, IDE port ownership, legacy layouts, and package contents in automated tests. The user verified a real IDE 2.6.0 conversation on Windows; Linux/macOS signed-in IDE GUI verification remains outstanding.

## 0.8.19 — 2026-11-02

- Fix extra warning and collection-progress icons appearing when an auxiliary pane narrows the composer. Correct the Shadow DOM state selectors and remove the compact rule that forced hidden SVGs to display; each control keeps one visible glyph in normal, empty, limited and processing states.
- Keep the compact cache icon centered in its 24px button and inset its keyboard focus outline to avoid clipping. Existing popup positioning stays anchored to the correct button.
- Add 48 browser geometry/state cases across English, Simplified/Traditional Chinese, dark/light themes and compact/full transitions, including popup anchoring and animation-copy cleanup. The regression reproduces against the v0.8.18 widget; it predates the Argon changes.

## 0.8.18 — 2026-11-01

- Add dedicated Argon weekly-quota presentation across App, IDE and CLI using the returned `gemini-argon-wtu-weekly` bucket. Weekly-only groups omit the five-hour panel; zero remains exhausted. Accounts without a dedicated Argon group retain the returned shared Gemini group and its original label/windows.
- Keep all three known CLI quota families visible when Argon is returned. Preserve quota colors, terminal bounds and the existing cache calculation; add `--preview-argon` for a synthetic contract preview.
- Parse both flat and nested remaining-quota values without treating missing/null values as zero, preserve flat-list bucket families, and use the host's `forceRefresh` request field only for explicit quota refreshes.

- Adapt [PR #28](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/pull/28) by HumanMus1c: support explicit blank Windows socket states only after validating ownership/address fields and confirming the expected loopback target accepts a TCP connection. Missing state fields stay rejected; probes carry no payload, cover at most four targets, and share a 1.5-second budget.
- Use shared quota presentation rules in the App, IDE and side panel to distinguish Gemini (Argon), including opaque bucket IDs. Keep manual selections; missing model-specific quota stays unavailable. Refresh option labels when host names change without changing IDs.
- Show the installed plugin version in the side-panel header from its manifest. Invalid manifests omit the badge; narrow panels hide it while retaining the version in the title tooltip. A manifest-only version change invalidates panel asset URLs.
- Add real loopback positive/negative discovery checks, IDE ownership regressions, behavioral quota tests and browser checks for model switching, missing groups, renamed groups, manual selection, header sizing and themes.

## 0.8.17 — 2026-11-01

- Fix [#27](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/27): reject Windows TUN fake-IP `LISTENING` rows and recover PID-owned local listeners reported with nonstandard `State: 0`. Revalidate local/remote addresses, ports and state; do not accept `Bound`, `Closed`, unrelated processes or log-only credentials.
- Share bounded Windows socket discovery between the App and IDE. Supplement a missing current HTTP/CDP port even when another listener or a reused historical port exists. Preserve native fast-path discovery, one batched fallback, timeout/output limits, concurrent-request coalescing and retry backoff.
- When default App log locations coexist, prefer the most recently modified readable log for port hints; a stale profile log no longer masks a newer native log. Explicit log overrides remain authoritative and all ports still require live PID ownership.
- Add synthetic TUN, partial socket-table, ownership and reconnect regressions. Verify native Windows netstat/CIM discovery in a separate CI/release step with unchanged production timeouts.

## 0.8.16 — 2026-10-31

- Fix [#26](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/26): support Antigravity IDE 2.6.0's `agy --hub` backend while retaining the 2.5.5 language-server path. Renderer attachment no longer waits for metrics discovery, so temporary backend failures keep the composer controls mounted and return offline metrics.
- Bound process lineage and renderer-port ownership checks, reject ordinary `agy`, LSP and ambiguous multi-instance matches, and add Windows/POSIX discovery and mount regressions.

## 0.8.15 — 2026-10-30

- Automatically complete selected oversized conversations in a bounded disk-backed worker, retain foreground responsiveness, and publish verified statistics on the normal poll. Stream individual projected records, preserve exact deduplication/rate rules, and merge large usage ledgers off the foreground thread.

- Distinguish collection-budget failures from empty conversations (Issue #25), retain and label last complete statistics, and expose bounded diagnostics on demand. Add budget-failure retry backoff without stopping account quota refresh.

## 0.8.14 — 2026-10-30

- Fix [#24](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/24): resolve a sidebar subagent from its local conversation area and composer instead of falling back to the main page's conversation. Focus changes refresh the selected agent promptly; unavailable or ambiguous local identities do not borrow the parent's statistics.
- Keep inline requests with unresolved conversation identity quota-only, avoiding unnecessary reads of the latest conversation. Standalone panel selection and account-wide quotas retain their existing behavior.

## 0.8.13 — 2026-10-30

- Fix [#23](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/23): support relocated user directories such as a Windows `.gemini` junction, including the physical module path supplied by Node. Bind install and recovery operations to validated physical directories while continuing to reject linked plugin roots and runtime entries.
- Distinguish local installation-path failures from package verification in English, Simplified Chinese and Traditional Chinese. Expired update plans request a fresh check, and an uncertain worker result no longer claims the previous version was retained.
- Keep update backups outside the installed runtime when an older sidecar stores its data there, preventing recursive self-copy. Preserve private records and reject transaction/backup overlap or changed directory identities.
- Add real process upgrade regressions for logical junction paths, physical paths and legacy runtime-local data to the cross-platform update gate.
- Refresh the official desktop resource check to Antigravity 2.28.2. This does not establish signed-in GUI acceptance for all platforms or reproduce the separate report of a missing widget.
- Existing updaters that reject a junction before downloading need a one-time manual install of this release. Keep the junction, settings and statistics, then fully restart the App.

## 0.8.12 — 2026-10-29

- Fix [#22](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/22): consume a stable, bounded history-import queue across slices so deleted, temporarily unlisted or evicted candidates cannot cause an endless 250 ms continuation loop. Retain failed imports for retry and preserve saved usage.
- Apply the explicit `usageSync` gate to standalone IDE metrics as well as App metrics. Normal polling, card refreshes and expired-quota refreshes do not request historical backfill.
- Use a synchronous cached ownership boolean in collection guards, with asynchronous verification at runtime boundaries. Stop accepting old collector results after detected takeover, and remove settings-file reads from per-page ownership checks.
- Bound checkpoint persistence and save it once per slice instead of rewriting the full journal after every conversation. Retain an oversized legacy checkpoint for recovery while rebuilding bounded metadata; usage records remain intact.
- Cancel queued statistics/history writes when their owning collector or account is superseded, retain unsigned-history retry counts across restarts, and prevent a concurrent import from caching stale totals under a newer ledger revision.
- Request historical synchronization only when **View token usage** is opened or its top-right **Refresh usage** action is clicked. A full import consumes a finite candidate snapshot; new top-level conversations wait for the next pass, and resource limits retain partial coverage rather than implying completeness.
- Preserve settings, recorded usage and per-conversation statistics during App/IDE upgrades. Retain oversized legacy checkpoint metadata as a recovery file while rebuilding bounded checkpoints; no usage ledger is deleted.

## 0.8.11 — 2026-10-29

- Bound historical usage imports: normal refresh processes at most 25 prioritized conversations and reports partial coverage instead of scanning a 1000+ history library continuously.
- Keep full historical import behind an explicit refresh, with bounded slices, a 15-second pass budget, resumable continuation, capped maps and a 30-second local discovery cache.
- Apply persistent exponential retry backoff to every candidate, including delegated IDs without a local signature. Repeated trajectory pages and excessive page counts stop immediately.
- Keep the current conversation and recent running conversations responsive while historical import runs in the background. Existing ledgers and settings remain unchanged.
- Publish App/CLI ZIP, standalone IDE VSIX and SHA-256 files for the normal v0.8.11 update path.

## 0.8.10 — 2026-10-28

- Promote the accepted v0.8.9 widget-lifecycle and updater fixes to a normal versioned release so App users can discover it through Check for updates.
- Prevent disposed widgets from remounting after delayed preference/layout callbacks; remove identifiable orphan strips while preserving native controls and saved data.
- Include Windows stable-directory update transactions, Python discovery and network/error handling from the previous patch. Existing updaters that already fail installation can still require a one-time manual repair.
- Publish matching App/CLI ZIP, standalone IDE VSIX and SHA-256 files. Fully quit/reopen the host once after installation to clear listeners already running from old code. Retain the v0.8.9 tag and release.

## 0.8.9 patch — 2026-10-28

- Fix disposed widgets remounting after delayed preference reads, reproducing duplicate offline icons beside the live strip after an Antigravity App 2.28.0 update.
- Guard preference completion, scheduled layout and mounting after disposal. Clean up only identifiable orphan plugin strips while preserving native controls.
- Add four browser lifecycle regressions to the shared UI gate: delayed reads, repeated replacement, absent/returning composers and orphan recovery. Check active language/metrics, context/cache cards, usage entry and native hit targets.
- Refresh existing v0.8.9 packages without changing the version or original tag. Reinstall the refreshed package and fully quit/reopen the host once to clear callbacks from old code; settings and statistics are retained.

## 0.8.9 patch — 2026-10-27

- Fix [#21](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/21): the Windows parent command launcher can retain a runtime-directory handle after Node relocates. Keep directory identities stable and atomically replace verified public files on Windows; launch Node/Python from a stable directory. Retain durable backup, crash recovery and private data, and reject linked recovery paths before any file mutation.
- Probe Python 3.10+ before running a worker. Unusable Windows Store aliases and old interpreters can fall back to `py -3` or `python3`; an installation that has started is never retried automatically with another interpreter.
- Preserve Windows static system proxies when the environment contains only `NO_PROXY`, retain explicit protocol overrides, and share a bounded check budget across the API and official-page fallback. Keep certificate and hostname verification enabled.
- Show localized, predefined failure reasons for locked/unwritable files, Python, timeouts, DNS, certificates, proxies and HTTP/connection errors. Do not expose raw exception text, paths or proxy credentials.
- Add real Node/Python subprocess regressions for the host's working directory to Verify/Release gates. Refresh the existing v0.8.9 packages and SHA-256 assets without changing the version or original Git tag. Existing v0.8.9 users and affected older updaters should install the refreshed ZIP manually once and completely reopen the App.

## 0.8.9 — 2026-10-24

- Address [#20](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/20): include delegated subagent Token/cache usage in the selected task's summary, with current-agent and subagent contribution rows. Selecting a child shows its own subtree; TPS, timing, steps, sampled model, context and account quotas retain their original scopes.
- Discover descendants through structured parent/root metadata and legacy/modern `invokeSubagent` result IDs. Exclude ordinary forks and discard embedded messages, prompts and tool-result text through the streaming projection.
- Collect children asynchronously using bounded pagination, request/conversation deduplication, account/backend/ownership checks, retry backoff and manual refresh. Resume unread children first after a bounded pass; preserve coherent known totals during incomplete responses and restarts.
- Ingest each conversation independently into the daily/monthly ledger. Backfill unlisted descendants across batches and recheck older checkpoints once, without adding task totals as a second parent request.
- Cover App, standalone IDE and side panel in English, Simplified Chinese and Traditional Chinese. Single-agent tasks do not initiate child RPCs. See [accounting and limits](docs/USAGE.md#delegated-tasks-boost--teamwork--subagents).

## 0.8.8 — 2026-10-21

- Settle malformed projected-statistics RPC failures directly before closing transport, avoiding an unresolved request when a completed request emits no further error. Add a deterministic regression and bounded fixture/test cleanup.
- Integrate [#18](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/pull/18), with thanks to @Lorin1470: add Traditional Chinese localization across App, IDE, side panel, Token usage, onboarding, update feedback and CLI (`--language zh-TW`).
- Provide explicit English / 简体中文 / 繁體中文 choices, retaining the context footer location and using a keyboard-accessible menu in the panel and usage window. Preserve the bilingual discovery flow, English default and existing selections.
- Persist Traditional Chinese across fresh renderers/backends and independent guide writes. Correct missing-key/error fallback and avoid redundant guide writes during polling.
- Keep UTC+8 accounting boundaries, recorded usage, annual heatmaps, model charts and responsive/theme behavior unchanged. Extend locale, persistence, CLI shell/width, Trusted Types, keyboard, sandbox and narrow-layout regression coverage.

## 0.8.7 patch — 2026-10-15

- Show measured download bytes and percentage in App updates. Use animated phase feedback for checking, verification, extraction, backup and installation; settle smoothly on completion and follow the host theme. A completed check does not animate backwards into a new download, and only the glyph rotates inside its stable icon surface.
- Keep optional worker progress separate from the verified final result. Bound/allowlist progress events, prevent backwards byte counts and keep unavailable progress consumers from failing an installation.
- Reuse verified disk/host checkpoints for settled histories after collector restarts, displaying saved totals while background checks run. Treat the first temporary read failure as synchronization/retry status. Repeated unresolved reads, unreadable ledgers, missing Token components and persistence failures retain coverage warnings.
- Refresh the existing v0.8.7 App/CLI ZIP, IDE VSIX and SHA-256 assets. Version numbers remain 0.8.7; same-version updates require manual reinstall. The original Git tag/source archive is retained; the refreshed release notes identify the patch source commit.

## 0.8.7 — 2026-10-15

- Integrate [#17](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/pull/17): discover historical IDs independently from the App/IDE conversation and brain directories, then read usage from the authenticated local API. Host directories and ledgers remain separate; custom IDE storage does not disable discovery.
- Repair prior partial imports using the shared paginated statistics reader, with existing memory/deadline/revision checks. Persist hashed per-account source signatures and completion/retry checkpoints, retry failed archives with backoff, retain queued manual full refreshes and yield short background batches. Installation no longer starts a separate ledger writer; previous statistics/preferences remain intact.
- Accept official SidecarApp SDKs without the optional `close` prototype method while still checking required exports and loopback binding.
- Eliminate long-chat usage-window open/close stalls caused by native whole-document modal inertness changes. Keep a top-layer dialog, backdrop, Escape, nested year menus, keyboard focus containment/return and composer-replacement recovery. Add a synthetic 20,000-element regression.
- Adopt only the manual App update feature proposed in [#16](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/pull/16). Entry: context details → bottom-right **⋯ → Check for updates**. Checks run only after a click; IDE/CLI and the host application are not update targets.
- Harden updates with exact official asset/version/path identity, required SHA-256 and download size, bounded extraction, link/duplicate-path rejection, coalesced concurrent actions, OS-backed lifecycle locking, durable backup/journals and independent interrupted-update recovery. Slow checks poll asynchronously; a narrowly scoped TLS 1.2 retry retains certificate/hostname validation.
- Preserve the annual heatmap, current model charts and compact controls. The hourly chart, cost estimation, component filters and unrelated layout changes in #16 are not included. CLI behavior is unchanged.
- Publish App/CLI ZIP and IDE VSIX with SHA-256 files. Windows local acceptance and synthetic/browser tests do not establish macOS/Linux signed-in GUI acceptance, future-release startup, physical power-loss or damaged-media recovery. See [usage](docs/USAGE.md) and [update boundaries](docs/UPDATES.md).

## 0.8.6 — refreshed packages 2026-10-15 (initial release 2026-10-14)

- Fix [#12](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/12): count readable uncached input, cache reads/writes and output independently of cache-rate eligibility. Keep conservative coverage, valid zero-input semantics, safe sums and restart recovery without deleting saved usage.
- Simplify Token/cache cards and the inline strip: remove repeated inequality prefixes, calculation prose and coverage-count paragraphs while retaining measured values and unavailable-value dashes. Detailed limits remain in the README.
- Simplify context cards: keep host occupancy, used/total tokens, sampled model, shared quotas/reset times and bottom language controls. Remove duplicate capacity references, unknown compaction fields and logged-text diagnostic UI. Provider references never replace the host denominator.
- Include reviewed #13 IDE process ownership and validated SDK compatibility, #14 context semantics, and #15 bounded optional transcript collection/rewind identity. Transcript diagnostics remain numeric backend data; unsupported compaction/image event cases have synthetic coverage only.
- Preserve the annual activity heatmap, existing model charts, responsive composer controls, statistics/preferences and CLI accounting. The withdrawn hourly drilldown and calendar selection highlight are not included.
- Rebuild the App/CLI ZIP, IDE VSIX and matching SHA-256 files under the existing v0.8.6 release. Align its tag/source archives with the checked build snapshot. The original version number is unchanged; local-only updater/backfill work under review is excluded.

## 0.8.5 — 2026-10-13

- Replace whole-trajectory polling with independent offset reads for steps and generator metadata (`includeMessages: false`), using summaries, cached immutable prefixes and revalidated mutable tails. Incrementally validate/project returned JSON without retaining prompts, attachments or tool output. Preserve tool-only classification rather than substituting reduced verbosity that loses tool-call markers.
- Remove the provisional 512 MiB whole-response cap for statistical streams. Use an 8 MiB projected-statistics/cache budget, bounded parsing and timeouts; ordinary/error responses remain separately bounded. Local synthetic 0/40/640 MiB and 1K/8K/16K/32K-record experiments underpin the budget and document its limits in [long-conversation collection](docs/LONG_CONVERSATIONS.md).
- Preserve offsets, request deduplication, usage identities and rate/cache/context values; invalidate caches on rewinds, settled edits, account/endpoint changes and manual refresh. Periodically recheck idle tails; failed pages cannot replace complete cached revisions. Real Windows metadata/usage parity and synthetic large-page regressions pass; the reporting user's exact conversation remains untested.

## 0.8.4 — 2026-10-13

- Redesign the App side panel as a persistent dashboard: three metric cards also select detail tabs, compact quota summaries stay visible, the default speed details remain open, and long details scroll within a fixed frame. Pointer departure no longer hides selected information; arrow/Home/End keyboard selection is supported. Shared metrics, preference storage and theme adaptation are retained.
- Version panel scripts and styles together from a content hash and serve uncached resources; align the hosted iframe background with its derived theme despite the SDK's inline body background. Prevent mixing new HTML with cached older code/styles during plugin updates.

- Address [#11](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/11): serve the sidecar panel as a self-contained classic script instead of loading ESM dependencies from plugin://. Defer the entry script, wait for DOM readiness, guard missing widgets and prevent duplicate initialization. Both the SDK and standalone preview use the same bundle generator.
- Add one asynchronous, hidden and time-bounded PID-filtered Get-NetTCPConnection fallback when Windows netstat has no listener for a candidate or fails. Recognize localized listening states and try the Windows .gemini log location as a fallback, retaining process/port ownership validation and explicit log overrides.
- Add Chromium checks for ordinary and early classic-script loading, opaque sandboxed iframe execution, metrics/cache/context/quota display, language/manual refresh, automatic recovery and duplicate scripts. Windows signed-in plugin:// verification reproduces the old uninitialized module panel and confirms the restarted classic/deferred panel, matching inline metrics, language switching and manual refresh. The reporting user's machine remains a separate acceptance scope.

## 0.8.3 — 2026-10-12

- Separate App RPC/application failures from endpoint loss. Missing historical trajectories, HTTP 4xx/5xx other than credential failures, and malformed responses no longer trigger process discovery. Coalesce concurrent discovery and back off failed cold starts from 3 seconds to a maximum of 30 seconds; transport/credential failures still recover automatically with bounded scans.
- Restore the data binding subscription after Runtime domain resynchronization and release abandoned bridge requests without disabling the widget. The v0.8.2 candidate was blocked by CI before package publication; the completed fix ships in v0.8.3.
- Track top-frame navigation and default execution contexts, including reversed event ordering. If hooks exist without a trusted main context, resynchronize Runtime events on the same socket. Navigation exceptions remove the failed session's preload before reconnecting. Keep remote/iframe contexts excluded.
- Add local HTTP regressions for history errors, cold-start/auth cooldown and backend restarts, plus real Chromium/CDP delayed-composer and interrupted-navigation coverage. The reporting user's exact environment and failure remain unverified; these tests do not establish the cause of every cold-start failure.

- Isolate pending-hover cancellation from fresh pointer entry in the composer-remount browser regression; retain the cold-hover and auto-dismiss assertions.

## 0.8.1 — 2026-10-12

- Address [#9](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/9) in the App runtime adapter: retain the widget during send/stop/cancel transitions, discover static Teamwork badges without title/span assumptions, and scope visible editors/model controls to their nearest composer owner. Ignore hidden/inert and deeper nested editors; reject ambiguous anchors.
- Recreate the usage controller after a closed-dialog composer teardown, rather than reattaching a strip whose dialog was already disposed. Invalidate pending requests from that mount. Context language choices update usage-entry labels immediately and keep the usage dialog localized. Desktop/IDE browser regressions cover temporary missing composers; English/Chinese Teamwork fixtures cover main/subagent return navigation and clickable localized usage windows after remount.
- Follow the active composer's nearest `data-cascade-id` when nested navigation leaves the route unchanged. Invalid explicit IDs clear conversation statistics rather than inheriting the parent route; late responses remain isolated. Add English/Chinese production-browser regressions for six nesting levels, working controls, DOM-only navigation and ambiguity. Windows signed-in three-level delegation checks cover independent metrics, return navigation and a generating-state screenshot. That host changes the route and renders one composer, so six-level DOM and unchanged-route coverage remain browser fixtures. User acceptance and Linux/macOS GUI checks remain open.
- Prioritize current-request cache-read percentage in the CLI status line, with read tokens as secondary text. Narrow terminals retain context/cache percentages before bars, read counts and state. Keep unknown counter semantics unavailable and expose the reason in allowlisted JSON.
- Calculate percentages only for empirically tested CLI/model counter scopes with zero cache writes; explicitly zero reads with valid nonempty input show 0%. Do not use output, cumulative totals, another request's percentage or desktop history.
- Enable nonzero Gemini 3.8 Flash (High) cache percentages on CLI 1.3.3 after diagnosing a real current-request snapshot with reads greater than input. Earlier previews omitted this model even when reads were available; short artificial Gemini tests returning zero do not establish nonzero-cache support by themselves.
- Do not report busy zero-cache snapshots as completed 0% hits. Thinking/working/tool/initializing with zero reads display `Cache --` without `0 read`; available nonzero reads remain usable while busy, and idle valid zero reads still show 0%. No percentage is borrowed from previous requests. Windows and Linux CLI regressions cover both languages and separate status-line processes.

## 0.8.0 — 2026-10-11

- Make English/Chinese agent installation prompts detect the host and require target confirmation before downloads/configuration changes. Distinguish App, CLI and standalone IDE; the shared ZIP does not mean the App installer should run for CLI users.
- Add local Token usage to the desktop App and standalone IDE: daily/weekly contribution grids, day/week/month model stacks, model filtering, full-count tooltips/tables, and a compact two-column Today / This month cache-card entry. Theme-driven model colors follow custom accent/background changes.
- Keep the usage frame stable across month changes, empty data, missing snapshots, account switches and composer replacement. Use a themed year menu and aligned controls; manual refresh queues behind polling and completes a visible rotation.
- Explain local history import, UTC+8 date boundaries, coverage/billing limits and storage on first opening. Persist acknowledgment independently of language; save failures stay visible and retryable. Local replay controls are excluded from packaged collectors.
- Address [#8](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/8): pair response tokens with their own stream durations, quarantine inconsistent token/retry/duplicate scopes and suspicious brief tool-only windows, and use a same-model median/MAD baseline for short outliers. Do not cap sustained high throughput or invent generation time. Token/cache/context counts remain available.
- Recalculate legacy saved TPS from complete trajectories, retaining other statistics and protecting full coverage from partial backend responses. An unreliable latest request stays unavailable rather than borrowing an older rate.
- Fix hover cards staying open after closing usage: pointer-restored focus no longer reopens or pins a card; keyboard focus and Escape return remain supported. Desktop/IDE regressions cover the full return-and-hover flow.
- Retain usage in a separate account-scoped `usage-v1` ledger, deduplicated by hashed request identity. No prompts, replies or credentials are stored. Available local history is backfilled; deleting chats does not erase already recorded consumption. Desktop and IDE ledgers stay separate; CLI behavior is unchanged.
- Refresh English/Chinese illustrations from the current production renderer and add activity/model-chart previews. Add usage-window/onboarding coverage to the Windows/Linux/macOS CI and release gates. Signed-in Linux/macOS GUI acceptance remains outstanding.

## 0.7.0 — 2026-10-11

- Add a dedicated VSIX adapter for Google's standalone Antigravity IDE. Keep host-specific DOM/conversation discovery separate from the shared renderer; narrow panes show three icons, wide panes expose values, and native controls retain their space.
- Bind each input to its actual conversation and the IDE main language server, excluding desktop/autocomplete/other-profile sources. New or unrecognized conversations do not inherit another chat's samples.
- Prefer response/message IDs when deduplicating model requests; execution IDs shared by tool follow-ups no longer collapse valid requests or lose cache reads.
- Build fixed templates with DOM operations under existing Trusted Types policies. Avoid unchanged label/style/ARIA writes and max-height measurement oscillation so polling preserves card scroll, focus and open menus.
- Retain theme, language, first-use guide and per-account/conversation aggregate history. Gate extension activation and install helpers to Antigravity IDE; use only fresh health records.
- Add dependency-free VSIX packaging, SHA256 validation and an optional host-bundled-runtime install/launch/uninstall helper. Publish ZIP and IDE VSIX independently with checksums, after three-platform automated gates.
- Include merged PR #7 by @qwqZYLqwq: 250ms cold hover, immediate warm transitions, 120ms leave grace, 350ms warm window, guarded delayed callbacks and 16 browser regressions with deterministic macOS startup timing.
- Windows IDE 2.5.5 has real local acceptance. Linux/macOS IDE GUI acceptance remains open; other editor extensions and named/custom IDE profiles remain unsupported. Existing desktop screenshots are explicitly identified as desktop examples.

## 0.6.4 — 2026-10-10

- Address [#6](https://github.com/YOU-SHOULD-KNOW-ME/antigrative-dashboard/issues/6): remove the duplicate toolbar language button; retain explicit English / 简体中文 choices at the bottom of context details. Add a compact bilingual first-use tip beside the context chip so users can find the setting despite the English default. Opening the tip locates and focuses the language choices without stealing focus on initial display.
- Persist guide completion independently of the renderer origin. Closing the tip keeps the current language; successfully choosing either language completes onboarding. Failed saves remain visible and retryable. Show the guide in the main composer only; existing saved language choices are retained.
- Protect native subagent labels and SVG sizes when the sidebar narrows the composer. Reserve their natural width, switch to three icons earlier, release all plugin flex space if the icons cannot fit, and restore full statistics when space returns. Avoid repeated full-layout probes and no-op class mutations during continuous dragging.
- Add first-use, dismissal, explicit language choice, save-failure retry, fresh-origin/backend persistence and native-label/icon geometry regressions.
- Refresh English/Chinese README and release artwork from the v0.6.4 widget, without the duplicate toolbar language button: full and icon layouts, separate subagent statistics, speed/cache details and combined context/quotas with language choices at the bottom. Use one color theme and compact two-column details; read the version from the manifest when regenerating images.
- Allow up to 30 seconds for the CLI shell-transport test on Windows CI, where cold CMD/PowerShell/Node startup exceeded the previous 10-second limit. Keep the exit-code and exact rendered-output assertions, with no automatic test retry. Desktop and CLI runtime behavior is unchanged.

## 0.6.3 — 2026-10-10

- Fix a small position jump when reversing a density transition: capture the currently painted copies before the flex layout changes, and retain source metadata for outgoing labels.
- Make intermediate-frame and reversal assertions deterministic using exact WAAPI times. Tighten reversal continuity to under 1px; keep continuous dragging, rapid switching and cleanup tests on real time.
- Includes the responsive motion and resize performance improvements below. v0.6.2 publication was blocked by the macOS motion gate; its existing tag is retained unchanged.

## 0.6.2 — 2026-10-10 (not published)

- Animate responsive full-statistics / three-icon changes with a 240ms interruptible transition: fade outgoing values, move the existing icon shapes and ease the native model name back into view. Keep icon hit targets active throughout.
- Clip inert motion copies away from native composer actions; immediately cancel on unsafe placement, navigation, reparenting or disposal. Preserve host layout styles and avoid replaying motion on metric polls or scrolling alone.
- Add production-renderer browser coverage for in-flight geometry, rapid reversal, outgoing-label cleanup, native hit targets and system reduced-motion feedback. Run `npm run preview:motion` for an interactive local demonstration.
- Fix resize-drag stutter and trailing motion copies: keep one animation clock per density change, clip the existing ribbon as the composer moves, capture visual pieces only for actual transitions, and avoid probing full layout repeatedly while shrinking. Use 12px of recovery headroom to prevent density chatter; retain the complete default transition.

## 0.6.1 — 2026-10-10

- Refresh immediately on parent/subagent navigation instead of inheriting the old polling clock or waiting for its in-flight request. Guard success, failure and cleanup by navigation generation, and avoid listing every conversation when an exact ID is supplied. Preserve queued manual refresh feedback.
- Add a subagent strip inside the host's stable input box, beside its static identity badge. Display current child throughput, cache and context; label detail cards as current subagent statistics and quotas as account-wide balances.
- Reduce narrow composers to three interactive icons (speed, cache and context), hiding only when those icons cannot fit safely. Keep language switching in the context card and restore full statistics when space returns.
- Fix controls disappearing during message scrolling: clipped or covered message controls are not visible collisions. Continue reserving local composer actions and protecting actually painted floating controls.
- Clear statistics immediately on parent/child navigation and reject late or mismatched conversation responses. Add English/Chinese browser coverage for child request ownership, late responses, quota scope and narrow layouts.
- Fix inline dashboard overlap with Agent Manager / Subagent window controls (issue #5). Require a horizontal action row adjacent to its editable composer; reject app headers, distant toolbars and unsupported layouts.
- Use bounded, shrinking inline sizing without changing the host model branch or raising the strip above neighboring buttons. Clip overflowing chips, compact when space is limited and hide the strip if it still cannot fit or intersects host controls.
- Recheck geometry after resize, scroll, host layout mutations and composer replacement; close open cards when placement becomes unsafe and restore the strip when space returns. Keep detail cards in the browser top layer.
- Add browser regressions for header rejection, English/Chinese widths, real control clicks, absolute-position collisions, recovery and preservation of host styles. This shared renderer fix applies to all desktop platforms; signed-in Linux/macOS GUI acceptance remains separate.

## 0.6.0 — 2026-10-10

- Add a standalone Antigravity CLI statusLine adapter: explicit context occupancy, current cache read tokens, agent state, grouped Gemini/Claude-GPT quotas and reset countdowns.
- Prioritize key values with foreground colors and bold text; show quota numbers and bars in green at ≥70% remaining, yellow at ≥30% and <70%, red below 30%, with a textual low-balance alert.
- Give the shared quota label distinct Claude (#DA7756) and GPT (#F8FAFC) foreground colors; use the default foreground for GPT when a light-background terminal hint is supplied.
- Support English/Chinese, CJK/emoji-aware terminal widths, narrow layouts, optional details and monochrome terminals without forcing the terminal background.
- Add independent install-cli/status-cli/uninstall-cli commands, atomic settings updates, recovery of the prior status line, safe reinstall and user-directory runtime storage that survives CLI binary replacement.
- Fix Windows agy Go/CMD quote transport using a literal-path UTF-8 PowerShell encoded invocation; retain POSIX shell quoting for Linux/macOS.
- Keep Unicode installation paths from failing after a successful install on redirected Windows consoles using legacy encodings.
- Include CLI modules in the portable release package and regression suites for payload validation, color thresholds, widths, language persistence, shell transport and lifecycle restoration.
- Add a real Windows CLI 1.3.2 two-turn conversation screenshot. Signed-in Linux/macOS interactive acceptance remains outstanding.
- Omit CLI tok/s and cache hit ratios because the documented input does not establish streaming duration or the needed cache denominator; missing values remain explicit and no transcripts or new metric history are read or stored.

## 0.5.2 — 2026-10-09

- Follow the host's custom background, card and foreground colors for chips, hover cards and quota menus; derive matching controls and tracks with readable text, and restore fallback colors when host tokens disappear.
- Locate localized composers through editable WAI-ARIA roles, stable model identifiers and the nearest DOM containment boundary, independent of send/record/cancel text (issue #4).
- Scope the model label to the selected composer; reject hidden or ambiguous candidates and reattach safely after composer replacement or reparenting.
- Follow the active Antigravity primary color for context rings and context/quota bars; use whitelisted custom dark/light theme seeds as a live configuration fallback (issue #3).
- Keep small emphasized text and refresh feedback readable under custom colors, and restore the default palette when a custom color is removed or invalid.
- Show manual refresh progress with a spinning icon and localized busy state; coalesce repeated clicks, honor reduced motion and queue a forced refresh behind background polling.
- Keep the selected quota group only in the hover card; remove the extra toolbar label when manually switching away from the current model's quota group.
- Keep quota-group clicks inside the widget so the host composer cannot steal focus and close the card; preserve menu selection, keyboard activation and outside-click dismissal.
- Correct macOS language-server logs to `~/Library/Logs/Antigravity/language_server.log`, retain a profile-path fallback and support an explicit `AG_PULSE_LOG` override (issue #1).
- Filter Windows standalone processes before one native `netstat` snapshot; match listening IPv4/IPv6 sockets to exact PIDs without per-process CIM port queries (issue #2).
- Serialize sidecar ownership claims and retire superseded processes; isolate instance bindings, ignore late responses/injections and keep old shutdown from disposing a newer widget (issue #2).
- Promote inline hover cards to the browser top layer so host jump-to-bottom controls cannot cover details inside composer stacking contexts.
- Save the English/Chinese preference in an atomic, app-independent user configuration file; changing host ports, reloading or restarting no longer loses it.
- Share the preference between the inline widget and side panel, migrate existing browser choices once and protect newer selections from stale startup/polling responses.
- Report failed language writes instead of silently treating browser-only storage as a successful save.
- Gate publication on Windows, Linux and macOS data/lifecycle tests, Chromium theme/localization/preference regressions and official Linux/macOS desktop resource/SDK checks. Browser fixtures do not replace signed-in host GUI acceptance.

## 0.5.1

- Follow the Antigravity light/dark theme for toolbar chips, all hover cards, quota menus and warning states; fall back to the OS in standalone previews.
- Share one palette and theme controller between the injected widget and native SDK panel; react to host classes, background tokens and live theme changes without resetting statistics.

- Crop README screenshots around the controls and cards; show a single color theme to avoid repeated artwork.

## 0.5.0

- Consolidate context, five-hour and weekly quotas into one hover card; keep only TPS, cache and context chips in the toolbar on every platform.
- Isolate the current renderer protocol from older sidecars that survive an app update, preventing stale context schemas from replacing valid occupancy readings.
- Add a Codex-style context occupancy ring and hover card to inline and sidecar views, with used/remaining percentages and used tokens versus capacity.
- Read the host's latest request-start context estimate; never infer model capacity or equate cumulative input with context. Unknown/over-capacity data stays explicit.
- Persist only whitelisted numeric context snapshots per conversation and account; allow occupancy to shrink after compaction and clear values when switching chats.
- Add native Windows/Linux/macOS profile and settings paths, PID-owned port discovery, SDK lookup, custom installation overrides and POSIX install/uninstall scripts.
- Run lifecycle and metric tests on all three OS runners, plus Linux/macOS official desktop resource/embedded-SDK checks. Release publication requires those checks.
- Preserve the plugin-owned reconnecting adapter and app.asar integrity protections. Linux/macOS signed-in GUI verification still requires a real user session.

## 0.4.0

- Replace default app.asar patches with plugin-owned runtime attachment; reconnect after app updates and renderer startup document replacement.
- Rediscover backend credentials and validate that the selected HTTP port belongs to the current standalone process.
- Persist numeric TPS/cache statistics per account and conversation with atomic writes, account isolation, and protection against empty/regressing metadata.
- Restore saved statistics with a timestamp when historical RPC data is unavailable; preserve real zero cache hits.
- Keep conversation collection working when quota/list endpoints fail; report storage failures without discarding live metrics.
- Replace old renderer hooks after plugin code updates and expose integration health in status/panel APIs.
- Add history backfill/restart verification and a documented robustness matrix.
- Default migration/uninstall never overwrites unverified application changes. Legacy loader remains explicit opt-in.

## 0.3.0

- Add a DSH-style Token usage card: total tokens, cache hit rate, uncached input, cache reads, output, and optional cache writes.
- Show compact token totals and cache hit rate next to TPS.
- Calculate cache hits from the local Antigravity normalized counters: cached reads divided by uncached input plus cache reads and writes.
- Make English the default UI language; add persistent English / Simplified Chinese switching for inline and sidecar views.
- Translate quota cards, timers, accessibility labels, and backend error states.
- Add cache counter and language-switch regression tests.

## 0.2.0

- Package Antigrative Dashboard as a standalone MIT-licensed project.
- Add install, enable, disable, status, uninstall and release packaging commands.
- Restore the original application on uninstall using verified archive backups.
- Keep the compact widget beside the model selector and hide unused TPS in new chats.
- Keep quota menus open across polling cycles.
- Show actual Antigravity session throughput and independent model-group quotas.
- Validate support for Windows Antigravity desktop 2.19.1 only.

## 0.1.0

- Initial local collector, sidecar panel, and inline toolbar adapter.
