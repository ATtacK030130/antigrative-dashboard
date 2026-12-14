# Antigrative Dashboard v0.9.28

### Fixes & Performance

- **Stop repeated disk writes on idle and active sessions:** Fixed mixed JSON/SQLite ledger dirty-state handling that caused idle sessions to repeatedly rewrite the usage index, eliminated duplicate main-thread + worker index rebuilds, and switched SQLite usage index updates to incremental deltas instead of deleting and reinserting whole sessions.
- **Cut memory retention on long conversations:** Detached retained short strings from raw trajectory JSON chunks during parsing so discarded tool outputs and response buffers can be garbage-collected normally.
- **Prevent offline state with large conversation histories:** Dropped unused conversation history lists from inline status-bar payloads and added graceful summary fallback when payload limits are approached, keeping the inline widget online even with 5,000–20,000 saved conversations.
- **Keep refreshes responsive under heavy history:** Reused computed trajectory metrics when a conversation is unchanged (while keeping subagent, transcript, quota and compaction updates live) and offloaded interactive App/IDE usage aggregation to a reusable background worker with a bounded foreground wait budget.

## Install or update

- **Desktop App:** Use **⋯ → Check for updates** and restart Antigravity, or extract `antigrative-dashboard-0.9.28.zip` and run `python manage.py install` (`python3` on Linux/macOS).
- **Standalone IDE:** Download `antigrative-dashboard-ide-0.9.28.vsix`, select **Install from VSIX…**, then restart the IDE.
- **CLI:** Extract the Desktop ZIP and rerun `python manage.py install-cli` (`python3` on Linux/macOS), retaining any existing `--language` or `--node` options.

SHA-256 checksum files accompany both packages.
