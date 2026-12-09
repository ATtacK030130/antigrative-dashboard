// Browser verification for window.antigrativeDashboard external integration API
// and zero-!important third-party CSS theming.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { trajectoryMetrics } from '../sidecars/panel/metrics.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFile(join(root, p), 'utf8');
const extract = source => source.slice(source.indexOf('module.exports = ') + 17).trim().replace(/;$/, '');
const [i18n, widget, themeSource] = await Promise.all(['compat/i18n.cjs', 'compat/inline-widget.cjs', 'compat/theme.cjs'].map(read));
const id = '11111111-1111-1111-1111-111111111111';
let quotaRefreshHits = 0;

const sample = () => ({
  connection: 'live',
  theme: {},
  quotaUpdatedAt: new Date().toISOString(),
  groups: ['gemini', '3p'].map((gid, index) => ({
    id: gid,
    name: index ? 'Claude / GPT' : 'Gemini',
    windows: {
      '5h': { available: true, remaining: index ? 0.417 : 0.834, resetAt: new Date(Date.now() + 3600000).toISOString() },
      weekly: { available: true, remaining: index ? 0.308 : 0.617, resetAt: new Date(Date.now() + 86400000).toISOString() },
    },
  })),
  speed: trajectoryMetrics({
    trajectory: {
      cascadeId: id,
      generatorMetadata: [{
        chatModel: {
          modelDisplayName: 'Gemini 3.8 Flash High',
          chatStartMetadata: { contextWindowMetadata: { estimatedTokensUsed: 148000, maxContextTokens: 256000 } },
          usage: { inputTokens: 13441, cacheReadTokens: 98559, responseOutputTokens: 5230, outputTokens: 7259, thinkingOutputTokens: 2029, apiProvider: 'API_PROVIDER_GOOGLE_GEMINI' },
          streamingDuration: '50s',
        },
      }],
    },
  }),
});

const fixtureCss = `body[data-theme=light]{background:#f6f7f9;color:#505867;--background:#f6f7f9;--card:#ffffff;--foreground:#202631;--primary:#315fc4}
body[data-theme=dark]{background:#111;color:#aaa;--background:#181a1f;--card:#22252b;--foreground:#e1e3e7;--primary:#85a8ff}
body[data-theme=light] .rounded-composer{background:#fff;border-color:#cdd3dc}
body[data-theme=dark] .rounded-composer{background:#202020;border-color:#303030}`;

const server = createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url, 'http://127.0.0.1');
    const path = reqUrl.pathname;
    let content, type = 'text/javascript';
    if (path === '/api/preferences') {
      content = JSON.stringify({ language: 'en', languageGuideDismissed: true, revision: 0 });
      type = 'application/json';
    } else if (path === '/api/metrics') {
      if (reqUrl.searchParams.get('quotaRefresh') === '1') quotaRefreshHits++;
      content = JSON.stringify(sample());
      type = 'application/json';
    } else if (path === '/inline-widget.js') {
      content = `window.__agPulseI18nFactory=(${extract(i18n)});window.__agPulseThemeFactory=(${extract(themeSource)});(${extract(widget)})();`;
    } else if (path.startsWith('/toolbar-preview')) {
      const hook = `<script>window.__readyEvents=[];window.addEventListener('antigrative-dashboard:ready',e=>window.__readyEvents.push(e.detail?.version));</script>`;
      content = (await read('sidecars/panel/toolbar-preview.html')).replace('</head>', `${hook}<style>${fixtureCss}</style></head>`);
      type = 'text/html';
    } else {
      res.writeHead(404); res.end(); return;
    }
    res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
    res.end(content);
  } catch (error) {
    res.writeHead(500); res.end(error.message);
  }
});

server.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const browser = await chromium.launch(process.platform === 'win32' && !process.env.CI ? { channel: 'msedge', headless: true } : { headless: true });
const errors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/toolbar-preview`);
  const host = page.locator('#ag-pulse-status-bar');
  await host.locator('[data-card=context]').waitFor({ state: 'visible' });

  // 1. Ready event & frozen v1 API surface.
  const initInfo = await page.evaluate(() => ({
    readyEvents: window.__readyEvents,
    version: window.antigrativeDashboard?.version,
    frozen: Object.isFrozen(window.antigrativeDashboard),
    modules: window.antigrativeDashboard?.modules,
    visibility: window.antigrativeDashboard?.getVisibility(),
    overrides: window.antigrativeDashboard?.getVisibilityOverrides(),
    inlineStylePulseProps: Array.from(document.getElementById('ag-pulse-status-bar').style).filter(p => p.startsWith('--pulse-')),
  }));
  assert.deepEqual(initInfo.readyEvents, [1]);
  assert.equal(initInfo.version, 1);
  assert.equal(initInfo.frozen, true);
  assert.deepEqual(initInfo.modules, ['speed', 'cache', 'context', 'quota']);
  assert.deepEqual(initInfo.visibility, { speed: true, cache: true, context: true, quota: true });
  assert.deepEqual(initInfo.overrides, { speed: null, cache: null, context: null, quota: null });
  assert.deepEqual(initInfo.inlineStylePulseProps, [], 'Auto-derived host tokens must not pollute inline style');

  // 2. Pure outer CSS overrides --pulse-* and ::part(card) WITHOUT !important.
  await page.addStyleTag({
    content: `
      [data-ag-pulse-bar] { --pulse-card: rgb(18, 22, 30); --pulse-accent: rgb(255, 107, 53); }
      [data-ag-pulse-bar][data-pulse-theme="light"] { --pulse-card: rgb(247, 244, 238); --pulse-accent: rgb(200, 75, 28); }
      [data-ag-pulse-bar]::part(card) { border-radius: 4px; }
    `,
  });
  await page.evaluate(() => { document.body.dataset.theme = 'dark'; });
  await page.waitForFunction(() => document.getElementById('ag-pulse-status-bar')?.dataset.pulseTheme === 'dark');
  const darkCss = await host.locator('#context-card').evaluate(el => ({
    bg: getComputedStyle(el).backgroundColor,
    radius: getComputedStyle(el).borderRadius,
    accent: getComputedStyle(el.querySelector('#context-fill')).backgroundColor,
  }));
  assert.equal(darkCss.bg, 'rgb(18, 22, 30)', 'Outer CSS must override dark --pulse-card without !important');
  assert.equal(darkCss.accent, 'rgb(255, 107, 53)', 'Outer CSS must override dark --pulse-accent without !important');
  assert.equal(darkCss.radius, '4px', '::part(card) must be styleable from outer CSS');

  await page.evaluate(() => { document.body.dataset.theme = 'light'; });
  await page.waitForFunction(() => document.getElementById('ag-pulse-status-bar')?.dataset.pulseTheme === 'light');
  const lightCss = await host.locator('#context-card').evaluate(el => ({
    bg: getComputedStyle(el).backgroundColor,
    accent: getComputedStyle(el.querySelector('#context-fill')).backgroundColor,
  }));
  assert.equal(lightCss.bg, 'rgb(247, 244, 238)', 'Outer CSS must override light --pulse-card without !important');
  assert.equal(lightCss.accent, 'rgb(200, 75, 28)', 'Outer CSS must override light --pulse-accent without !important');

  // 3. JS API setTheme / resetTheme & mode switching.
  await page.evaluate(() => {
    window.antigrativeDashboard.setTheme({
      dark: { card: 'rgb(10, 12, 16)', '--pulse-accent': 'rgb(0, 220, 180)' },
      light: { card: 'rgb(250, 245, 235)', accent: 'rgb(180, 40, 90)' },
    });
  });
  assert.equal(await host.locator('#context-card').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(250, 245, 235)');
  assert.equal(await host.locator('#context-fill').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(180, 40, 90)');
  await page.evaluate(() => { document.body.dataset.theme = 'dark'; });
  await page.waitForFunction(() => document.getElementById('ag-pulse-status-bar')?.dataset.pulseTheme === 'dark');
  assert.equal(await host.locator('#context-card').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(10, 12, 16)');
  assert.equal(await host.locator('#context-fill').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(0, 220, 180)');
  await page.evaluate(() => { window.antigrativeDashboard.resetTheme(); });
  // Falls back cleanly to outer CSS stylesheet override.
  assert.equal(await host.locator('#context-card').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(18, 22, 30)');

  // 4. Hide quota module only: context chip stays visible, quota section hidden, hover skips quotaRefresh.
  quotaRefreshHits = 0;
  const visAfterQuotaHide = await page.evaluate(() => window.antigrativeDashboard.setVisibility({ quota: false }));
  assert.deepEqual(visAfterQuotaHide, { speed: true, cache: true, context: true, quota: false });
  await host.locator('[data-card=context]').hover();
  await host.locator('#context-card').waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  assert.equal(quotaRefreshHits, 0, 'Hovering context card must skip quotaRefresh when quota module is hidden');
  const quotaHidden = await host.evaluate(el => {
    const r = el.shadowRoot;
    return {
      head: getComputedStyle(r.querySelector('.quota-bar-head')).display,
      details: getComputedStyle(r.querySelector('.quota-details')).display,
      siblings: getComputedStyle(r.querySelector('#quota-siblings')).display,
      contextSummaryVisible: getComputedStyle(r.getElementById('context-summary')).display !== 'none',
    };
  });
  assert.equal(quotaHidden.head, 'none');
  assert.equal(quotaHidden.details, 'none');
  assert.equal(quotaHidden.siblings, 'none');
  assert.equal(quotaHidden.contextSummaryVisible, true);
  await page.keyboard.press('Escape');

  // 5. Hide context chip: chip stays hidden across polls and footer relocates to cache-card.
  await page.evaluate(() => {
    window.__subLog = [];
    window.__unsub = window.antigrativeDashboard.subscribe(s => window.__subLog.push(s.visibility));
    window.antigrativeDashboard.setVisibility({ context: false });
  });
  await page.waitForTimeout(2500); // Wait past one full 2.2s render poll.
  const ctxHiddenState = await host.evaluate(el => {
    const r = el.shadowRoot;
    return {
      contextHidden: r.querySelector('[data-card="context"]').hidden,
      speedHidden: r.querySelector('[data-card="speed"]').hidden,
      cacheHidden: r.querySelector('[data-card="cache"]').hidden,
      footerParentId: r.getElementById('context-footer')?.parentElement?.id,
      subCount: window.__subLog.length,
    };
  });
  assert.equal(ctxHiddenState.contextHidden, true, 'Context chip must remain hidden across metric polls');
  assert.equal(ctxHiddenState.speedHidden, false);
  assert.equal(ctxHiddenState.cacheHidden, false);
  assert.equal(ctxHiddenState.footerParentId, 'cache-card', 'Settings footer must relocate to cache-card when context is hidden');
  assert.ok(ctxHiddenState.subCount >= 1);

  // 6. Hide all 3 chips: host collapses cleanly with zero layout errors.
  await page.evaluate(() => window.antigrativeDashboard.setVisibility({ speed: false, cache: false, context: false }));
  const allHiddenState = await host.evaluate(el => ({
    display: getComputedStyle(el).display,
    layout: el.dataset.layout,
    inert: el.inert,
  }));
  assert.equal(allHiddenState.display, 'none');
  assert.equal(allHiddenState.layout, 'hidden-by-api');
  assert.equal(allHiddenState.inert, true);

  // 7. Reset visibility restores all modules and returns footer to context-card.
  await page.evaluate(() => { window.__unsub(); window.antigrativeDashboard.resetVisibility(); });
  await page.waitForFunction(() => document.getElementById('ag-pulse-status-bar')?.dataset.layout === 'ready');
  const restored = await host.evaluate(el => {
    const r = el.shadowRoot;
    return {
      speedHidden: r.querySelector('[data-card="speed"]').hidden,
      cacheHidden: r.querySelector('[data-card="cache"]').hidden,
      contextHidden: r.querySelector('[data-card="context"]').hidden,
      quotaDisplay: getComputedStyle(r.querySelector('.quota-details')).display,
      footerParentId: r.getElementById('context-footer')?.parentElement?.id,
    };
  });
  assert.equal(restored.speedHidden, false);
  assert.equal(restored.cacheHidden, false);
  assert.equal(restored.contextHidden, false);
  assert.notEqual(restored.quotaDisplay, 'none');
  assert.equal(restored.footerParentId, 'context-card');

  // 8. Disposal removes global API cleanly.
  await page.evaluate(() => window.__agPulseDispose());
  assert.equal(await page.evaluate(() => window.antigrativeDashboard), undefined);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, checks: 8, pageErrors: errors }));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
