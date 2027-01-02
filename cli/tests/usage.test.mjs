import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalize, conversationKey } from '../metrics.mjs';
import { update, stats, load, save, dayKey } from '../ledger.mjs';
import { buildReport, renderReport, sparkline, usageText } from '../report.mjs';
import { isUsageTrigger, fromCli, asciiGlyphs, toAscii } from '../common.mjs';
import { render, displayWidth } from '../render.mjs';
import { previewPayload, previewStats } from '../samples.mjs';

const statusline = fileURLToPath(new URL('../statusline.mjs', import.meta.url));
const hook = fileURLToPath(new URL('../hook.mjs', import.meta.url));
const usageCli = fileURLToPath(new URL('../usage.mjs', import.meta.url));
const ID = '12345678-abcd-ef01-2345-6789abcdef01';
const payload = (state, input, output, usage = null, extra = {}) => ({
  conversation_id: ID, session_id: ID, agent_state: state, model: { display_name: 'Gemini 3.5 Flash (High)' },
  context_window: { total_input_tokens: input, total_output_tokens: output, used_percentage: 12, context_window_size: 1048576,
    ...(usage ? { current_usage: usage } : {}) }, ...extra,
});
const usage = (input, output, read, write = 0) => ({ input_tokens: input, output_tokens: output, cache_read_input_tokens: read, cache_creation_input_tokens: write });

function simulate(steps, start = Date.parse('2026-11-23T10:00:00')) {
  let record = null;
  for (const [offset, value] of steps) record = update(record, normalize(value), conversationKey(ID), start + offset).record;
  return record;
}

test('ledger attributes only observed deltas, tracks turns, cache hit and generation speed', () => {
  const record = simulate([
    [0, payload('idle', 100, 50)],                                 // resumed totals: baseline only
    [1000, payload('thinking', 100, 50)],
    [6000, payload('working', 600, 350, usage(300, 300, 200))],    // first request
    [11000, payload('tool_use', 1100, 650, usage(100, 300, 400))], // second request
    [20000, payload('working', 1100, 650, usage(100, 300, 400))],
    [23000, payload('idle', 1100, 650, usage(100, 300, 400))],
  ]);
  assert.deepEqual(record.baseline, { input: 100, output: 50, cost: null });
  const day = record.days[dayKey(Date.parse('2026-11-23T10:00:00'))];
  assert.equal(day.input, 1000); assert.equal(day.output, 600); assert.equal(day.requests, 2);
  // (200 + 400) / (300 + 200 + 100 + 400)
  assert.equal(day.cacheRead, 600); assert.equal(day.cacheBase, 1000);
  // Generation = thinking 1s..6s + working 6s..11s + working 20s..23s; tool time excluded.
  assert.equal(record.genMs, 13000);
  const summary = stats(record);
  assert.equal(summary.turn, null);
  assert.equal(summary.lastTurn.output, 600); assert.equal(summary.lastTurn.elapsed, 22000);
  assert.ok(Math.abs(summary.lastTurn.tps - 600 / 13) < 0.01);
  assert.equal(summary.session.cacheRate, 60);
  assert.deepEqual(day.models, {
    'Gemini 3.5 Flash (High)': {
      input: 1000, output: 600, requests: 2, uncached: 400, cacheRead: 600, cacheWrite: 0, cacheBase: 1000, requestOutput: 600,
      priceBands: { b0: { uncached: 400, cacheRead: 600, cacheWrite: 0, output: 600, requests: 2 } },
    },
  });
});

test('compaction or counter resets rebaseline instead of producing negative usage', () => {
  const record = simulate([[0, payload('idle', 1000, 500)], [1000, payload('working', 2000, 900)], [2000, payload('working', 300, 100)], [3000, payload('idle', 400, 150)]]);
  const day = Object.values(record.days)[0];
  assert.equal(day.input, 1100); assert.equal(day.output, 450);
});

test('idle samples without new numbers are not rewritten', () => {
  const key = conversationKey(ID), first = update(null, normalize(payload('idle', 1, 1)), key, 1000);
  assert.equal(first.dirty, true);
  assert.equal(update(first.record, normalize(payload('idle', 1, 1)), key, 2000).dirty, false);
  assert.equal(update(first.record, normalize(payload('working', 1, 1)), key, 2000).dirty, true);
});

test('status line process writes a whitelisted ledger keyed by a one-way hash', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pulse-ledger-'));
  try {
    const env = { ...process.env, AG_PULSE_CLI_DATA: dir };
    for (const value of [payload('idle', 10, 5), payload('working', 510, 205, usage(400, 200, 100)), payload('idle', 510, 205, usage(400, 200, 100))]) {
      const result = spawnSync(process.execPath, [statusline, '--no-color', '--language', 'en'], { input: JSON.stringify({ ...value,
        email: 'SECRET_EMAIL', cwd: 'SECRET_DIR', transcript_path: 'SECRET_PATH', conversation_title: 'SECRET_TITLE' }), encoding: 'utf8', env });
      assert.equal(result.status, 0); assert.match(result.stdout, /Context 12%/);
    }
    const files = readdirSync(join(dir, 'conversations'));
    assert.deepEqual(files, [conversationKey(ID) + '.json']);
    const content = readFileSync(join(dir, 'conversations', files[0]), 'utf8');
    assert.doesNotMatch(content, /SECRET|12345678-abcd|email|cwd|transcript|title/);
    assert.equal(load(dir, conversationKey(ID)).observed.output, 200);
    // Preview and --no-ledger never write.
    const other = mkdtempSync(join(tmpdir(), 'pulse-ledger-none-'));
    spawnSync(process.execPath, [statusline, '--preview'], { encoding: 'utf8', env: { ...process.env, AG_PULSE_CLI_DATA: other } });
    spawnSync(process.execPath, [statusline, '--no-ledger'], { input: JSON.stringify(payload('working', 1, 1)), encoding: 'utf8', env: { ...process.env, AG_PULSE_CLI_DATA: other } });
    assert.throws(() => readdirSync(join(other, 'conversations')));
    rmSync(other, { recursive: true, force: true });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('#usage trigger accepts exact half/full-width forms only', () => {
  for (const value of ['#usage', '#u', '#用量', '##', ' #USAGE ', '＃usage', '＃用量', '＃＃', '#ｕｓａｇｅ'])
    assert.ok(isUsageTrigger(value), value);
  for (const value of ['#usage please', 'usage', '@usage', '/usage', '# usage', '#', '', null, '#u'.repeat(30)])
    assert.ok(!isUsageTrigger(value), String(value));
  assert.ok(fromCli({ transcriptPath: 'C:\\Users\\a\\.gemini\\antigravity-cli\\brain\\x\\transcript.jsonl' }));
  assert.ok(!fromCli({ transcriptPath: '/home/a/.gemini/antigravity/brain/x/transcript.jsonl' }));
  assert.ok(fromCli({}));
});

const runHook = (value, env = {}) => spawnSync(process.execPath, [hook], {
  input: typeof value === 'string' ? value : JSON.stringify(value), encoding: 'utf8', env: { ...process.env, ...env }, timeout: 10000 });

test('hook answers #usage locally and terminates before the model; everything else passes through', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pulse-hook-'));
  try {
    const record = simulate([[0, payload('idle', 0, 0)], [1000, payload('working', 0, 0)], [5000, payload('working', 2000, 400, usage(1500, 400, 500))], [6000, payload('idle', 2000, 400, usage(1500, 400, 500))]], Date.now() - 10000);
    save(dir, record);
    const env = { AG_PULSE_CLI_DATA: dir, LOCALAPPDATA: dir, XDG_DATA_HOME: dir, HOME: dir, AG_PULSE_CLI_GLYPHS: 'unicode' };
    const base = { conversationId: ID, invocationNum: 0, transcriptPath: '/home/u/.gemini/antigravity-cli/brain/x/transcript.jsonl' };
    const answered = runHook({ ...base, lastUserInput: '＃用量' }, env);
    assert.equal(answered.status, 0);
    const output = JSON.parse(answered.stdout);
    assert.equal(output.terminationBehavior, 'terminate');
    const text = output.injectSteps[0].errorMessage.userMessage;
    assert.match(text, /Usage details/); assert.match(text, /↑2K · ↓400/); assert.match(text, /hit 25%/);
    assert.doesNotMatch(text, /\x1b/);
    for (const value of [{ ...base, lastUserInput: 'fix the failing test' }, { ...base, lastUserInput: '#usage of fetch()' },
      { ...base, lastUserInput: '#usage', transcriptPath: '/home/u/.gemini/antigravity/brain/x/transcript.jsonl' }]) {
      const result = runHook(value, env);
      assert.equal(result.status, 0); assert.deepEqual(JSON.parse(result.stdout), {});
    }
    for (const value of ['{bad', '[]', 'null']) assert.deepEqual(JSON.parse(runHook(value, env).stdout), {});
    // Unknown conversations still get an answer instead of reaching the model.
    const unknown = JSON.parse(runHook({ ...base, conversationId: 'other', lastUserInput: '#u' }, env).stdout);
    assert.match(unknown.injectSteps[0].errorMessage.userMessage, /no recorded usage yet/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('legacy Windows console falls back to ASCII symbols; modern terminals and overrides keep Unicode', () => {
  const legacy = {}, modern = { WT_SESSION: 'x' };
  assert.equal(asciiGlyphs(legacy, 'win32'), true);
  for (const marker of ['WT_SESSION', 'TERM_PROGRAM', 'ConEmuANSI', 'TERM']) assert.equal(asciiGlyphs({ [marker]: 'x' }, 'win32'), false, marker);
  assert.equal(asciiGlyphs(legacy, 'linux'), false); assert.equal(asciiGlyphs(legacy, 'android'), false); assert.equal(asciiGlyphs(legacy, 'darwin'), false);
  assert.equal(asciiGlyphs({ ...modern, AG_PULSE_CLI_GLYPHS: 'ascii' }, 'linux'), true);
  assert.equal(asciiGlyphs({ AG_PULSE_CLI_GLYPHS: 'unicode' }, 'win32'), false);
  assert.equal(toAscii('█░ ↑↓ ≈ ↻ ● · ─ … 中文'), '#- ^v ~ ~ * | - . 中文');
});

test('ASCII mode emits no risky symbols, keeps widths and ANSI, in the status line, report and hook', () => {
  const metrics = normalize(previewPayload({ quota: { 'gemini-5h': { remaining_fraction: 0.72, reset_in_seconds: 8100 }, 'gemini-weekly': { remaining_fraction: 0.7, reset_in_seconds: 560580 },
    '3p-5h': { remaining_fraction: 1 }, '3p-weekly': { remaining_fraction: 0.2 } } }));
  const risky = /[█░▁-▇·●↑↓≈↻─…]/;
  for (const language of ['en', 'zh-CN']) for (const width of [30, 40, 60, 100, 140]) {
    const unicode = render(metrics, { width, language, color: false, stats: previewStats() }).split('\n');
    const ascii = render(metrics, { width, language, color: false, stats: previewStats(), ascii: true }).split('\n');
    assert.equal(ascii.length, unicode.length);
    ascii.forEach((line, index) => { assert.doesNotMatch(line, risky); assert.equal(displayWidth(line), displayWidth(unicode[index])); });
  }
  assert.match(render(metrics, { width: 100, ascii: true }), /\x1b\[2;39m/);
  const dir = mkdtempSync(join(tmpdir(), 'pulse-ascii-'));
  try {
    save(dir, simulate([[0, payload('idle', 0, 0)], [1000, payload('working', 0, 0)], [5000, payload('working', 2000, 400, usage(1500, 400, 500))], [6000, payload('idle', 2000, 400, usage(1500, 400, 500))]], Date.now() - 10000));
    const env = { AG_PULSE_CLI_DATA: dir, LOCALAPPDATA: dir, XDG_DATA_HOME: dir, HOME: dir };
    const base = { conversationId: ID, transcriptPath: '/home/u/.gemini/antigravity-cli/brain/x/transcript.jsonl', lastUserInput: '#usage' };
    const text = JSON.parse(runHook(base, { ...env, AG_PULSE_CLI_GLYPHS: 'ascii' }).stdout).injectSteps[0].errorMessage.userMessage;
    assert.doesNotMatch(text, risky); assert.match(text, /\^2K \| v400/); assert.match(text, /\|/);
    const cli = spawnSync(process.execPath, [statusline, '--no-color', '--ascii', '--language', 'en'], { input: JSON.stringify(payload('working', 10, 5)), encoding: 'utf8', env: { ...process.env, ...env } });
    assert.doesNotMatch(cli.stdout, risky);
    assert.match(spawnSync(process.execPath, [statusline, '--doctor'], { encoding: 'utf8', env: { ...process.env, ...env, AG_PULSE_CLI_GLYPHS: 'ascii' } }).stdout, /OK\s+symbols\s+ASCII/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('report aggregates ranges, models and a 14-day sparkline in both languages', async () => {
  const now = Date.parse('2026-11-23T12:00:00');
  const record = simulate([[0, payload('idle', 0, 0)], [1000, payload('working', 0, 0)], [4000, payload('working', 9000, 1000, usage(3000, 1000, 6000))], [5000, payload('idle', 9000, 1000, usage(3000, 1000, 6000))]], now - 3600000);
  const report = buildReport({ records: [record], current: record, isCurrent: true, now });
  assert.equal(report.ranges.today.input + report.ranges.today.output, 10000);
  assert.equal(report.ranges.week.conversations, 1);
  assert.equal(report.daily.length, 14); assert.equal(report.daily[13], 10000);
  for (const language of ['en', 'zh-CN']) {
    const text = renderReport(report, { language });
    assert.match(text, language === 'en' ? /Today\s+10K\s+67%/ : /今天\s+10K\s+67%/);
    assert.match(text, /Gemini 3\.5 Flash \(High\)\s+10K/);
  }
  assert.equal(sparkline([0, 1, 8]), '·▁█');
  assert.equal(sparkline([0, 1, 8], true), '.:@');
  const empty = await usageText({ dir: join(tmpdir(), 'pulse-missing-dir'), language: 'zh-CN' });
  assert.match(empty, /暂无用量记录/);
});

test('ledger separates dIn from request.input, gates incomplete cache/output, and guards prototype keys', () => {
  const start = Date.parse('2026-11-23T10:00:00');
  const day = dayKey(start);
  const record = simulate([
    [0, payload('idle', 0, 0)],
    // dIn = 5000 (cumulative includes cached tokens), while request.input (uncached) is only 300.
    [1000, payload('working', 5000, 200, usage(300, 200, 4500, 200), { model: { display_name: 'Claude Sonnet 4.6' } })],
    // Incomplete request: cacheRead is null -> increments requests/uncached/requestOutput, NOT cacheBase or priceBands.
    [2000, payload('working', 5500, 300, { input_tokens: 500, output_tokens: 100, cache_read_input_tokens: null, cache_creation_input_tokens: 50 }, { model: { display_name: 'Claude Sonnet 4.6' } })],
    // Incomplete output: cacheComplete is true, but output is null -> updates cacheBase, NOT priceBands.
    [3000, payload('working', 6100, 300, { input_tokens: 200, output_tokens: null, cache_read_input_tokens: 400, cache_creation_input_tokens: 0 }, { model: { display_name: 'Claude Sonnet 4.6' } })],
    // Prototype-like model names do not pollute Object.prototype or collide with inherited properties.
    [4000, payload('working', 6200, 350, usage(100, 50, 0), { model: { display_name: '__proto__' } })],
    [5000, payload('idle', 6300, 400, usage(100, 50, 0), { model: { display_name: 'constructor' } })],
  ], start);
  const sonnet = record.days[day].models['Claude Sonnet 4.6'];
  assert.equal(sonnet.input, 6100);
  assert.equal(sonnet.output, 300);
  assert.equal(sonnet.requests, 3);
  assert.equal(sonnet.uncached, 1000);
  assert.equal(sonnet.requestOutput, 300);
  assert.equal(sonnet.cacheRead, 4900);
  assert.equal(sonnet.cacheWrite, 200);
  assert.equal(sonnet.cacheBase, 5600);
  assert.deepEqual(sonnet.priceBands, { b0: { uncached: 300, cacheRead: 4500, cacheWrite: 200, output: 200, requests: 1 } });
  assert.equal(({}).requests, undefined);
  assert.equal(Object.hasOwn(record.days[day].models, '__proto__'), true);
  assert.equal(Object.hasOwn(record.days[day].models, 'constructor'), true);
  // Estimated cost prices ONLY the complete request (300*3 + 4500*0.3 + 200*3.75 + 200*15)/1e6 = 0.006, not dIn=6100.
  const report = buildReport({ records: [record], current: record, isCurrent: true, now: start + 10000 });
  const expected = (300 * 3 + 4500 * 0.3 + 200 * 3.75 + 200 * 15) / 1e6;
  assert.ok(Math.abs(report.ranges.today.modelStats['Claude Sonnet 4.6'].estimatedCost - expected) < 1e-12);
});

test('missing current_usage between identical snapshots does not double the price', () => {
  const sample = usage(300, 20, 700);
  const record = simulate([
    [0, payload('idle', 0, 0)], [1000, payload('working', 1000, 20, sample)],
    [2000, payload('idle', 1000, 20)], [3000, payload('working', 1000, 20, sample)],
  ]);
  const day = Object.values(record.days)[0];
  assert.equal(day.requests, 1);
  assert.equal(day.models[record.model].priceBands.b0.requests, 1);
});

test('banded pricing matches exact longAt step-up boundaries (100K/200K/272K) and date transitions', () => {
  const start = Date.parse('2026-11-30T10:00:00');
  const nextDay = Date.parse('2026-12-01T10:00:00');
  const cases = [
    ['Claude Haiku 5.5', [usage(50000, 10000, 50000), usage(50001, 10000, 50000)],
      (50000 * 0.1 + 50000 * 0.01 + 10000 * 0.5) / 1e6 + (50001 * 0.5 + 50000 * 0.05 + 10000 * 2.5) / 1e6],
    ['Gemini 3.5 Pro', [usage(100000, 10000, 100000), usage(100001, 10000, 100000)],
      (100000 * 2 + 100000 * 0.2 + 10000 * 12) / 1e6 + (100001 * 4 + 100000 * 0.4 + 10000 * 18) / 1e6],
    ['GPT 5.4', [usage(72000, 10000, 200000), usage(72001, 10000, 200000)],
      (72000 * 2.5 + 200000 * 0.25 + 10000 * 15) / 1e6 + (72001 * 5 + 200000 * 0.5 + 10000 * 22.5) / 1e6],
  ];
  for (const [modelName, [reqEq, reqGt], expected] of cases) {
    const rec = simulate([
      [0, payload('idle', 0, 0, null, { model: { display_name: modelName } })],
      [1000, payload('working', 200000, 10000, reqEq, { model: { display_name: modelName } })],
      [2000, payload('idle', 500000, 20000, reqGt, { model: { display_name: modelName } })],
    ], start);
    const report = buildReport({ records: [rec], current: rec, isCurrent: true, now: start + 5000 });
    assert.ok(Math.abs(report.conversation.estimatedCost - expected) < 1e-12, `${modelName}: ${report.conversation.estimatedCost} vs ${expected}`);
    assert.ok(Math.abs(report.ranges.today.estimatedCost - expected) < 1e-12);
  }
  // Date-dependent intro -> flat pricing on 2026-12-01 for Gemini 4 Carbon.
  const dateRec = simulate([
    [0, payload('idle', 0, 0, null, { model: { display_name: 'Gemini 4 Carbon' } })],
    [1000, payload('working', 100000, 10000, usage(100000, 10000, 0), { model: { display_name: 'Gemini 4 Carbon' } })],
    [nextDay - start, payload('idle', 300000, 30000, usage(200000, 20000, 0), { model: { display_name: 'Gemini 4 Carbon' } })],
  ], start);
  const dateReport = buildReport({ records: [dateRec], current: dateRec, isCurrent: true, now: nextDay + 5000 });
  assert.ok(Math.abs(dateReport.ranges.today.estimatedCost - 1.2) < 1e-12);
  assert.ok(Math.abs(dateReport.conversation.estimatedCost - 1.5) < 1e-12);
});

test('legacy { input, output } records stay backwards-compatible without faking $0, and top-4 shares use all models', () => {
  const now = Date.parse('2026-11-23T12:00:00');
  const today = dayKey(now);
  const legacyRecord = {
    schema: 1, key: conversationKey('legacy-conv'), model: 'Gemini 3.5 Flash (High)', modelId: null,
    firstSeen: now - 5000, lastSeen: now - 1000, baseline: { input: 0, output: 0, cost: null },
    last: { t: now - 1000, state: 'idle', input: 1000, output: 500, cost: null, usage: ',,,' },
    totals: { input: 1000, output: 500, cost: null, estimated: false }, request: null, context: null, quotas: null,
    observed: { input: 1000, output: 500, cacheRead: 0, cacheBase: 0, cost: 0, requests: 0 }, genMs: 0,
    days: {
      [today]: {
        input: 1000, output: 500, cacheRead: 0, cacheBase: 0, cost: 0, requests: 0,
        models: {
          'Legacy Model A': { input: 200, output: 100 },
          'Legacy Model B': { input: 200, output: 100 },
          'Legacy Model C': { input: 200, output: 100 },
          'Legacy Model D': { input: 200, output: 100 },
          'Legacy Model E': { input: 200, output: 100 },
        },
      },
    },
    turn: null, lastTurn: null,
  };
  const report = buildReport({ records: [legacyRecord], current: legacyRecord, isCurrent: true, now });
  assert.equal(report.conversation.estimatedCost, null);
  assert.equal(report.ranges.today.estimatedCost, null);
  assert.equal(report.ranges.week.models['Legacy Model A'], 300);
  assert.deepEqual(report.ranges.week.modelStats['Legacy Model A'], {
    tokens: 300, requests: 0, cacheRead: 0, cacheBase: 0, cacheRate: null, estimatedCost: null,
  });
  const text = renderReport(report, { language: 'en' });
  assert.doesNotMatch(text, /\$0/);
  // Each of 5 equal models is 20% of total (not 25% of top 4).
  assert.match(text, /Legacy Model A\s+300\s+██░░░░░░░░ 20%\s+Cache --\s+--/);
  assert.doesNotMatch(text, /Legacy Model E/);
});

test('cost rendering handles positive host cost, zero host cost, and null host cost across 3 languages and ASCII/JSON', () => {
  const now = Date.parse('2026-11-23T12:00:00');
  const makeRec = (id, costObj) => {
    let rec = null;
    const key = conversationKey(id);
    rec = update(rec, normalize(payload('idle', 0, 0, null, {
      conversation_id: id, session_id: id, model: { display_name: 'Claude Sonnet 4.6' },
      ...(costObj ? { cost: costObj } : {}),
    })), key, now - 5000).record;
    rec = update(rec, normalize(payload('idle', 150000, 10000, usage(100000, 10000, 50000), {
      conversation_id: id, session_id: id, model: { display_name: 'Claude Sonnet 4.6' },
      ...(costObj ? { cost: { ...costObj, total_usd: costObj.total_usd === 0 ? 0 : (costObj.total_usd ?? null) } } : {}),
    })), key, now - 1000).record;
    return rec;
  };

  // Positive host cost (exact $1.23 delta from 0 -> 1.23)
  let recPos = update(null, normalize(payload('idle', 0, 0, null, {
    conversation_id: 'pos', session_id: 'pos', model: { display_name: 'Claude Sonnet 4.6' }, cost: { total_usd: 0, estimated: false },
  })), conversationKey('pos'), now - 5000).record;
  recPos = update(recPos, normalize(payload('idle', 150000, 10000, usage(100000, 10000, 50000), {
    conversation_id: 'pos', session_id: 'pos', model: { display_name: 'Claude Sonnet 4.6' }, cost: { total_usd: 1.23, estimated: false },
  })), conversationKey('pos'), now - 1000).record;
  const posText = renderReport(buildReport({ records: [recPos], current: recPos, isCurrent: true, now }), { language: 'en' });
  assert.match(posText, /Cost\s+\$1\.23/);
  assert.match(posText, /Today\s+160K\s+33%\s+\$1\.23/);

  // Zero host cost and null host cost both fall back to estimated cost (~$0.47).
  for (const [id, costObj] of [['zero', { total_usd: 0 }], ['null', null]]) {
    const rec = makeRec(id, costObj);
    const report = buildReport({ records: [rec], current: rec, isCurrent: true, now });
    for (const [language, estLabel, cacheLabel] of [['en', 'Est. cost', 'Cache'], ['zh-CN', '估算费用', '缓存'], ['zh-TW', '預估費用', '快取']]) {
      const unicode = renderReport(report, { language, color: false, ascii: false });
      const ascii = renderReport(report, { language, color: false, ascii: true });
      const colored = renderReport(report, { language, color: true, ascii: false });
      assert.match(unicode, new RegExp(`${estLabel}\\s+≈\\$0\\.47`));
      assert.match(unicode, new RegExp(`${cacheLabel} 33%\\s+≈\\$0\\.47`));
      assert.match(ascii, new RegExp(`${estLabel}\\s+~\\$0\\.47`));
      assert.doesNotMatch(ascii, /[█░▁-▇·●↑↓≈↻─…]/);
      const uLines = unicode.split('\n'), aLines = ascii.split('\n'), cLines = colored.split('\n');
      assert.equal(aLines.length, uLines.length);
      uLines.forEach((line, idx) => {
        assert.equal(displayWidth(aLines[idx]), displayWidth(line));
        assert.equal(cLines[idx].replace(/\x1b\[[\d;]*m/g, ''), line);
      });
    }
  }
});

test('usage CLI --json keeps top-level { ranges, daily, conversation } without ANSI, paths, or raw IDs', () => {
  const now = Date.now();
  const dir = mkdtempSync(join(tmpdir(), 'pulse-usage-json-'));
  try {
    let rec = update(null, normalize(payload('idle', 0, 0, null, {
      conversation_id: ID, session_id: ID, model: { display_name: 'Claude Sonnet 4.6' },
    })), conversationKey(ID), now - 5000).record;
    rec = update(rec, normalize(payload('idle', 150000, 10000, usage(100000, 10000, 50000), {
      conversation_id: ID, session_id: ID, model: { display_name: 'Claude Sonnet 4.6' },
    })), conversationKey(ID), now - 1000).record;
    save(dir, rec);
    const res = spawnSync(process.execPath, [usageCli, '--json'], {
      encoding: 'utf8', env: { ...process.env, AG_PULSE_CLI_DATA: dir },
    });
    assert.equal(res.status, 0, res.stderr || String(res.error || ''));
    assert.doesNotMatch(res.stdout, /\x1b|12345678-abcd/);
    const parsed = JSON.parse(res.stdout);
    assert.deepEqual(Object.keys(parsed).sort(), ['conversation', 'daily', 'ranges']);
    assert.equal(typeof parsed.ranges.week.models['Claude Sonnet 4.6'], 'number');
    assert.equal(parsed.ranges.week.modelStats['Claude Sonnet 4.6'].requests, 1);
    assert.ok(parsed.ranges.week.estimatedCost > 0.46 && parsed.ranges.week.estimatedCost < 0.47);
    assert.ok(parsed.conversation.estimatedCost > 0.46 && parsed.conversation.estimatedCost < 0.47);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('unknown models and ambiguous short model aliases yield null estimatedCost', () => {
  const now = Date.parse('2026-11-23T12:00:00');
  const rec = simulate([
    [0, payload('idle', 0, 0)],
    [1000, payload('working', 1000, 100, usage(1000, 100, 0), { model: { display_name: 'Unknown Custom Model' } })],
    [2000, payload('working', 2100, 200, usage(1100, 100, 0), { model: { display_name: 'Gemini 4 Carbon' } })],
    [3000, payload('working', 3300, 300, usage(1200, 100, 0), { model: { display_name: 'Gemini 5 Carbon' } })],
    [4000, payload('idle', 4600, 400, usage(1300, 100, 0), { model: { display_name: 'Carbon' } })],
  ], now - 10000);
  const report = buildReport({ records: [rec], current: rec, isCurrent: true, now });
  assert.equal(report.ranges.today.modelStats['Unknown Custom Model'].estimatedCost, null);
  assert.equal(report.ranges.today.modelStats['Carbon'].estimatedCost, null);
  assert.ok(report.ranges.today.modelStats['Gemini 4 Carbon'].estimatedCost > 0);
});

test('renderReport sanitizes persisted ledger escape sequences and handles prototype quota IDs safely', () => {
  const now = Date.parse('2026-11-23T12:00:00');
  const rec = simulate([
    [0, payload('idle', 0, 0)],
    [1000, payload('idle', 1000, 100, usage(1000, 100, 0), { model: { display_name: 'CleanModel' } })],
  ], now - 5000);
  // Simulate tampered persisted ledger fields with OSC/CSI escapes and prototype quota ID.
  rec.model = 'Evil\x1b]52;c;AAAA\x07Model\x1b[31m';
  const day = Object.keys(rec.days)[0];
  rec.days[day].models = { 'Bad\x1b]8;;https://evil.test\x07Link': { input: 400, output: 100 } };
  rec.quotas = {
    savedAt: now - 1000,
    items: [
      { id: 'toString', remaining: 50, disabled: false },
      { id: 'custom\x1b[2Jbucket', remaining: 80, disabled: false },
    ],
  };
  const report = buildReport({ records: [rec], current: rec, isCurrent: true, now });
  const text = renderReport(report, { language: 'en', color: false });
  assert.equal(text.includes('\x1b'), false, 'output must not contain raw escape sequences');
  assert.ok(text.includes('EvilModel'));
  assert.ok(text.includes('BadLink'));
  assert.ok(text.includes('custombucket'));
});
