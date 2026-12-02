# Antigrative Dashboard v0.9.22

Eliminates the `8 MiB` foreground collection limit for ultra-long conversations and fixes `v0.9.20` upgrade / background worker regressions:

### Fixed & Improved
- **Removed the `8 MiB` foreground per-conversation limit (`sidecars/panel/trajectory-json.mjs`, `sidecars/panel/trajectory-reader.mjs`, `sidecars/panel/client.mjs`):**
  - Active conversations (including 900M+ / multi-billion-token sessions) now read directly in foreground without tripping the legacy `8.00 MiB` retained-fields wall, preserving 2-second incremental tail polling and full subagent aggregation.
  - Inactive cached conversation prefixes remain bounded by a `32 MiB` LRU cache (`maxCachedEntries = 4`), prompt/tool bodies remain discarded during streaming, and `retryInfos[*].usage` now projects only the 3 output token counters needed for retry-scope classification.
  - Large trajectory/step/metadata RPCs now allow a `60s` socket idle timeout (`120s` wall deadline) instead of timing out at `12s` on massive responses.
- **Fixed `v0.9.20` upgrade & background worker regressions (`sidecars/panel/disk-statistics.mjs`, `sidecars/panel/usage-disk-worker.mjs`, `sidecars/panel/usage-index.mjs`, `sidecars/panel/background-worker.mjs`, `sidecars/panel/background-statistics.mjs`, `sidecars/panel/store.mjs`):**
  - Replaced high-frequency `Atomics.wait` yields with `25ms` time-gated yields, eliminating Windows 15.6 ms timer-tick stalls (cutting 16k-step / 4k-request SQLite reduction from `15.0s` to `0.94s`).
  - Upgraded legacy `schema_version` `.usage-index-v1.sqlite` databases in-place inside SQLite transactions (avoiding Windows `EBUSY` unlink failures when upgrading from `v0.9.15` or earlier) and raised worker heap budgets (`usage-disk-worker` `128 MB`, `background-worker` `160 MB`).
  - Handled active conversation growth during background step streaming (`steps > expected`) via clean revision restarts instead of immediate aborts, allowed manual refresh to bypass the 5-minute cooldown after `10s`, and prevented transient empty `{}` `GetUserStatus` replies from wiping signed-in identity or cancelling running workers.
- **Streamlined release workflow (`.github/workflows/release.yml`):** Release tags now run directly on `ubuntu-latest` with version consistency, ZIP/VSIX packaging, and `test_ide.py` / checksum integrity verification so releases are no longer blocked by slow or flaky cloud runners.

## Install or update

- **Desktop App:** Download `antigrative-dashboard-0.9.22.zip`, extract it, and run `python manage.py install` (`python3` on Linux/macOS), then fully quit and reopen Antigravity from your shortcut / `Antigravity (Dashboard).app` (or run `python3 manage.py launch --restart`). Existing `v0.9.1+` installations can also update in-app via **⋯ → Check for updates**, then restart Antigravity once.
- **Standalone IDE:** Download `antigrative-dashboard-ide-0.9.22.vsix` and choose **Install from VSIX…** in the IDE extensions view, then fully quit and reopen the IDE.
- **CLI:** Extract `antigrative-dashboard-0.9.22.zip` and rerun `python manage.py install-cli` (`python3` on Linux/macOS), including any previously chosen `--language` or `--node` options.

Existing statistics, preferences and IDE extension storage are retained. SHA-256 checksum files accompany both packages.

[Compatibility](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/COMPATIBILITY.md) · [CLI guide](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/docs/CLI.md) · [IDE installation](https://github.com/ATtacK030130/antigrative-dashboard/blob/main/ide/README.md)
