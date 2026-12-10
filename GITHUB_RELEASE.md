# Antigrative Dashboard v0.9.26

### Fixes

- Sessions with subagents can now switch between the task's weighted average cache hit rate and the main conversation's latest request. The status strip, IDE and sidebar tooltips identify both scopes ([#33](https://github.com/ATtacK030130/antigrative-dashboard/issues/33)).
- Older history snapshots can now recover a missing latest-request cache hit rate, including a valid `0%`, from a refresh with at least as many requests. Saved cumulative totals are preserved.

## Install or update

- **Desktop App:** Use **⋯ → Check for updates** and restart Antigravity, or extract `antigrative-dashboard-0.9.26.zip` and run `python manage.py install` (`python3` on Linux/macOS).
- **Standalone IDE:** Download `antigrative-dashboard-ide-0.9.26.vsix`, select **Install from VSIX…**, then restart the IDE.
- **CLI:** Extract the Desktop ZIP and rerun `python manage.py install-cli` (`python3` on Linux/macOS), retaining any existing `--language` or `--node` options.

SHA-256 checksum files accompany both packages.
