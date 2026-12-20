import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, symlink, writeFile, appendFile, rm, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { UsageLedger, DesktopUsage, LOCAL_SCOPE, CLI_SCOPE } from '../usage.mjs';
import { CliUsageCollector, cliRequestId, toCliUsageRow } from '../cli-usage.mjs';
import { streamTranscriptMetricRows } from '../transcript.mjs';

const hash = v => createHash('sha256').update(v).digest('hex');

async function makeCliTranscript(brainRoot, uuid, lines) {
  const dir = join(brainRoot, uuid, '.system_generated', 'logs');
  await mkdir(dir, { recursive: true });
  const file = join(dir, 'transcript.jsonl');
  await writeFile(file, lines.map(l => typeof l === 'string' ? l : JSON.stringify(l)).join('\n') + '\n', 'utf8');
  return file;
}

function makeFakeStore(identity = null, groups = []) {
  return {
    identity,
    epoch: 1,
    quota: groups,
    client: { reader: { summaries: {} } },
    sessions: new Map(),
    usagePersistenceError: false,
    async listConversations() { return []; },
  };
}

test('CliUsageCollector imports transcript.jsonl idempotently, streams appends, and never leaks prompt text', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ag-cli-usage-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const brainRoot = join(root, 'brain');
  const ledgerDir = join(root, 'usage-v1');
  const uuid = '11111111-2222-4333-8444-555555555555';
  const SECRET = 'TOP_SECRET_PROMPT_SENTINEL_998877';

  const file = await makeCliTranscript(brainRoot, uuid, [
    { step_index: 0, type: 'USER_INPUT', created_at: '2026-12-10T08:00:00Z', content: SECRET },
    { step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-12-10T08:01:00Z', model: 'gemini-4-neon-high', input_tokens: 1000, cache_read_tokens: 5000, output_tokens: 300, content: SECRET, thinking: SECRET },
    'not valid json {',
    { step_index: 2, type: 'PLANNER_RESPONSE', created_at: '2026-12-10T08:02:00Z', model: 'gemini-4-neon-high', input_tokens: 0, cache_read_tokens: 0, output_tokens: 0 },
  ]);

  const ledger = new UsageLedger(ledgerDir);
  const collector = new CliUsageCollector(ledger, { brainRoot });
  await collector.sync({ force: true });

  const cliSummary = await ledger.summary(CLI_SCOPE, Date.parse('2026-12-10T12:00:00Z'));
  assert.equal(cliSummary.accountKey, 'cli-local');
  assert.equal(cliSummary.cliAvailable, true);
  assert.equal(cliSummary.requests, 1);
  assert.equal(cliSummary.totalTokens, 6300);
  assert.equal(cliSummary.days.length, 1);
  assert.equal(cliSummary.days[0].date, '2026-12-10');

  // Verify no prompt text leaked into CLI_SCOPE ledger or checkpoint files.
  const cliFiles = await readdir(join(ledgerDir, CLI_SCOPE));
  for (const name of cliFiles) {
    const raw = await readFile(join(ledgerDir, CLI_SCOPE, name), 'utf8');
    assert.ok(!raw.includes(SECRET), `Secret leaked in ${name}`);
    assert.ok(!raw.includes(uuid), `Raw UUID leaked in ${name}`);
  }

  // Re-syncing without changes is idempotent.
  await collector.sync({ force: true });
  const cliSummary2 = await ledger.summary(CLI_SCOPE, Date.parse('2026-12-10T12:00:00Z'));
  assert.equal(cliSummary2.totalTokens, 6300);
  assert.equal(cliSummary2.requests, 1);

  // Appending a new step incrementally updates totals.
  await appendFile(file, JSON.stringify({
    step_index: 3, type: 'PLANNER_RESPONSE', created_at: '2026-12-10T08:05:00Z',
    model: 'claude-sonnet-4-6', input_tokens: 400, cache_read_tokens: 2000, cache_write_tokens: 100, output_tokens: 250,
  }) + '\n', 'utf8');
  await collector.sync({ force: true });
  const cliSummary3 = await ledger.summary(CLI_SCOPE, Date.parse('2026-12-10T12:00:00Z'));
  assert.equal(cliSummary3.requests, 2);
  assert.equal(cliSummary3.totalTokens, 6300 + 2750);

  await rm(ledger.file(CLI_SCOPE, uuid));
  await collector.sync({ force: true });
  assert.equal(JSON.parse(await readFile(ledger.file(CLI_SCOPE, uuid))).records.length, 2);

  // Truncating/deleting log does NOT subtract recorded usage.
  await rm(file);
  await collector.sync({ force: true });
  const cliSummary4 = await ledger.summary(CLI_SCOPE, Date.parse('2026-12-10T12:00:00Z'));
  assert.equal(cliSummary4.totalTokens, 6300 + 2750);
  collector.dispose();
});

test('CLI_SCOPE is isolated from Current account, accountsCount, unattributedRequests, quota windows, and remote all-local', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ag-cli-iso-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const ledgerDir = join(root, 'usage-v1');
  const ledger = new UsageLedger(ledgerDir);
  const accountA = hash('acct-A');
  const now = Date.parse('2026-12-10T10:00:00Z');
  const sharedReqId = hash('shared-req-collision');

  // Seed Account A and LOCAL_SCOPE desktop records.
  await ledger.ingestRows(accountA, 'aaaaaaaa-1111-4111-8111-111111111111', [{
    id: sharedReqId, at: now - 3600000, model: 'Gemini 4 Neon (High)',
    uncached: 1000, cacheRead: 2000, cacheWrite: 0, output: 500, partial: false, timeBasis: 'request-start',
  }]);
  await ledger.ingestRows(LOCAL_SCOPE, 'bbbbbbbb-2222-4222-8222-222222222222', [{
    id: hash('local-only-req'), at: now - 7200000, model: 'Gemini 4 Neon (High)',
    uncached: 200, cacheRead: 300, cacheWrite: 0, output: 100, partial: false, timeBasis: 'request-start',
  }]);

  const groups = [{
    id: 'gemini', name: 'Gemini',
    windows: { '5h': { available: true, remaining: 0.8, resetAt: new Date(now + 3600000).toISOString() } },
  }];
  const beforeAccount = await ledger.summary(accountA, now, { groups, quotaAccount: accountA });
  const beforeAll = await ledger.summary('all', now, { groups, quotaAccount: accountA });
  assert.equal(await ledger.countAccounts(), 1);

  // Now add CLI_SCOPE records, including one with an intentionally colliding request_id.
  await ledger.ingestRows(CLI_SCOPE, 'cccccccc-3333-4333-8333-333333333333', [
    { id: sharedReqId, at: now - 1800000, model: 'Gemini 4 Neon (High)', uncached: 5000, cacheRead: 10000, cacheWrite: 0, output: 1000, partial: false, timeBasis: 'cli-transcript' },
    { id: cliRequestId('cccccccc-3333-4333-8333-333333333333', 1), at: now - 900000, model: 'Claude Sonnet 4.6', uncached: 100, cacheRead: 900, cacheWrite: 0, output: 200, partial: false, timeBasis: 'cli-transcript' },
  ]);

  // Account count must STILL be 1 (CLI_SCOPE is not an authenticated account).
  assert.equal(await ledger.countAccounts(), 1);

  // Current account must be 100% invariant (totals, unattributedRequests, quota windows).
  const afterAccount = await ledger.summary(accountA, now, { groups, quotaAccount: accountA });
  assert.equal(afterAccount.totalTokens, beforeAccount.totalTokens);
  assert.equal(afterAccount.requests, beforeAccount.requests);
  assert.equal(afterAccount.unattributedRequests, beforeAccount.unattributedRequests);
  assert.equal(afterAccount.quotaWindows['gemini:5h']?.observedTokens, beforeAccount.quotaWindows['gemini:5h']?.observedTokens);

  // All local (with includeCli=true) = Desktop + CLI (colliding ID does NOT overwrite desktop row).
  const afterAll = await ledger.summary('all', now, { groups, quotaAccount: accountA, includeCli: true });
  assert.equal(afterAll.totalTokens, beforeAll.totalTokens + 16000 + 1200);
  assert.equal(afterAll.accountsCount, 1);
  assert.equal(afterAll.cliAvailable, true);
  assert.equal(afterAll.quotaWindows['gemini:5h']?.observedTokens, beforeAll.quotaWindows['gemini:5h']?.observedTokens);

  // Remote/IDE all-local (includeCli=false) excludes CLI completely and reports cliAvailable=false.
  const remoteAll = await ledger.summary('all', now, { groups, quotaAccount: accountA, includeCli: false });
  assert.equal(remoteAll.totalTokens, beforeAll.totalTokens);
  assert.equal(remoteAll.cliAvailable, false);

  // CLI view alone has only CLI tokens and no quota windows.
  const cliOnly = await ledger.summary(CLI_SCOPE, now, { groups, quotaAccount: accountA, includeCli: true });
  assert.equal(cliOnly.totalTokens, 16000 + 1200);
  assert.equal(cliOnly.accountKey, 'cli-local');
  assert.equal(cliOnly.quotaWindows, undefined);
});

test('DesktopUsage snapshot handles cliAvailable dynamically and falls back cleanly when CLI data is absent', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ag-cli-snap-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const brainRoot = join(root, 'brain');
  const ledgerDir = join(root, 'usage-v1');
  const ledger = new UsageLedger(ledgerDir);
  const collector = new CliUsageCollector(ledger, { brainRoot });
  const store = makeFakeStore(hash('acct-1'));
  const usage = new DesktopUsage(store, ledger, { host: 'app', cliCollector: collector, includeCli: true });

  // No CLI data yet -> cliAvailable is false, requesting 'cli' falls back to 'local' while keeping requestedScope='cli'.
  const emptySnap = await usage.snapshot({ sync: false, scope: 'cli' });
  assert.equal(emptySnap.cliAvailable, false);
  assert.equal(emptySnap.scope, 'local');
  assert.equal(emptySnap.requestedScope, 'cli');
  assert.equal(emptySnap.accountKey, 'all-local');

  // Add a CLI transcript and sync -> cliAvailable becomes true and scope='cli' succeeds!
  await makeCliTranscript(brainRoot, '22222222-3333-4444-8555-666666666666', [
    { step_index: 0, type: 'PLANNER_RESPONSE', created_at: '2026-12-10T09:00:00Z', model: 'gemini-4-neon-high', input_tokens: 500, cache_read_tokens: 1500, output_tokens: 200 },
  ]);
  await collector.sync({ force: true });
  const cliSnap = await usage.snapshot({ sync: false, scope: 'cli' });
  assert.equal(cliSnap.cliAvailable, true);
  assert.equal(cliSnap.scope, 'cli');
  assert.equal(cliSnap.accountKey, 'cli-local');
  assert.equal(cliSnap.totalTokens, 2200);
  assert.deepEqual(cliSnap.quotaWindows, {});

  // Even when viewing 'account' scope, cliAvailable is still reported as true!
  const acctSnap = await usage.snapshot({ sync: false, scope: 'account' });
  assert.equal(acctSnap.cliAvailable, true);
  assert.equal(acctSnap.scope, 'account');
  assert.equal(acctSnap.totalTokens, 0);

  // Remote context sharing the same ledger must report cliAvailable=false and fall back to local.
  const remoteUsage = new DesktopUsage(store, ledger, { host: null, includeCli: false, disposeLedger: false });
  const remoteSnap = await remoteUsage.snapshot({ sync: false, scope: 'cli' });
  assert.equal(remoteSnap.cliAvailable, false);
  assert.equal(remoteSnap.scope, 'local');
  assert.equal(remoteSnap.totalTokens, 0);

  remoteUsage.dispose();
  usage.dispose();
});

test('streamTranscriptMetricRows handles multi-byte UTF-8 and EOF without trailing newline', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ag-cli-utf8-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, 'transcript.jsonl');
  const padding = '中'.repeat(30000); // > 64 KiB UTF-8 to span chunk boundaries
  const line = JSON.stringify({
    step_index: 7, type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', created_at: '2026-12-11T01:02:03Z',
    model: 'gemini-4-neon-high', input_tokens: 123, cache_read_tokens: 456, output_tokens: 78, content: padding,
  });
  await writeFile(file, line, 'utf8'); // intentionally no trailing newline
  const rows = [];
  const res = await streamTranscriptMetricRows(file, { onRow: r => rows.push(r) });
  assert.equal(res.eof, true);
  assert.equal(rows.length, 1);
  const mapped = toCliUsageRow('33333333-4444-4555-8666-777777777777', rows[0]);
  assert.equal(mapped.uncached, 123);
  assert.equal(mapped.cacheRead, 456);
  assert.equal(mapped.output, 78);
  const small = i => JSON.stringify({ step_index: i, type: 'PLANNER_RESPONSE', input_tokens: 1 });
  await appendFile(file, `\n${small(8)}\n${small(9)}\n`);
  const ids = [];
  let cursor = 0;
  for (let i = 0; i < 3; i++) {
    const page = await streamTranscriptMetricRows(file, { startOffset: cursor, maxBytes: 128, maxRows: 1, onRow: r => ids.push(r.index) });
    assert.ok(page.offset > cursor);
    cursor = page.offset;
  }
  assert.deepEqual(ids, [7, 8, 9]);
});

test('a leftover JSON snapshot cannot mask a lost SQLite ledger after restart', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ag-cli-migration-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const brainRoot = join(root, 'brain'), uuid = '11111111-2222-4333-8444-555555555555';
  await makeCliTranscript(brainRoot, uuid, Array.from({ length: 513 }, (_, step_index) => ({
    type: 'PLANNER_RESPONSE', step_index, input_tokens: 1, output_tokens: 2,
  })));
  const ledger = new UsageLedger(root);
  t.after(() => ledger.dispose());
  const first = new CliUsageCollector(ledger, { brainRoot });
  await first.sync();
  first.dispose();
  const file = ledger.file(CLI_SCOPE, uuid);
  assert.ok(JSON.parse(await readFile(file)).records.length < 513);
  await rm(file.replace(/\.json$/, '.sqlite'));
  const restarted = new CliUsageCollector(ledger, { brainRoot });
  t.after(() => restarted.dispose());
  await restarted.sync();
  assert.equal((await ledger.summary(CLI_SCOPE, Date.now(), { maxWaitMs: 5000 })).requests, 513);
});

test('CLI collector rejects a linked usage bucket', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ag-cli-link-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const brainRoot = join(root, 'brain'), target = join(root, 'other');
  await mkdir(target);
  await symlink(target, join(root, CLI_SCOPE), process.platform === 'win32' ? 'junction' : 'dir');
  await makeCliTranscript(brainRoot, '11111111-2222-4333-8444-555555555555', [
    { step_index: 1, type: 'PLANNER_RESPONSE', input_tokens: 1 },
  ]);
  const collector = new CliUsageCollector(new UsageLedger(root), { brainRoot });
  t.after(() => collector.dispose());
  await collector.sync();
  assert.deepEqual(await readdir(target), []);
  assert.equal(collector.status, 'partial');
});

test('hot polling does not swallow a pending continuation', async t => {
  const collector = new CliUsageCollector(new UsageLedger(tmpdir()));
  t.after(() => collector.dispose());
  collector.loadCheckpoint = async () => ({});
  collector.discoverSessions = async () => ({ sessions: [], errors: 0 });
  collector.remaining = [{ uuid: 'pending' }];
  collector.ingestSession = async () => ({ more: false });
  await Promise.all([collector.pollHot(), collector.sync()]);
  assert.equal(collector.remaining.length, 0);
  assert.equal(collector.status, 'ready');
});

test('external CLI refresh records every changed file', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ag-cli-change-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const ledger = new UsageLedger(root);
  await mkdir(join(root, CLI_SCOPE));
  await ledger.refreshExternalCliChanges({ force: true });
  for (const id of ['a', 'b']) await writeFile(join(root, CLI_SCOPE, hash(id) + '.json'), '{}');
  await ledger.refreshExternalCliChanges({ force: true });
  assert.equal(ledger._dirtySources.size, 2);
  await ledger.queueIndex(async () => true, { excludeCli: true });
  assert.equal(ledger._dirtySources.size, 2);
});

test('CLI probe shares the interactive timeout, even if the index queue is blocked', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ag-cli-slow-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const ledger = new UsageLedger(root, { interactive: true });
  const usage = new DesktopUsage(makeFakeStore(), ledger, { includeCli: true });
  t.after(() => usage.dispose());
  ledger.checkCliPresence = () => new Promise(() => {});
  const result = await usage.snapshot({ sync: false, scope: 'account', maxWaitMs: 20 });
  assert.equal(result.cliAvailable, false);
});

test('CLI view uses live account windows even on a cold start', async t => {
  const root = await mkdtemp(join(tmpdir(), 'ag-cli-quota-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const ledger = new UsageLedger(root), identity = hash('active');
  const usage = new DesktopUsage(makeFakeStore(identity), ledger, { includeCli: true });
  t.after(() => usage.dispose());
  ledger._cliAvailable = true;
  ledger._cliPresenceRevision = ledger.revision;
  ledger.summary = async (scope, now, options) => scope === CLI_SCOPE ? {} : { quotaWindows: { active: options.groups[0].reset } };
  for (const reset of [1, 2]) {
    const result = await usage.snapshot({ sync: false, scope: 'cli', groups: [{ reset }] });
    assert.deepEqual(result.quotaWindows, {});
    assert.deepEqual(result.accountQuotaWindows, { active: reset });
  }
});
