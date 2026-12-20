// Native read-only CLI transcript usage collector for the desktop App sidecar.
// Streams ~/.gemini/antigravity-cli/brain/<uuid>/.system_generated/logs/transcript.jsonl
// projecting only numeric token metadata (never prompt/reply text) into CLI_SCOPE.
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, opendir, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import { formatModelName } from './context.mjs';
import { cliTranscriptBrainRoot, streamTranscriptMetricRows } from './transcript.mjs';
import { CLI_SCOPE } from './usage-scopes.mjs';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHECKPOINT_FILE = 'cli-backfill-v1.json';
const CHECKPOINT_LIMIT = 4096;
const CHECKPOINT_MAX_BYTES = 2 * 1024 * 1024;
const hash = value => createHash('sha256').update(value).digest('hex');
const contains = (root, file) => {
  const rel = relative(root, file);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
};
const cleanModel = value => String(value || 'Unknown').replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 120) || 'Unknown';

export function cliRequestId(uuid, stepIndex) {
  return hash(`ag-pulse:cli:planner:v1:${String(uuid).toLowerCase()}:${stepIndex}`);
}

export function toCliUsageRow(uuid, record) {
  if (!record || record.type !== 'PLANNER_RESPONSE') return null;
  if (!Number.isSafeInteger(record.index) || record.index < 0) return null;
  const uncached = record.inputTokens;
  const cacheRead = record.cacheReadTokens ?? (uncached !== null ? 0 : null);
  const cacheWrite = record.cacheWriteTokens ?? (uncached !== null ? 0 : null);
  const output = record.outputTokens;
  if ([uncached, cacheRead, cacheWrite, output].every(n => n === null || n === 0)) return null;
  const total = (uncached ?? 0) + (cacheRead ?? 0) + (cacheWrite ?? 0) + (output ?? 0);
  if (!Number.isSafeInteger(total) || total <= 0) return null;
  const parsedAt = typeof record.createdAt === 'string' ? Date.parse(record.createdAt) : NaN;
  const at = Number.isFinite(parsedAt) && parsedAt >= 0 ? parsedAt : null;
  const model = cleanModel(formatModelName(record.model) || record.model || 'Unknown');
  const partial = uncached === null || cacheRead === null || cacheWrite === null || output === null;
  return {
    id: cliRequestId(uuid, record.index),
    at,
    model,
    uncached,
    cacheRead,
    cacheWrite,
    output,
    partial,
    timeBasis: at !== null ? 'cli-transcript' : 'unknown',
  };
}

async function safeDirectory(dir) {
  try {
    const info = await lstat(dir);
    if (info.isSymbolicLink() || !info.isDirectory()) return null;
    return await realpath(dir);
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
    throw e;
  }
}

async function resolveSafeTranscript(brainRootReal, uuid) {
  const segments = [uuid, '.system_generated', 'logs', 'transcript.jsonl'];
  let cur = brainRootReal;
  for (let i = 0; i < segments.length; i++) {
    cur = join(cur, segments[i]);
    let info;
    try {
      info = await lstat(cur, { bigint: true });
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
      throw e;
    }
    const isLast = i === segments.length - 1;
    if (info.isSymbolicLink() || !(isLast ? info.isFile() : info.isDirectory())) return null;
    if (isLast) {
      const real = await realpath(cur);
      const normalize = p => (process.platform === 'win32' ? p.toLowerCase() : p);
      if (!contains(brainRootReal, real) || normalize(real) !== normalize(cur)) return null;
      return {
        file: real,
        sig: `${info.size}:${info.mtimeNs}:${info.ctimeNs}:${info.dev}:${info.ino}`,
        mtimeMs: Number(info.mtimeNs / 1000000n),
      };
    }
  }
  return null;
}

export class CliUsageCollector {
  constructor(ledger, {
    brainRoot = cliTranscriptBrainRoot(),
    owns = () => true,
    now = Date.now,
    sliceMs = 1500,
    continueDelay = 1200,
    hotIntervalMs = 4000,
    hotLimit = 8,
    maxSessions = 4096,
    batchSize = 256,
    maxBytesPerPass = 2 * 1024 * 1024,
  } = {}) {
    this.ledger = ledger;
    this.brainRoot = brainRoot;
    this.owns = () => owns() === true;
    this.now = now;
    this.sliceMs = sliceMs;
    this.continueDelay = continueDelay;
    this.hotIntervalMs = hotIntervalMs;
    this.hotLimit = hotLimit;
    this.maxSessions = maxSessions;
    this.batchSize = Math.max(1, Math.min(256, batchSize));
    this.maxBytesPerPass = maxBytesPerPass;
    this.syncing = false;
    this.status = 'waiting';
    this.missingConversations = 0;
    this.lastSync = 0;
    this.lastHotPoll = 0;
    this.pending = null;
    this.continuation = null;
    this.remaining = [];
    this.checkpoint = null;
    this.disposed = false;
  }

  checkpointPath() {
    return join(this.ledger.directory, CLI_SCOPE, CHECKPOINT_FILE);
  }

  async loadCheckpoint() {
    if (this.checkpoint) return this.checkpoint;
    try {
      const file = this.checkpointPath();
      const info = await lstat(file);
      if (!info.isFile() || info.size > CHECKPOINT_MAX_BYTES) {
        this.checkpoint = Object.create(null);
        return this.checkpoint;
      }
      const parsed = JSON.parse(await readFile(file, 'utf8'));
      if (parsed?.schema === 1 && parsed.entries && typeof parsed.entries === 'object' && !Array.isArray(parsed.entries)) {
        this.checkpoint = Object.create(null);
        for (const [k, v] of Object.entries(parsed.entries)) {
          if (/^[a-f0-9]{64}$/.test(k) && v && typeof v === 'object') this.checkpoint[k] = v;
        }
        return this.checkpoint;
      }
    } catch {}
    this.checkpoint = Object.create(null);
    return this.checkpoint;
  }

  async ensureSafeBucketDir({ create = false } = {}) {
    const dir = join(this.ledger.directory, CLI_SCOPE);
    if (create) await mkdir(dir, { recursive: true });
    const info = await lstat(dir).catch(e => {
      if (!create && e.code === 'ENOENT') return null;
      throw e;
    });
    if (info && (info.isSymbolicLink() || !info.isDirectory())) throw Error('Invalid CLI usage directory');
    return dir;
  }

  async saveCheckpoint(entries) {
    if (this.disposed || !this.owns()) return;
    const keys = Object.keys(entries);
    const trimmed = {};
    for (const k of keys.slice(-CHECKPOINT_LIMIT)) trimmed[k] = entries[k];
    await this.ensureSafeBucketDir({ create: true });
    const file = this.checkpointPath();
    const tmp = `${file}.${randomUUID().slice(0, 8)}.tmp`;
    try {
      await writeFile(tmp, JSON.stringify({ schema: 1, entries: trimmed }), { mode: 0o600 });
      if (this.disposed || !this.owns()) return;
      await rename(tmp, file);
    } finally {
      await unlink(tmp).catch(() => {});
    }
  }

  async ledgerTarget(uuid) {
    const json = this.ledger.file(CLI_SCOPE, uuid);
    for (const [type, path] of [['sqlite', json.replace(/\.json$/, '.sqlite')], ['json', json]]) {
      try {
        if ((await lstat(path)).isFile()) return type;
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    return null;
  }

  async discoverSessions({ limit = this.maxSessions } = {}) {
    const rootReal = await safeDirectory(this.brainRoot);
    if (!rootReal) return { rootReal: null, sessions: [], errors: 0 };
    const sessions = [];
    let errors = 0, visited = 0;
    try {
      const dir = await opendir(rootReal);
      for await (const entry of dir) {
        if (++visited > limit) break;
        if (entry.isSymbolicLink() || !entry.isDirectory() || !GUID.test(entry.name)) continue;
        try {
          const located = await resolveSafeTranscript(rootReal, entry.name);
          if (located) sessions.push({ uuid: entry.name.toLowerCase(), ...located });
        } catch { errors++; }
      }
    } catch (e) {
      if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') errors++;
    }
    sessions.sort((a, b) => b.mtimeMs - a.mtimeMs || a.uuid.localeCompare(b.uuid));
    return { rootReal, sessions, errors };
  }

  async ingestSession(session, checkpoint, current) {
    const key = hash(session.uuid);
    let prev = checkpoint[key];
    // Migration leaves the old JSON behind; it cannot stand in for a missing SQLite ledger.
    if (prev && prev.target !== null && prev.target !== await this.ledgerTarget(session.uuid)) prev = null;
    if (prev && prev.sig === session.sig && prev.eof === true) return { changed: false, more: false };
    if (prev && prev.sig !== session.sig) {
      const [size, , , dev, ino] = session.sig.split(':');
      const old = String(prev.sig).split(':');
      if (Number(size) <= Number(old[0]) || dev !== old[3] || ino !== old[4]) prev = null;
    }
    const startOffset = prev && prev.offset > 0 ? prev.offset : 0;
    const expectedAnchors = startOffset > 0 ? prev.anchors : null;
    const rowsById = new Map();
    const res = await streamTranscriptMetricRows(session.file, {
      startOffset,
      expectedAnchors,
      maxBytes: this.maxBytesPerPass,
      isCurrent: current,
      onRow: rec => {
        const row = toCliUsageRow(session.uuid, rec);
        if (row) rowsById.set(row.id, row);
      },
    });
    if (!res || !current()) return { changed: false, more: false };
    const rows = [...rowsById.values()];
    if (rows.length) {
      await this.ensureSafeBucketDir({ create: true });
      for (let i = 0; i < rows.length; i += this.batchSize) {
        if (!current()) return { changed: false, more: false };
        await this.ledger.ingestRows(CLI_SCOPE, session.uuid, rows.slice(i, i + this.batchSize), { isCurrent: current });
      }
    }
    const target = rows.length ? await this.ledgerTarget(session.uuid) : prev?.target ?? null;
    if (rows.length && !target) throw Error('Missing CLI usage ledger');
    if (!current()) return { changed: false, more: false };
    checkpoint[key] = {
      sig: `${res.size}:${res.mtimeNs}:${res.ctimeNs}:${res.dev}:${res.ino}`,
      offset: res.offset,
      anchors: res.anchors,
      eof: res.eof,
      target,
    };
    session.sig = checkpoint[key].sig;
    return { changed: true, more: !res.eof };
  }

  sync({ force = false, hotOnly = false } = {}) {
    if (this.disposed || !this.owns()) return Promise.resolve();
    if (this.pending) {
      if (!hotOnly && this.hotRunning) return this.pending.then(() => this.sync({ force }));
      return this.pending;
    }
    this.hotRunning = hotOnly;
    if (!hotOnly) {
      clearTimeout(this.continuation);
      this.continuation = null;
    }
    this.syncing = true;
    const current = () => !this.disposed && this.owns();
    this.pending = (async () => {
      await this.ensureSafeBucketDir();
      const checkpoint = await this.loadCheckpoint();
      if (!current()) return;
      let queue, errors = 0;
      if (hotOnly) {
        const discovered = await this.discoverSessions();
        if (!current()) return;
        errors = discovered.errors;
        queue = discovered.sessions.slice(0, this.hotLimit);
      } else if (!force && this.remaining.length) {
        queue = this.remaining;
        this.remaining = [];
      } else {
        const discovered = await this.discoverSessions();
        if (!current()) return;
        errors = discovered.errors;
        queue = discovered.sessions;
      }
      const deadline = performance.now() + this.sliceMs;
      let dirtyCheckpoint = false;
      const nextRemaining = [];
      for (let i = 0; i < queue.length; i++) {
        if (!current()) return;
        if (i > 0 && performance.now() >= deadline) {
          nextRemaining.push(...queue.slice(i));
          break;
        }
        try {
          const outcome = await this.ingestSession(queue[i], checkpoint, current);
          if (outcome.changed) dirtyCheckpoint = true;
          if (outcome.more) nextRemaining.push(queue[i]);
        } catch { errors++; }
      }
      if (dirtyCheckpoint && current()) {
        await this.saveCheckpoint(checkpoint).catch(() => {});
      }
      if (!current()) return;
      if (!hotOnly) {
        this.remaining = nextRemaining;
        this.lastSync = this.now();
        this.missingConversations = errors;
        this.status = this.remaining.length ? 'syncing' : (errors > 0 ? 'partial' : 'ready');
        if (this.remaining.length) {
          this.continuation = setTimeout(() => void this.sync(), this.continueDelay);
          this.continuation.unref?.();
        }
      }
    })().catch(() => {
      if (!hotOnly) { this.status = 'partial'; this.missingConversations = 1; }
    }).finally(() => {
      this.syncing = false;
      this.hotRunning = false;
      this.pending = null;
    });
    return this.pending;
  }

  pollHot() {
    if (this.disposed || !this.owns() || this.pending) return Promise.resolve();
    const now = this.now();
    if (now - this.lastHotPoll < this.hotIntervalMs) return Promise.resolve();
    this.lastHotPoll = now;
    return this.sync({ hotOnly: true });
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.continuation);
    this.continuation = null;
    this.remaining = [];
  }
}
