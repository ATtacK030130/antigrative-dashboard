# Antigrative Dashboard v0.9.31

### Desktop side panel

- **Full-height side panel:** The Desktop side panel now stretches vertically to fill the aux pane viewport instead of stopping at 580px (standalone previews keep their compact 580px frame) (#43).
- **Usage dashboard in the side panel:** The Cache card now shows Today / This month token totals and a **View token usage** button that opens the shared usage dashboard—including daily/weekly activity heatmaps, the monochrome iceberg chart, punch card, and model breakdown—directly inside the side panel (#43).
- **Wide-pane centering:** Wider side panes now center the panel up to 960px wide instead of pinning it to the left edge.
- **Responsive charts for tall panes:** When the side panel has extra vertical space, the Speed card displays a recent-request speed trend chart and the Cache card displays a 14-day stacked token bar chart (click it to open the full usage dashboard).

## Install or update

- **Desktop App:** Extract `antigrative-dashboard-0.9.31.zip`, run `python manage.py install` (`python3` on Linux/macOS), then **fully quit Antigravity (including from the system tray) and reopen it** so the side-panel process reloads the updated panel script instead of serving the cached version from memory.
- **Standalone IDE:** Select **Install from VSIX…** and choose `antigrative-dashboard-ide-0.9.31.vsix`, then restart the IDE.
- **CLI:** Extract the Desktop ZIP and rerun `python manage.py install-cli` (`python3` on Linux/macOS), retaining any existing `--language` or `--node` options.

SHA-256 checksum files accompany both packages.
