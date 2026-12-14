// The parent measures process transfer bytes between markers after warming
// the index. Use real workers but no sockets, real profile or AGY session.
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
import {setTimeout as sleep} from 'node:timers/promises';
import {toNamespacedPath} from 'node:path';
import {DesktopUsage,UsageLedger,usageRecords} from '../sidecars/panel/usage.mjs';

const account='b'.repeat(64),id='281f8748-8058-4ba1-805b-6653161c8ac9';
const ledger=new UsageLedger(toNamespacedPath(process.argv[2]));
const store={identity:account,epoch:1,client:{}};
const usage=new DesktopUsage(store,ledger,{liveAttributionGraceMs:900000});
const input=createInterface({input:process.stdin})[Symbol.asyncIterator]();
const at=new Date().toISOString();
function raw(n){
  const generatorMetadata=Array.from({length:n},(_,i)=>({
    chatModel:{chatStartMetadata:{createdAt:at},modelDisplayName:'Fixture',
      usage:{responseId:'r'+i,inputTokens:11,cacheReadTokens:10,cacheWriteTokens:0,outputTokens:2}},
  }));
  return {trajectory:{steps:[],generatorMetadata}};
}
async function observe(n){
  usage.ingestLive(account,id,raw(n));
  while(usage.liveStates.size){
    assert(!store.usagePersistenceError);
    await sleep(5);
  }
  await ledger.queue;
  let view=await usage.snapshot({sync:false,maxWaitMs:350});
  if(view.summaryStale){
    await ledger.diskSummaryPending;
    view=await usage.snapshot({sync:false,maxWaitMs:350});
  }
  assert.equal(view.requests,n);
  assert.equal(view.totalTokens,n*23);
  assert(!view.persistenceError&&!view.summaryStale);
}

try{
  await ledger.ingestDiskRows(account,id,{records:usageRecords(raw(1500),id)});
  await observe(1500);
  for(const [label,n] of [['append',1501],['idle',1501]]){
    process.stdout.write(label+'\n');
    await input.next();
    for(let i=0;i<(label==='idle'?3:1);i++)await observe(n);
    process.stdout.write('done\n');
    await input.next();
  }
}finally{usage.dispose();process.stdin.destroy();}
