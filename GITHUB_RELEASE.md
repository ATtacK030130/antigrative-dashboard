# Antigrative Dashboard v0.9.33

### Gemini Helium pricing & unpriced quota hints

- **Gemini Helium list pricing:** `compat/pricing.cjs` now matches `Gemini Helium` / `Gemini 4 Helium` (`/^gemini (?:4 )?helium\b/`) and prices it at `[1.5, 0.075, 0, 7.5]` (`flat1m`), the same official API rates as Hydrogen, so Helium usage is estimated instead of left unpriced (#48).
- **Clearer unpriced weekly-quota hints:** When a weekly quota window has token estimates but missing list pricing, the usage dashboard now says the window includes models without list pricing instead of reporting insufficient samples. If other priced pools are available, the estimate notes that unpriced pools were excluded (#48).

### Full context trend capacity

- **Double the on-demand full trend cap:** `MAX_FULL_TREND_POINTS` in `sidecars/panel/composition.mjs` rises from `2048` to `4096`, so long-session Context Inspector trends can keep twice as many points. The default view and persisted snapshot stay at `64` points (#49).

## Install or update

- **Desktop App:** Extract `antigrative-dashboard-0.9.33.zip`, run `python manage.py install` (`python3` on Linux/macOS), then **fully quit Antigravity (including from the system tray) and reopen it** so the side-panel process reloads the updated scripts instead of serving cached code from memory.
- **Standalone IDE:** Select **Install from VSIX…** and choose `antigrative-dashboard-ide-0.9.33.vsix`, then restart the IDE.
- **CLI:** Extract the Desktop ZIP and rerun `python manage.py install-cli` (`python3` on Linux/macOS), retaining any existing `--language` or `--node` options.

SHA-256 checksum files accompany both packages.
