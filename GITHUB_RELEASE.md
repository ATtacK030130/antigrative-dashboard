# Antigrative Dashboard v0.9.30

### Desktop fixes

- **Context inspector with the browser side panel open:** The browser side panel is drawn by Antigravity on top of the page, so the inspector used to be cut off when both were open. It now centers within the conversation pane and follows the panel as it opens, closes or is resized.
- **Narrow conversation panes:** The inspector stacks its two columns when it is narrower than 600px, and appears as a bottom sheet when the conversation pane is narrower than 480px.

## Install or update

- **Desktop App:** Extract `antigrative-dashboard-0.9.30.zip`, run `python manage.py install` (`python3` on Linux/macOS), then fully quit and reopen Antigravity.
- **Standalone IDE:** Select **Install from VSIX…** and choose `antigrative-dashboard-ide-0.9.30.vsix`, then restart the IDE.
- **CLI:** Extract the Desktop ZIP and rerun `python manage.py install-cli` (`python3` on Linux/macOS), retaining any existing `--language` or `--node` options.

SHA-256 checksum files accompany both packages.
