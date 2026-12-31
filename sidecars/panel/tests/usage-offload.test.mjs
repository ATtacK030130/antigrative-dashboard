import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {UsageLedger,LOCAL_SCOPE,CLI_SCOPE} from '../usage.mjs';
import {INDEX_FILENAME} from '../usage-index.mjs';

const hash=s=>createHash('sha256').update(String(s)).digest('hex');
const account=hash('account'),foreign=hash('foreign'),now=Date.parse('2026-10-30T01:00:00Z');
const row=i=>({id:hash(i),at:now,model:'Fixture',uncached:10,cacheRead:20,cacheWrite:0,output:30,partial:false});

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'ag-offload-'));
  const ledger=new UsageLedger(directory,{interactive:true});
  t.after(async()=>{
    ledger.dispose?.();
    ledger.quotaEstimator.dispose();
    await Promise.allSettled([ledger.diskSummaryPending,ledger._indexQueue]);
    await rm(directory,{recursive:true,force:true});
  });
  const write=async(scope,i,records)=>{
    const file=join(directory,scope,hash(i)+'.json');
    await mkdir(join(directory,scope),{recursive:true});
    await writeFile(file,JSON.stringify({schema:1,account:scope,records}));
    return file;
  };
  return {ledger,directory,write};
}

test('interactive ownership and summaries share one worker without using main-thread SQLite',async t=>{
  const {ledger,write}=await fixture(t);
  for(let i=0;i<20;i++)await write(account,i,[row(i)]);
  const local=await write(LOCAL_SCOPE,1,[row('local')]);
  ledger.markSourceDirty(LOCAL_SCOPE,local);
  await write(foreign,1,[row('other')]);
  const prepared=t.mock.method(DatabaseSync.prototype,'prepare');
  const workers=[];
  const watch=worker=>workers.push(worker.threadId);
  process.on('worker',watch);
  t.after(()=>process.off('worker',watch));

  for(let i=0;i<20;i++){
    const result=await ledger.partitionRowsForScope(account,[row(i),row('other'),row('new')],{mode:'backfill'});
    assert.deepEqual(result,{accountRows:[row(i)],localRows:[row('new')]});
  }
  assert.equal(ledger._dirtySources.size,1,'a backfill lookup must not acknowledge excluded local files');
  const live=await ledger.partitionRowsForScope(account,[row('local'),row('other'),row('new')],{liveFloor:now-1});
  assert.deepEqual(live,{accountRows:[row('new')],localRows:[]});
  assert.equal(ledger._dirtySources.size,0);
  const summary=await ledger.summary('all',now,{maxWaitMs:5000});
  assert.equal(summary.requests,22);
  await write(foreign,1,[row('other'),row('new')]);
  const after=await ledger.partitionRowsForScope(account,[row('new')],{mode:'backfill'});
  assert.deepEqual(after,{accountRows:[],localRows:[]},'reused workers must discover external changes');
  assert.equal(prepared.mock.callCount(),0);
  assert.equal(workers.length,1);
});

test('new local days retire old reports without evicting warm same-day scopes',async t=>{
  const {ledger,write}=await fixture(t);
  await write(account,1,[row(1)]);
  await write(CLI_SCOPE,2,[row(2)]);
  // Cross midnight in the ledger's timezone while still on the same UTC day.
  const midnight=Date.parse('2026-10-30T16:00:00Z');
  for(const at of [midnight-1,midnight,midnight+86400000]){
    const summaries=new Map();
    for(const scope of [account,'all',CLI_SCOPE]){
      const value=await ledger.summary(scope,at,{maxWaitMs:5000});
      assert.equal(value.totalTokens,scope==='all'?120:60);
      assert.equal(value.todayTokens,at<midnight?value.totalTokens:0);
      summaries.set(scope,value);
    }
    assert.equal(ledger.caches.size,summaries.size);
    for(const [scope,value] of summaries)assert.equal(await ledger.summary(scope,at),value);
  }
  // A late publication or clock rollback must not displace a newer report.
  const current=await ledger.summary(account,midnight+86400000);
  const earlier=await ledger.summary(account,midnight-1,{maxWaitMs:5000});
  assert.equal(earlier.todayTokens,60);
  assert.equal(await ledger.summary(account,midnight+86400000),current);
});

test('interactive waits are bounded before discovery and never join another scope’s job',async t=>{
  const {ledger,write}=await fixture(t);
  await write(account,1,[row(1)]);
  const discovery=t.mock.method(ledger,'listAccountBuckets');
  const prepared=t.mock.method(DatabaseSync.prototype,'prepare');
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  ledger.serializeIndex(()=>gate);
  // Keep a ref'ed handle so the deliberately stalled queue can reach its timer.
  const timeout=setTimeout(()=>release(),5000);
  try{
    const first=await ledger.summary(account,now,{maxWaitMs:20});
    assert.equal(first.summaryStale,true);
    assert.equal(first.requests,null);
    const pending=ledger.diskSummaryPending;
    assert.ok(pending);
    const other=await ledger.summary(foreign,now,{maxWaitMs:0});
    assert.equal(other.accountKey,foreign);
    assert.equal(other.totalTokens,null);
    assert.equal(ledger.diskSummaryPending,pending);
  }finally{
    clearTimeout(timeout);
    release();
  }
  await ledger.diskSummaryPending;
  assert.equal((await ledger.summary(account,now)).requests,1);
  const next=await ledger.summary('all',now,{maxWaitMs:0});
  assert.equal(next.summaryStale,true);
  assert.equal(next.requests,null);
  await ledger.diskSummaryPending;
  assert.equal((await ledger.summary('all',now)).requests,1);
  assert.equal(discovery.mock.callCount(),0);
  assert.equal(prepared.mock.callCount(),0);
});

test('zero-wait polls can build the index while quota calibration is loading',async t=>{
  const {ledger,write}=await fixture(t);
  await write(account,1,[row(1)]);
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const load=ledger.quotaEstimator.load.bind(ledger.quotaEstimator);
  t.mock.method(ledger.quotaEstimator,'load',async()=>{await gate;await load();});
  const groups=[{id:'gemini',name:'Gemini',windows:{'5h':{
    available:true,remaining:0.8,resetAt:new Date(now+3600000).toISOString(),
  }}}];
  const options={groups,quotaAccount:account,maxWaitMs:0};
  const timeout=setTimeout(()=>release(),5000);
  try{
    const first=await ledger.summary(account,now,options);
    assert.equal(first.summaryStale,true);
    await ledger.diskSummaryPending;
    assert.equal(ledger.quotaEstimator.loaded,false);
    const pending=await ledger.summary(account,now,options);
    assert.equal(pending.requests,1);
    assert.equal(pending.summaryStale,true);
    assert.equal(ledger.quotaEstimator.accounts.size,0);
  }finally{clearTimeout(timeout);release();}
  await load();
  const ready=await ledger.summary(account,now,options);
  assert.equal(ready.summaryStale,undefined);
  assert.equal(ready.requests,1);
});

test('cancelled interactive work preserves dirty markers and immediately permits retry',async t=>{
  const {ledger,write}=await fixture(t);
  const file=await write(account,1,[row(1)]);
  ledger.markSourceDirty(account,file);
  let current=true;
  const revoke=()=>{current=false;};
  process.once('worker',revoke);
  t.after(()=>process.off('worker',revoke));
  const value=await ledger.summary(account,now,{maxWaitMs:5000,isCurrent:()=>current});
  assert.equal(value,null);
  assert.equal(ledger._dirtySources.size,1);
  assert.equal(ledger.diskSummaryRetries.size,0);
  assert.equal(ledger.caches.size,0);
  const retried=await ledger.summary(account,now,{maxWaitMs:5000});
  assert.equal(retried.requests,1);
  assert.equal(ledger._dirtySources.size,0);
});

test('unexpected worker exits do not grant ownership or poison the next request',async t=>{
  const {ledger,write}=await fixture(t);
  const file=await write(foreign,1,[row(1)]);
  ledger.markSourceDirty(foreign,file);
  const stop=worker=>{void worker.terminate();};
  process.once('worker',stop);
  t.after(()=>process.off('worker',stop));
  await assert.rejects(ledger.partitionRowsForScope(account,[row(1)]));
  assert.equal(ledger._dirtySources.size,1);
  const retried=await ledger.partitionRowsForScope(account,[row(1)]);
  assert.deepEqual(retried,{accountRows:[],localRows:[]});
  assert.equal(ledger._dirtySources.size,0);
});

test('empty interactive ledger returns a real zero, regular API still awaits JSON',async t=>{
  const {ledger,directory,write}=await fixture(t);
  const empty=await ledger.summary(account,now,{maxWaitMs:5000});
  assert.equal(empty.requests,0);
  assert.equal(empty.summaryStale,undefined);
  await assert.rejects(stat(join(directory,INDEX_FILENAME)),{code:'ENOENT'});
  await write(account,1,[row(1)]);
  const api=new UsageLedger(directory);
  t.after(()=>api.quotaEstimator.dispose());
  const read=t.mock.method(api,'readSummaryRecord');
  const fresh=await api.summary(account,now);
  assert.equal(fresh.requests,1);
  assert.equal(fresh.summaryStale,undefined);
  assert.equal(read.mock.callCount(),1);
});
