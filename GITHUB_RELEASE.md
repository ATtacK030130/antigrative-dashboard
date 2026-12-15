# Antigrative Dashboard v0.9.29

### Desktop fixes

- **Side Question (`/btw`):** The status bar now finds its conversation in deeper React component trees while still rejecting conflicting IDs and the main conversation's ID (#39).
- **Context after `/compact`:** Desktop can report manual or automatic compression as a `CHECKPOINT`. The meter now checks host usage after that event and accepts an estimate only when usage drops by more than 10%. The next normal model request restores API-reported usage (#41).

## Install or update

- **Desktop App:** Extract `antigrative-dashboard-0.9.29.zip`, run `python manage.py install` (`python3` on Linux/macOS), then fully quit and reopen Antigravity.
- **Standalone IDE:** Select **Install from VSIX…** and choose `antigrative-dashboard-ide-0.9.29.vsix`, then restart the IDE.
- **CLI:** Extract the Desktop ZIP and rerun `python manage.py install-cli` (`python3` on Linux/macOS), retaining any existing `--language` or `--node` options.

SHA-256 checksum files accompany both packages.
