# Antigrative Dashboard v0.9.32

### Model normalization & pricing

- **Unify unversioned Gemini codenames:** Antigravity's latest host builds renamed `Gemini 4 Neon` / `Hydrogen` / `Carbon` / `Argon` to `Gemini Neon` / `Hydrogen` / `Carbon` / `Argon` and added `Gemini Helium`. The usage dashboard now merges `Gemini 4 Neon`, `Gemini Neon`, `Orchestrator (Neon)`, and slug variants into a single `Neon` row with full API list pricing instead of splitting `Neon` and `Gemini Neon`, displays `Gemini Helium` concisely as `Helium` under the Gemini quota family, and preserves generic tiers like `Gemini Flash` / `Gemini 3.8 Flash`.
- **Cross-vendor variant cleanup:** Normalize hyphenated, word-order, and date-stamped model names (`GPT-5.4` / `gpt-5.4`, `GPT-4o` / `gpt-4o`, `GPT-OSS 120B` / `gpt-oss-120b`, `o3-pro` / `o4-mini`, `Claude 5.5 Opus` / `Claude Opus 5.5` / `claude-sonnet-4-6-YYYYMMDD`, `Gemini 3.5 Flash-Lite`) so mixed Desktop + CLI records stay merged and priced.

### CLI usage integration & banded CLI cost estimation

- **CLI scope in the usage dashboard:** The Desktop sidecar now reads local Antigravity CLI transcripts (`~/.gemini/antigravity-cli/brain/`) read-only into an isolated CLI bucket, adding a **CLI** scope tab alongside **All local** and **Current account** (CLI usage rolls into **All local** without mixing into **Current account** or quota window estimates).
- **Accurate CLI cost estimation:** CLI `#usage` and `node cli/usage.mjs` now bucket requests by official prompt-length pricing tiers (`100K/200K/272K`) and date-based rate changes via shared `compat/pricing.cjs`.

## Install or update

- **Desktop App:** Extract `antigrative-dashboard-0.9.32.zip`, run `python manage.py install` (`python3` on Linux/macOS), then **fully quit Antigravity (including from the system tray) and reopen it** so the side-panel process reloads the updated scripts instead of serving cached code from memory.
- **Standalone IDE:** Select **Install from VSIX…** and choose `antigrative-dashboard-ide-0.9.32.vsix`, then restart the IDE.
- **CLI:** Extract the Desktop ZIP and rerun `python manage.py install-cli` (`python3` on Linux/macOS), retaining any existing `--language` or `--node` options.

SHA-256 checksum files accompany both packages.
