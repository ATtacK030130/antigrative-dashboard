import test from 'node:test';
import assert from 'node:assert/strict';
import { MetricsStore } from '../store.mjs';

const id = '11111111-1111-1111-1111-111111111111';
const step = (type, second) => ({ type: `CORTEX_STEP_TYPE_${type}`, metadata: { completedAt: `2026-12-11T12:00:${second}Z` } });
const request = (index, used, second) => ({
  ...(index === null ? {} : { stepIndices: [index] }),
  chatModel: {
    modelDisplayName: 'Gemini 4 Neon', streamingDuration: '2s',
    chatStartMetadata: { createdAt: `2026-12-11T12:00:${second}Z`, contextWindowMetadata: { estimatedTokensUsed: used, maxContextTokens: 100000 } },
    usage: { inputTokens: used, outputTokens: 100, responseId: `r${second}` },
  },
});
const usage = estimatedTokensUsed => ({ update: { contextWindowUsage: { estimatedTokensUsed } } });
function fixture(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-11T12:10:00Z') });
  const status = { value: 'IDLE' }, steps = [step('PLANNER_RESPONSE', '01')], generators = [request(0, 70000, '00')];
  const calls = { stream: [], base: 0 }, samples = [];
  const client = {
    discover: async () => ({ pid: 1 }),
    call: async () => ({}),
    trajectory: async () => ({ status: status.value, trajectory: { cascadeId: id, steps, generatorMetadata: generators } }),
    streamContextWindowUsage: async conversation => { calls.stream.push(conversation); return samples.shift() ?? null; },
    getTokenBase: async () => { calls.base++; return null; },
  };
  const history = { load: async () => null, save: async () => null };
  const store = new MetricsStore(client, { history, background: null, transcripts: null });
  t.after(() => store.dispose());
  return { store, client, calls, samples, steps, generators, status, snapshot: opts => store.snapshot({ conversationId: id, ...opts }) };
}

test('compaction refreshes the bar without another chat, retries a stale frame and shares a fresh sample with composition', async t => {
  const { calls, samples, steps, generators, snapshot } = fixture(t);
  assert.equal((await snapshot()).speed.context.usedTokens, 70000);
  assert.deepEqual(calls.stream, []);
  steps.push(step('CONTEXT_COMPACTION', '04'), step('CHECKPOINT', '05'));
  generators.push(request(1, 72000, '03'));
  samples.push(usage(70000), { contextWindowUsage: { estimatedTokensUsed: '12000', tokenGroups: [{ type: 'TOKEN_TYPE_CHAT_MESSAGES', numTokens: 12000 }] } });
  const waiting = await snapshot({ force: true });
  assert.equal(waiting.speed.context.estimated, false, 'do not publish the previous window as a new estimate');
  assert.deepEqual(calls.stream, [id]);
  await snapshot({ force: true });
  assert.deepEqual(calls.stream, [id], 'even a forced metrics poll respects backoff');
  t.mock.timers.tick(3100);
  const synced = await snapshot({ includeComposition: true });
  assert.equal(synced.speed.context.usedTokens, 12000);
  assert.equal(synced.speed.context.maxTokens, 100000);
  assert.equal(synced.speed.context.usedFraction, 0.12);
  assert.equal(synced.speed.context.estimated, true);
  assert.equal(synced.speed.latestTps, waiting.speed.latestTps);
  assert.deepEqual(synced.speed.tokens, waiting.speed.tokens);
  assert.deepEqual(synced.speed.cache, waiting.speed.cache);
  assert.equal(synced.contextComposition.available, true);
  assert.equal(calls.base, 1);
  t.mock.timers.tick(60000);
  assert.equal((await snapshot()).speed.context.usedTokens, 12000);
  assert.deepEqual(calls.stream, [id, id]);

  steps.push(step('PLANNER_RESPONSE', '07'));
  generators.push(request(null, 15000, '06'));
  const next = await snapshot({ force: true });
  assert.equal(next.speed.context.usedTokens, 15000);
  assert.equal(next.speed.context.estimated, false);
  assert.deepEqual(calls.stream, [id, id]);
});

test('Desktop CHECKPOINT alone refreshes the meter, then the next request restores exact usage (#41)', async t => {
  const { calls, steps, generators, samples, snapshot, status } = fixture(t);
  generators[0] = request(0, 410575, '00');
  generators[0].chatModel.chatStartMetadata.contextWindowMetadata.maxContextTokens = 512000;
  steps.push(step('CHECKPOINT', '02'));
  samples.push(usage('38432'));
  status.value = 'RUNNING';
  assert.equal((await snapshot()).speed.context.usedTokens, 410575);
  assert.deepEqual(calls.stream, []);
  status.value = 'IDLE';
  const { speed } = await snapshot({ force: true });
  assert.equal(speed.context.usedTokens, 38432);
  assert.equal(speed.context.estimated, true);
  assert.equal(speed.context.maxTokens, 512000);
  t.mock.timers.tick(60000);
  assert.equal((await snapshot()).speed.context.usedTokens, 38432);
  assert.deepEqual(calls, { stream: [id], base: 0 });
  steps.push(step('PLANNER_RESPONSE', '04'));
  generators.push(request(2, 40000, '03'));
  const next = await snapshot({ force: true });
  assert.equal(next.speed.context.usedTokens, 40000);
  assert.equal(next.speed.context.estimated, false);
  assert.deepEqual(calls.stream, [id]);
});

test('an ordinary checkpoint keeps its API reading through stale or slightly lower frames', async t => {
  const { calls, steps, samples, generators, snapshot } = fixture(t);
  steps.push(step('CHECKPOINT', '02'));
  generators.push(request(1, 72000, '01'));
  generators[1].chatModel.chatStartMetadata.contextWindowMetadata.estimatedTokensUsed = 90000;
  samples.push(usage(72000), usage(70000), usage(64800));
  for (const delay of [0, 3100, 15100, 60000]) {
    t.mock.timers.tick(delay);
    const { speed } = await snapshot({ force: true });
    assert.equal(speed.context.usedTokens, 72000);
    assert.equal(speed.context.estimated, false);
  }
  assert.deepEqual(calls.stream, [id, id, id]);
});

test('a stale checkpoint frame can be followed by a real drop; explicit compaction still accepts a small drop', async t => {
  const { steps, samples, snapshot, calls } = fixture(t);
  steps.push(step('CHECKPOINT', '02'));
  samples.push(usage(69000), usage(20000), usage(19000));
  assert.equal((await snapshot()).speed.context.usedTokens, 70000);
  t.mock.timers.tick(3100);
  assert.equal((await snapshot()).speed.context.usedTokens, 20000);
  steps.push(step('COMPACTION', '04'), step('CHECKPOINT', '05'));
  assert.equal((await snapshot({ force: true })).speed.context.usedTokens, 19000);
  assert.equal(calls.stream.length, 3);
});

test('a post-compaction probe is shared across concurrent snapshots and stops after three attempts', async t => {
  const { client, calls, steps, snapshot } = fixture(t);
  steps.push(step('COMPACTION', '04'));
  let complete;
  client.streamContextWindowUsage = conversation => {
    calls.stream.push(conversation);
    if (calls.stream.length === 1) return new Promise(resolve => { complete = resolve; });
    return Promise.resolve(null);
  };
  const one = snapshot({ force: true }), two = snapshot({ force: true });
  while (!complete) await new Promise(resolve => setImmediate(resolve));
  complete(usage(70000));
  await Promise.all([one, two]);
  assert.deepEqual(calls.stream, [id]);
  for (const delay of [3100, 15100, 60000]) {
    t.mock.timers.tick(delay);
    assert.equal((await snapshot({ force: true })).speed.context.usedTokens, 70000);
  }
  assert.deepEqual(calls.stream, [id, id, id]);
});

test('consecutive compactions ignore the old estimate and empty stream frames', async t => {
  const { steps, samples, snapshot, calls } = fixture(t);
  steps.push(step('COMPACTION', '04'));
  samples.push(usage(30000), usage(30000), usage(0), usage(9000));
  assert.equal((await snapshot()).speed.context.usedTokens, 30000);
  steps.push(step('COMPACTION', '06'));
  assert.equal((await snapshot({ force: true })).speed.context.usedTokens, 30000);
  t.mock.timers.tick(3100);
  await snapshot({ force: true });
  t.mock.timers.tick(15100);
  assert.equal((await snapshot({ force: true })).speed.context.usedTokens, 9000);
  assert.equal(calls.stream.length, 4);
});

test('scalar compaction samples do not prevent an explicit composition lookup', async t => {
  const { steps, samples, snapshot, calls } = fixture(t);
  steps.push(step('COMPACTION', '04'));
  samples.push(usage(12000), { contextWindowUsage: { estimatedTokensUsed: 12000, tokenGroups: [{ type: 'TOKEN_TYPE_CHAT_MESSAGES', numTokens: 12000 }] } });
  assert.equal((await snapshot()).speed.context.usedTokens, 12000);
  assert.equal((await snapshot({ includeComposition: true })).contextComposition.available, true);
  assert.equal(calls.stream.length, 2);
});

test('a late compacted frame cannot override a newer ordinary request', async t => {
  const { steps, generators, snapshot, client } = fixture(t);
  steps.push(step('COMPACTION', '04'));
  let complete;
  client.streamContextWindowUsage = () => new Promise(resolve => { complete = resolve; });
  const pending = snapshot();
  while (!complete) await new Promise(resolve => setImmediate(resolve));
  steps.push(step('PLANNER_RESPONSE', '07'));
  generators.push(request(2, 15000, '06'));
  assert.equal((await snapshot({force:true})).speed.context.usedTokens, 15000);
  complete(usage(9000));
  assert.equal((await pending).speed.context.usedTokens, 15000);
  const { speed } = await snapshot();
  assert.equal(speed.context.usedTokens, 15000);
  assert.equal(speed.context.estimated, false);
});
