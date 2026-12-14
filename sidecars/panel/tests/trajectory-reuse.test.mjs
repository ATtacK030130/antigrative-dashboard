import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,readFile,rm,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as wait} from 'node:timers/promises';
import {AntigravityClient} from '../client.mjs';
import {MetricsStore} from '../store.mjs';
import {DesktopUsage,UsageLedger} from '../usage.mjs';

const parent='11111111-2222-4333-8444-555555555555',child='22222222-3333-4444-8555-666666666666';
const account='a'.repeat(64),at='2026-12-14T03:00:00Z';
const summary={status:'CASCADE_RUN_STATUS_IDLE',stepCount:1,lastModifiedTime:at};

async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'pulse-reuse-'));
  const state={reads:0,output:20,progress:0,now:1000};
  const client=new AntigravityClient({now:()=>state.now});
  client.server={pid:1,port:1,csrf:'fixture'};
  client.discover=async()=>client.server;
  client.call=async(method,body)=>{
    if(method==='GetAllCascadeTrajectories')return {trajectorySummaries:{[parent]:summary}};
    if(method==='GetCascadeTrajectorySteps')return {steps:[{type:'PLANNER_RESPONSE',metadata:{createdAt:at}}]};
    assert.equal(method,'GetCascadeTrajectoryGeneratorMetadata');
    if(body.generatorMetadataOffset)return {generatorMetadata:[]};
    const usage={responseId:body.cascadeId,inputTokens:10,cacheReadTokens:0,cacheWriteTokens:0,
      outputTokens:state.output,responseOutputTokens:state.output};
    return {generatorMetadata:[{stepIndices:[0],chatModel:{
      modelDisplayName:'Fixture',streamingDuration:'2s',chatStartMetadata:{createdAt:at},
      get usage(){state.reads++;return usage;},
    }}]};
  };
  const history={load:async()=>null,save:async()=>({savedAt:at})};
  const transcripts={request:()=>({matchedSteps:++state.progress}),reset(){}};
  const store=new MetricsStore(client,{history,transcripts,background:null});
  store.identity=account;
  const ledger=new UsageLedger(dir);
  const usage=new DesktopUsage(store,ledger,{now:()=>Date.parse(at),liveAttributionGraceMs:900000});
  store.onTrajectory=(...args)=>usage.ingestLive(...args);
  async function poll(force=false){
    const entry=store.sessions.get(parent);
    if(entry)entry.updatedAt=0;
    const value=await store.session(parent,force);
    await store.delegated.idle();
    while(usage.liveStates.size){
      // A previous foreground failure remains visible until the retry commits.
      assert.equal(store.usagePersistenceFailures.has('live'),false);
      await wait(5,undefined,{signal:t.signal});
    }
    await ledger.queue;
    return value;
  }
  t.after(async()=>{
    store.dispose();usage.dispose();await ledger.queue;
    await rm(dir,{recursive:true,force:true,maxRetries:3});
  });
  return {state,store,client,usage,ledger,poll};
}

test('same reader snapshot skips usage and metric traversal while transcripts keep advancing',async t=>{
  const {state,poll,ledger}=await fixture(t);
  const first=await poll();
  assert.ok(state.reads>0);
  assert.equal(first.tokens.totalTokens,30);
  state.reads=0;
  const hit=await poll();
  assert.equal(state.reads,0);
  assert.equal(first.transcriptStats.matchedSteps,1);
  assert.equal(hit.transcriptStats.matchedSteps,2);
  assert.equal(hit.tokens.totalTokens,30);
  const file=ledger.file(account,parent);
  await unlink(file);
  await poll();
  assert.ok(state.reads>0,'missing ledger must trigger re-ingestion');
  assert.equal(JSON.parse(await readFile(file,'utf8')).records.length,1);
});

test('force, verified tail replacements and identity changes invalidate the derived snapshot',async t=>{
  const {state,store,poll}=await fixture(t);
  await poll();
  state.output=21;
  assert.equal((await poll(true)).tokens.totalTokens,31);
  state.output=35;state.now+=12000;
  assert.equal((await poll()).tokens.totalTokens,45);
  const previous=store.sessions.get(parent);
  store.applyIdentity('b'.repeat(64));
  state.output=40;
  assert.equal((await poll()).tokens.totalTokens,50);
  assert.notEqual(store.sessions.get(parent),previous);
});

test('a new summary-only child is collected on an unchanged parent trajectory',async t=>{
  const {client,store,usage,poll}=await fixture(t);
  await poll();
  const original=client.reader.entries.get(parent).data;
  client.reader.ingestSummaries({[parent]:summary,[child]:{...summary,trajectoryMetadata:{parentConversationId:parent}}});
  await poll();
  assert.equal(client.reader.entries.get(parent).data,original);
  assert(usage.delegatedCandidates.has(child));
  assert.deepEqual(store.sessions.get(parent).data.delegatedConversations,[child]);
  assert.equal(store.sessions.get(parent).data.taskUsage.loadedSubagents,1);
  assert.equal(store.sessions.get(parent).data.taskUsage.tokens.totalTokens,60);
});

test('a failed usage callback is retried even if the same snapshot already has metrics',async t=>{
  const {store,ledger,poll}=await fixture(t);
  const original=store.onTrajectory;
  store.onTrajectory=async()=>{throw Error('fixture write failure')};
  await poll();
  assert.equal(store.usagePersistenceError,true);
  assert.equal(ledger.revision,0);
  store.onTrajectory=original;
  await poll();
  assert.equal(store.usagePersistenceError,false);
  assert.equal(ledger.revision,1);
});
