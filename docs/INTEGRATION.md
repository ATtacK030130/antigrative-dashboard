# Third-Party Integration & Theming API

Antigrative Dashboard exposes a lightweight renderer-side integration contract for third-party Antigravity themes and overlay plugins (such as [Ad Astra](https://github.com/Apollyonin/astra-theme-antigravity)) without requiring edits to this plugin's files or adding extra UI toggles.

---

## 1. Runtime JavaScript API (`window.antigrativeDashboard`)

When the inline status bar mounts, it publishes a frozen `window.antigrativeDashboard` object (`version: 1`) and dispatches a `antigrative-dashboard:ready` event on `window`.

Because load order between overlays and Antigrative Dashboard is not guaranteed (and hot upgrades may reinitialize the widget), hook both the immediate reference and the `ready` event:

```js
function setupDashboard(api) {
  // Example: hide the embedded 5h/weekly quota section inside the context card,
  // keeping speed/TTFT, token cache, and context window visible.
  api.setVisibility({ quota: false });
}

if (window.antigrativeDashboard) setupDashboard(window.antigrativeDashboard);
window.addEventListener('antigrative-dashboard:ready', (e) => setupDashboard(e.detail));
```

### Module Visibility Control

Modules that can be independently shown or hidden at runtime:

| Module | Description |
| --- | --- |
| `'speed'` | Status bar throughput chip (`tok/s`) & speed/TTFT hover card |
| `'cache'` | Status bar token/cache chip & token usage hover card |
| `'context'` | Status bar context window chip & context hover card |
| `'quota'` | Embedded 5h/weekly quota block inside the context card (also skips hover quota refreshes when hidden) |

```js
// Patch semantics:
//   false -> hide module
//   true  -> show module (overrides user preference)
//   null  -> clear override and defer back to the user's own preference
api.setVisibility({ speed: true, cache: true, context: true, quota: false });

// Read current effective visibility (after merging user preferences + overrides)
api.getVisibility();
// -> { speed: true, cache: true, context: true, quota: false }

// Read active external overrides only (true | false | null)
api.getVisibilityOverrides();

// Clear all external overrides and restore user preferences
api.resetVisibility();
```

Notes:
- External visibility overrides are **runtime-only** and never overwrite the user's `preferences.json`. Uninstalling the third-party theme restores user settings automatically.
- If `'context'` is hidden via the API, the settings footer (language / customize bar / update check) automatically relocates to the last remaining visible card (`cache-card` or `speed-card`).
- Hiding all three status chips (`{ speed: false, cache: false, context: false }`) collapses the host cleanly with zero reserved flex space.

### Programmatic Theme Token Overrides

```js
// Mode-aware or flat token map; keys may be bare ('card') or prefixed ('--pulse-card').
api.setTheme({
  // Optional: 'dark' | 'light' | 'auto' (defaults to following host theme)
  mode: 'auto',
  common: {
    font: '"JetBrains Mono", sans-serif',
    'font-mono': '"JetBrains Mono", monospace',
  },
  dark: {
    background: '#0f1218',
    card: '#151922',
    foreground: '#e6ebf5',
    accent: '#ff6b35',
    border: 'rgba(255, 255, 255, 0.14)',
  },
  light: {
    background: '#f4f1ea',
    card: '#faf8f3',
    foreground: '#1c2028',
    accent: '#c84b1c',
    border: 'rgba(28, 32, 40, 0.16)',
  },
});

// Remove all JS theme overrides and revert to CSS / host auto-detection
api.resetTheme();
```

### State & Subscriptions

```js
api.getState();
// -> {
//   version: 1,
//   theme: 'dark' | 'light',
//   visibility: { speed, cache, context, quota },
//   visibilityOverrides: { speed, cache, context, quota },
//   instances: number,
// }

const unsubscribe = api.subscribe((state) => {
  console.log('Dashboard state updated:', state);
});
```

---

## 2. Pure CSS Theming (Zero JS, Zero `!important`)

### Option A: Standard Host Tokens (Automatic)

Antigrative Dashboard automatically observes host theme attributes/classes (`data-theme`, `data-color-mode`, `data-theme-mode`, `data-vscode-theme-kind`, `.light` / `.dark`) and derives its full WCAG-checked palette from standard host variables on `:root` / `body` / composer ancestors:

- Surfaces: `--background` (`--color-background`), `--popover` / `--card` (`--color-card`)
- Text: `--foreground` (`--color-foreground`)
- Accent: `--primary` (`--color-primary`)
- Fonts: `--ui-font-family`, `--font-sans`, `--font-family`, `--vscode-font-family`, `--vscode-editor-font-family`, `--font-mono`

### Option B: Direct `--pulse-*` CSS Overrides on the Stable Host Selector

Auto-derived host tokens are scoped inside the Shadow DOM so external stylesheets targeting `[data-ag-pulse-bar]` override any `--pulse-*` variable cleanly **without `!important`**, and inherit down into the status bar, hover cards, and modal dialogs (`usage-dashboard`, `context-inspector`, `plugin-update-dialog`):

```css
/* Dark mode */
[data-ag-pulse-bar] {
  --pulse-background: #0f1218;
  --pulse-card: #151922;
  --pulse-foreground: #e6ebf5;
  --pulse-muted: #98a3b8;
  --pulse-accent: #ff6b35;
  --pulse-border: rgba(255, 255, 255, 0.14);
}

/* Light mode */
[data-ag-pulse-bar][data-pulse-theme="light"] {
  --pulse-background: #f4f1ea;
  --pulse-card: #faf8f3;
  --pulse-foreground: #1c2028;
  --pulse-muted: #5f6775;
  --pulse-accent: #c84b1c;
  --pulse-border: rgba(28, 32, 40, 0.16);
}

/* Optional structural polish via Shadow ::part() */
[data-ag-pulse-bar]::part(card) {
  border-radius: 6px;
}
```

### Stable Host Selectors & Attributes

| Selector / Attribute | Purpose |
| --- | --- |
| `[data-ag-pulse-bar="true"]` | Stable host element selector (covers main, subagent, and multi-instance strips; `#ag-pulse-status-bar` is only the primary instance) |
| `[data-pulse-theme="dark" \| "light"]` | Currently resolved color scheme |
| `[data-placement="inline" \| "footer"]` | Strip placement relative to composer |
| `[data-scope="main" \| "subagent" \| "ide"]` | Strip mount context |
| `::part(bar)` | Inner flex strip container |
| `::part(chip)`, `::part(speed-chip)`, `::part(cache-chip)`, `::part(context-chip)` | Status bar metric chips |
| `::part(card)`, `::part(speed-card)`, `::part(cache-card)`, `::part(context-card)` | Hover detail cards |
| `::part(footer)` | Card footer bar (language / customize / update) |

### Full `--pulse-*` Variable Reference

- **Surfaces**: `--pulse-page`, `--pulse-background`, `--pulse-card`, `--pulse-card-end`, `--pulse-menu`, `--pulse-hover`, `--pulse-control`, `--pulse-selected`, `--pulse-shadow`
- **Text**: `--pulse-foreground`, `--pulse-chip`, `--pulse-muted`, `--pulse-subtle`, `--pulse-label`, `--pulse-hover-text`, `--pulse-control-text`
- **Lines & Tracks**: `--pulse-border`, `--pulse-separator`, `--pulse-track`, `--pulse-ring`, `--pulse-ring-track`, `--pulse-dot`
- **Accent & Semantic**: `--pulse-accent`, `--pulse-emphasis`, `--pulse-success`, `--pulse-warning`, `--pulse-danger`
- **Scheme & Typography**: `--pulse-scheme` (`dark` / `light`), `--pulse-font`, `--pulse-font-mono`
