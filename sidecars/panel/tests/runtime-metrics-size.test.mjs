import test from 'node:test';
import assert from 'node:assert/strict';
import { RuntimeUi } from '../../../compat/runtime-ui.mjs';

const LIMIT = 1_048_576;
const conversationId = '11111111-1111-1111-1111-111111111111';
const speed = Object.freeze({ conversationId, requests: 43, contextTrend: { points: [{ tokens: 15 }] } });
const metrics = {
  connection: 'live', speed, groups: [{ id: 'gemini' }],
  preferences: { usageScope: 'account' }, theme: { mode: 'dark' },
};
const usage = Object.freeze({
  accountKey: 'one', activeAccountKey: 'one', scope: 'account', accountAvailable: true,
  today: '2026-12-14', todayTokens: 14, weekTokens: 88, monthTokens: 1034, totalTokens: 2001,
  requests: 12, quotaWindows: { 'gemini:weekly': { observedTokens: 1034 } },
  models: ['gemini'], days: [{ date: '2026-12-14', models: { gemini: { total: 14, requests: 1 } } }],
});

// Exercise the same binding response as App and IDE, including exact CDP context routing.
async function request(result, input = { conversationId }, type = 'metrics') {
  const targetContext = { port: 12345 };
  const calls = [];
  const ui = new RuntimeUi({
    snapshot: async (args, target) => {
      calls.push({ args, target });
      return result;
    },
    preferences: { get: async () => result },
  });
  const replies = [];
  const connection = {
    contexts: new Set([17]), inflight: 0, generation: 1, targetContext,
    command: async (method, params) => replies.push({ method, ...params }),
  };
  await ui.event(connection, { method: 'Runtime.bindingCalled', params: {
    name: ui.binding, executionContextId: 17, payload: JSON.stringify({ id: 4, type, input }),
  } });
  if (type === 'metrics') assert.deepEqual(calls, [{ args: { conversationId: null, force: false, ...input }, target: targetContext }]);
  assert.equal(connection.inflight, 0);
  assert.equal(replies.length, 1);
  const [{ method, expression, contextId }] = replies;
  assert.equal(method, 'Runtime.evaluate');
  assert.equal(contextId, 17);
  const prefix = 'window.__agPulseRuntimeBridge?.resolve(4,';
  assert.ok(expression.startsWith(prefix) && expression.endsWith(')'));
  const encoded = expression.slice(prefix.length, -1);
  assert.ok(encoded.length <= LIMIT);
  return JSON.parse(encoded);
}

test('5k and 20k history entries stay available to the store without entering inline metrics', async () => {
  const current = { ...metrics, usage, fullContextTrend: { points: [{ tokens: 50 }] } };
  for (const count of [5000, 20000]) {
    const conversations = Object.freeze(Array.from({ length: count }, (_, i) => ({
      id: String(i).padStart(8, '0') + conversationId.slice(8), title: '会话'.repeat(20),
      modifiedAt: '2026-12-14T00:00:00.000Z', status: 'CASCADE_RUN_STATUS_IDLE',
      stepCount: 200, lastUserInputStepIndex: 150,
    })));
    const snapshot = Object.freeze({ ...current, conversations });
    assert.ok(JSON.stringify(snapshot).length > LIMIT);
    for (let i = 0; i < 2; i++) assert.deepEqual(await request(snapshot), current);
    assert.equal(snapshot.conversations.length, count);
  }
});

test('the bridge skips history before serialization and sends the exact checked payload once', async () => {
  let encodes = 0;
  const result = await request({
    ...metrics,
    conversations: { toJSON() { throw Error('Unused history was serialized'); } },
    speed: { toJSON() { encodes++; return speed; } },
  });
  assert.deepEqual(result, metrics);
  assert.equal(encodes, 1);
});

test('oversize expanded and base trends shed only optional points, retaining normal usage', async () => {
  const huge = { points: [{ model: 'x'.repeat(LIMIT) }] };
  const full = Object.freeze({ ...metrics, usage, fullContextTrend: huge });
  assert.deepEqual(await request(full, { conversationId, includeComposition: true }), { ...metrics, usage });
  const largeSpeed = Object.freeze({ ...speed, contextTrend: huge });
  const { contextTrend, ...withoutTrend } = speed;
  assert.deepEqual(await request({ ...metrics, usage, speed: largeSpeed }), { ...metrics, usage, speed: withoutTrend });
});

test('oversize usage keeps real totals and quota windows without returning partial or zero-filled charts', async () => {
  const { days, models, ...summary } = usage;
  const hugeDay = { date: usage.today, models: { ['m'.repeat(LIMIT)]: { total: 14 } } };
  for (const [input, scope, activeAccountKey] of [
    [{ conversationId, usageSync: true }, 'account', 'one'],
    [{ usageOnly: true, usageScope: 'local' }, 'local', 'two'],
  ]) {
    const current = { ...summary, scope, activeAccountKey, accountKey: scope === 'local' ? 'all-local' : activeAccountKey };
    const oversized = Object.freeze({ ...current, days: [hugeDay], models });
    const result = await request({ ...metrics, usage: oversized }, input);
    assert.deepEqual(result, { ...metrics, usage: { ...current, detailsUnavailable: true } });
    assert.equal(oversized.days[0], hugeDay);
  }
  assert.deepEqual(await request({ ...metrics, usage }), { ...metrics, usage });
});

test('response cap is inclusive in UTF-16 units and non-metrics responses keep their original fields', async () => {
  const exact = { ...metrics, usage, note: '' };
  const remaining = LIMIT - JSON.stringify(exact).length;
  exact.note = '🟣'.repeat(Math.floor(remaining / 2)) + 'x'.repeat(remaining % 2);
  assert.equal(JSON.stringify(exact).length, LIMIT);
  assert.deepEqual(await request(exact), exact);
  const oversizedCore = { connection: 'live', note: 'x'.repeat(LIMIT) };
  assert.deepEqual(await request(oversizedCore), { connection: 'offline', error: 'Metrics response too large', speed: null, groups: [] });
  const other = { conversations: ['preserved'], language: 'zh-CN' };
  assert.deepEqual(await request(other, {}, 'preferences'), other);
  assert.equal((await request(oversizedCore, {}, 'preferences')).error, 'Metrics response too large');
});
