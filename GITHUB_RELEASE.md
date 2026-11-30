# Antigrative Dashboard v0.9.20

Multi-account token usage isolation & historical backfill overhaul, plus weekly quota estimator jitter hardening (#29):

### Fixed & Improved
- **Strict multi-account usage isolation & historical backfill attribution:**
  - Historical backfill (`DesktopUsage.runSync()` → `ingestBackfill()` in `sidecars/panel/usage.mjs`) no longer assigns unowned local conversation archives to whichever account signs in first; unowned historical records (and pre-existing turns beyond `liveAttributionGraceMs`: 15m startup / 30s account switch) now route to `LOCAL_SCOPE` (**All local**), while live observed turns belong strictly to the active signed-in account.
  - Default `usageScope` is now `'account'` (**Current account**) when no explicit preference has been saved (`compat/i18n.cjs`, `sidecars/panel/main.mjs`, `ide/main.mjs`), with a footer hint in **Current account** view when unattributed history exists in **All local** (`compat/usage-ui.cjs`).
  - Legacy pre-v0.9.16 cross-account duplicates are reconciled automatically in `sidecars/panel/usage-index.mjs` (schema v3), excluding multi-account conflicted `request_id`s from individual account views and quota windows while keeping one deduplicated copy in **All local**.
  - Added cross-account ownership filtering and SQLite index serialization (`_indexQueue` / `diskIndexPending`) to background large-conversation ingestion (`DesktopUsage.ingestDisk()` / `sidecars/panel/usage-disk-worker.mjs`).
  - Added 5-second short-TTL `MetricsStore.refreshIdentity()` (`sidecars/panel/store.mjs`) to detect in-process account switches within the 60s quota cache window, awaited identity/quota sync on scope switches (`sidecars/panel/main.mjs`, `ide/main.mjs`), and cleared all UI `scopeCache` entries when `activeAccountKey` changes (`compat/usage-ui.cjs`, `compat/inline-widget.cjs`).
- **Weekly quota full-capacity estimator jitter hardening (#29):**
  - Raised `MID_CYCLE_BOUNCE_DELTA` from `0.005` (0.5%) to `0.03` (3%) with two-reading `pendingBounce` confirmation (`MID_CYCLE_REVERT_TOLERANCE = 0.01`) in `sidecars/panel/quota-estimator.mjs`, preventing 0.5%–0.9% upstream truncation oscillation and single-poll glitches from falsely resetting cycle samples.
  - Added automatic startup self-healing for legacy unverified v0.9.17–v0.9.19 `midCycleReset: true` entries in `quota-calibration-v1.json` when pre-anchor cost/used ratios prove no genuine top-up occurred, while keeping genuine resets and mid-cycle top-ups intact.
  - Protected USD-to-token conversion (`windowRate`) during small post-reset spans (`< 10%` weekly / `< 12%` 5h) with a smooth quadratic blend from whole-cycle rate to post-anchor rate (still adapting immediately on major model-tier rate shifts), and raised `SAMPLE_MIN_STEP` (`0.005`) and `slopeMinPairDu` (`0.01`).

## Install or update

- **Desktop App:** Download `antigrative-dashboard-0.9.20.zip`, extract it, and run `python manage.py install` (`python3` on Linux/macOS), then fully quit and reopen Antigravity from your shortcut / `Antigravity (Dashboard).app` (or run `python3 manage.py launch --restart`). Existing `v0.9.1+` installations can also update in-app via **⋯ → Check for updates**, then restart Antigravity once.
- **Standalone IDE:** Download `antigrative-dashboard-ide-0.9.20.vsix` and choose **Install from VSIX…** in the IDE extensions view, then fully quit and reopen the IDE.
- **CLI:** Extract `antigrative-dashboard-0.9.20.zip` and rerun `python manage.py install-cli` (`python3` on Linux/macOS), including any previously chosen `--language` or `--node` options.

Existing statistics, preferences and IDE extension storage are retained. SHA-256 checksum files accompany both packages.

[Compatibility](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/COMPATIBILITY.md) · [CLI guide](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/docs/CLI.md) · [IDE installation](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/ide/README.md)
