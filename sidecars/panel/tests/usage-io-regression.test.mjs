import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {tmpdir} from 'node:os';
import {join,toNamespacedPath} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as wait} from 'node:timers/promises';
import {DesktopUsage,UsageLedger,usageRecords} from '../usage.mjs';
import {INDEX_FILENAME} from '../usage-index.mjs';

const account='a'.repeat(64),now=Date.parse('2026-11-28T12:00:00Z');
const conversation=n=>String(n).padStart(8,'0')+'-2222-4222-8222-222222222222';
const active=conversation(0),graceMs=15*60*1000;
function trajectory(count,{prefix='active',firstOutput=2}={}){
  return {trajectory:{steps:[],generatorMetadata:Array.from({length:count},(_,i)=>({
    chatModel:{
      modelDisplayName:'Fixture',chatStartMetadata:{createdAt:new Date(now).toISOString()},
      usage:{responseId:prefix+'-'+i,inputTokens:1,cacheReadTokens:0,cacheWriteTokens:0,outputTokens:i===0?firstOutput:2},
    },
  }))}};
}

async function fixture(t){
  const dir=await fs.mkdtemp(join(tmpdir(),'ag-usage-io-'));
  const ledger=new UsageLedger(dir),store={identity:account,epoch:1,client:{}};
  const usage=new DesktopUsage(store,ledger,{now:()=>now,liveAttributionGraceMs:graceMs});
  t.after(async()=>{
    usage.dispose();
    await Promise.allSettled([ledger.queue,ledger.diskSummaryPending,...ledger.jsonSummaryPending.values()]);
    await fs.rm(dir,{recursive:true,force:true,maxRetries:3});
  });
  async function observe(raw){
    usage.ingestLive(store.identity,active,raw);
    while(usage.liveStates.size){
      assert.notEqual(store.usagePersistenceError,true,'live observation failed');
      await wait(5,undefined,{signal:t.signal});
    }
    await ledger.queue;
    assert.notEqual(store.usagePersistenceError,true);
  }
  async function snapshot(){
    const options={sync:false,maxWaitMs:350};
    let view=await usage.snapshot(options);
    if(view.summaryStale){
      await Promise.all([ledger.diskSummaryPending,...ledger.jsonSummaryPending.values()]);
      view=await usage.snapshot(options);
    }
    assert.notEqual(view.summaryStale,true);
    assert.equal(view.persistenceError,false);
    assert.equal(view.unreadableFiles,0);
    return view;
  }
  return {ledger,store,observe,snapshot};
}

// Persistent triggers on the disposable index observe commits from both the
// main thread and real workers. Count logical changes, not OS cache flushes.
function traceIndex(ledger){
  const file=toNamespacedPath(join(ledger.directory,INDEX_FILENAME));
  const db=new DatabaseSync(file);
  try{
    db.exec('CREATE TABLE io_events(kind TEXT)');
    for(const table of ['source_rows','source_files','scope_summary_cache']){
      for(const op of ['INSERT','UPDATE','DELETE']){
        db.exec(`CREATE TRIGGER io_${table}_${op} AFTER ${op} ON ${table}
          BEGIN INSERT INTO io_events VALUES ('${table} ${op}'); END`);
      }
    }
  }finally{db.close();}
  return ()=>{
    const reader=new DatabaseSync(file,{readOnly:true});
    try{
      const events=reader.prepare('SELECT kind,COUNT(*) AS n FROM io_events GROUP BY kind').all();
      return Object.fromEntries(events.map(({kind,n})=>[kind,n]));
    }finally{reader.close();}
  };
}

test('ownership check followed by a bulk JSON summary indexes one new request only once',async t=>{
  const {ledger,observe,snapshot}=await fixture(t);
  // More than 16 small JSON ledgers puts the foreground summary on a worker.
  for(let i=1;i<=16;i++)await ledger.ingest(account,conversation(i),trajectory(1,{prefix:'history-'+i}));
  await observe(trajectory(32));
  assert.equal((await snapshot()).requests,48);
  const changes=traceIndex(ledger),worker=t.mock.method(ledger,'runDiskJob');
  const next=trajectory(33);
  await observe(next);
  // A live ownership lookup can reach the new revision before the UI poll.
  const {accountRows}=await ledger.partitionRowsForScope(account,usageRecords(next,active),{liveFloor:now-graceMs});
  assert.equal(accountRows.length,33);
  const view=await snapshot();
  assert.equal(view.requests,49);
  assert.equal(view.totalTokens,49*3);
  assert.ok(worker.mock.callCount()>0,'expected a real bulk summary worker');
  const writes=changes();
  assert.deepEqual(Object.fromEntries(Object.entries(writes).filter(([k])=>k.startsWith('source_'))),{
    'source_rows INSERT':1,'source_files UPDATE':1,
  });
});

test('a same-length live correction can lower one request without rewriting its neighbors',async t=>{
  const {ledger,observe,snapshot}=await fixture(t);
  await observe(trajectory(32));
  assert.equal((await snapshot()).totalTokens,32*3);
  const changes=traceIndex(ledger);
  await observe(trajectory(32,{firstOutput:1}));
  const view=await snapshot();
  assert.equal(view.requests,32);
  assert.equal(view.totalTokens,32*3-1);
  const writes=changes();
  const rows=Object.entries(writes).filter(([k])=>k.startsWith('source_rows')).reduce((n,[,count])=>n+count,0);
  assert.ok(rows>=1&&rows<=2,`expected one update or one replacement, saw ${rows} row changes`);
});

test('settled mixed SQLite and JSON polls neither rescan history nor write the index',async t=>{
  const {ledger,observe,snapshot}=await fixture(t);
  const other=conversation(1),history=usageRecords(trajectory(1,{prefix:'history'}),other);
  const bucket=join(ledger.directory,account),otherFile=ledger.file(account,other).replace(/\.json$/,'.sqlite');
  // Seed a pre-existing ledger directly with the production worker. No dirty
  // marks from a setup import should participate in the live observations.
  await fs.mkdir(bucket);
  await ledger.runDiskJob({action:'merge',scope:account,records:history,staging:otherFile});
  await observe(trajectory(32));
  assert.equal((await snapshot()).requests,33);
  await observe(trajectory(33));
  assert.equal((await snapshot()).requests,34);
  const changes=traceIndex(ledger),revision=ledger.revision;
  // Observe the main-thread reads without replacing readSummaryRecord, which
  // would disable worker selection. Allow cheap active-file identity checks.
  const worker=t.mock.method(ledger,'runDiskJob');
  const list=t.mock.method(fs,'readdir'),stat=t.mock.method(fs,'lstat');
  const open=t.mock.method(fs,'open'),read=t.mock.method(fs,'readFile');
  const callsFor=(spy,path)=>spy.mock.calls.filter(c=>c.arguments[0]===path).length;
  const file=ledger.file(account,active),reads=()=>callsFor(open,file)+callsFor(read,file);
  syncBuiltinESMExports();
  try{
    for(let i=0;i<3;i++){
      await observe(trajectory(33));
      assert.equal((await snapshot()).requests,34);
    }
    assert.deepEqual({
      index:changes(),ledgers:ledger.revision-revision,workers:worker.mock.callCount(),
      scans:callsFor(list,bucket),historyStats:callsFor(stat,otherFile),reads:reads(),
    },{index:{},ledgers:0,workers:0,scans:0,historyStats:0,reads:0});

    // A cache hit can hide a stale dirty mark. Force a separate ownership
    // lookup, which may scan metadata but must reuse the settled index.
    const {accountRows}=await ledger.partitionRowsForScope(account,history,{liveFloor:now-graceMs});
    assert.equal(accountRows.length,1);
    assert.equal(reads(),0,'mixed summary left the active ledger marked dirty');
    assert.deepEqual(changes(),{});
  }finally{
    for(const spy of [list,stat,open,read])spy.mock.restore();
    syncBuiltinESMExports();
  }
});

test('an identical observation repairs an externally replaced active ledger',async t=>{
  const {ledger,observe,snapshot}=await fixture(t);
  await observe(trajectory(2));
  assert.equal((await snapshot()).totalTokens,6);
  const file=ledger.file(account,active);
  const value=JSON.parse(await fs.readFile(file,'utf8'));
  value.records.pop();
  await fs.writeFile(file+'.replacement',JSON.stringify(value));
  await fs.rename(file+'.replacement',file);
  await observe(trajectory(2));
  assert.equal(JSON.parse(await fs.readFile(file,'utf8')).records.length,2);
  assert.equal((await snapshot()).totalTokens,6);
});

test('an external append refreshes a cached summary even when the live poll adds nothing',async t=>{
  const {ledger,observe,snapshot}=await fixture(t);
  await observe(trajectory(2));
  assert.equal((await snapshot()).requests,2);
  // A second writer changes the active source without advancing our revision.
  const external=new UsageLedger(ledger.directory);
  try{await external.ingest(account,active,trajectory(3));}
  finally{external.quotaEstimator.dispose();}
  await observe(trajectory(2));
  const view=await snapshot();
  assert.equal(view.requests,3);
  assert.equal(view.totalTokens,9);
});

test('switching accounts keeps prior requests isolated and captures the next live turn',async t=>{
  const {ledger,store,observe,snapshot}=await fixture(t);
  await observe(trajectory(2));
  assert.equal((await snapshot()).requests,2);
  store.identity='b'.repeat(64);
  store.epoch++;
  await observe(trajectory(2));
  assert.equal((await snapshot()).requests,0);
  await observe(trajectory(3));
  const view=await snapshot();
  assert.equal(view.accountKey,store.identity);
  assert.equal(view.requests,1);
  assert.equal(view.totalTokens,3);
  assert.equal((await ledger.summary(account,now)).requests,2);
  assert.equal((await ledger.summary('all',now)).requests,3);
});

test('a growing ledger migrates once, then only changed requests are committed',async t=>{
  const {ledger,observe,snapshot}=await fixture(t);
  await observe(trajectory(511));
  assert.equal((await snapshot()).requests,511);
  const json=ledger.file(account,active),original=await fs.readFile(json);
  const changes=traceIndex(ledger);
  await observe(trajectory(512));
  assert.equal((await snapshot()).requests,512);
  const path=toNamespacedPath(json.replace(/\.json$/,'.sqlite'));
  assert.deepEqual(await fs.readFile(json),original,'legacy JSON remains available');
  const db=new DatabaseSync(path);
  try{
    db.exec(`CREATE TABLE mutations(kind TEXT);
      CREATE TRIGGER edits AFTER UPDATE ON records BEGIN INSERT INTO mutations VALUES ('edit'); END;
      CREATE TRIGGER adds AFTER INSERT ON records BEGIN INSERT INTO mutations VALUES ('add'); END;`);
  }finally{db.close();}
  await observe(trajectory(513));
  await observe(trajectory(513,{firstOutput:1}));
  await observe(trajectory(513,{firstOutput:1}));
  const view=await snapshot();
  assert.equal(view.requests,513);
  assert.equal(view.totalTokens,513*3-1);
  const saved=new DatabaseSync(path,{readOnly:true});
  try{
    assert.deepEqual(saved.prepare('SELECT kind FROM mutations ORDER BY rowid').all().map(r=>r.kind),['add','edit']);
  }finally{saved.close();}
  const writes=changes();
  assert.equal(writes['source_rows INSERT'],2);
  assert.equal(writes['source_rows UPDATE'],1);
  assert.equal(writes['source_rows DELETE']??0,0);
});

test('revoked SQLite delta cannot publish after preparation and a retry still succeeds',async t=>{
  const {ledger,snapshot}=await fixture(t);
  const rows=n=>usageRecords(trajectory(n),active);
  await ledger.ingestDiskRows(account,active,{records:rows(2)});
  assert.equal((await snapshot()).requests,2);
  let current=true;
  const start=ledger.diskJob.bind(ledger);
  const hook=t.mock.method(ledger,'diskJob',async(input,options)=>{
    const result=await start(input,options);
    if(input.action==='merge')current=false;
    return result;
  });
  await ledger.ingestRows(account,active,rows(3),{isCurrent:()=>current});
  hook.mock.restore();
  const fresh=new UsageLedger(ledger.directory);
  try{
    await fresh.summary(account,now);
    await fresh.diskSummaryPending;
    assert.equal((await fresh.summary(account,now)).requests,2);
  }finally{fresh.quotaEstimator.dispose();}
  await ledger.ingestRows(account,active,rows(3));
  assert.equal((await snapshot()).requests,3);
});

// Allow a generous budget under CI load. A fast SQLite summary must reach
// the caller on this poll, just as a JSON worker result does.
test('migrating a live conversation preserves the foreground wait budget and prompt retry',async t=>{
  const {ledger,observe}=await fixture(t);
  await observe(trajectory(511));
  await observe(trajectory(512));
  const options={maxWaitMs:5000};
  const view=await ledger.summary(account,now,options);
  assert.equal(view.requests,512);
  assert.equal(view.summaryStale,undefined);

  await observe(trajectory(513));
  const start=ledger.diskJob.bind(ledger);
  const hook=t.mock.method(ledger,'diskJob',async(input,opts)=>{
    const result=await start(input,opts);
    if(input.action==='summary')await ledger.ingest(account,conversation(1),trajectory(1,{prefix:'new'}));
    return result;
  });
  const raced=await ledger.summary(account,now,options);
  hook.mock.restore();
  assert.equal(raced.summaryStale,true);
  assert.equal(raced.requests,513);
  assert.ok(ledger.diskSummaryRetry.at-Date.now()<=2000,'normal write overlap must not trigger disk-error cooldown');
  ledger.diskSummaryRetry.at=0;
  const fresh=await ledger.summary(account,now,options);
  assert.equal(fresh.requests,514);
  assert.equal(fresh.summaryStale,undefined);
});
