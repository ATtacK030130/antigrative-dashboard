import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {TrajectoryJson} from '../trajectory-json.mjs';

test('projected strings preserve UTF-16 units, escapes, estimate boundaries and byte charges',()=>{
  const value='模型🧩\n"\\\ud800A\udfff\u0000',text='x'.repeat(255)+'🧩中';
  const raw=JSON.stringify({value,text,ignored:'private'}),projection={value:'scalar',text:'textEstimate'};
  const limit=64+2*32+value.length*2;
  for(const size of [1,7,raw.length]){
    const parser=new TrajectoryJson({projection,maxRetainedBytes:limit});
    for(let i=0;i<raw.length;i+=size)parser.write(raw.slice(i,i+size));
    assert.deepEqual(parser.end(),{value,text:{tokens:Math.ceil(255/4+3/1.5),prefix:text.slice(0,256)}});
    assert.equal(parser.retained,limit);
  }
  const limited=new TrajectoryJson({projection,maxRetainedBytes:limit-1});
  assert.throws(()=>limited.write(raw),error=>error.collection?.kind==='retained-fields'&&error.collection.observed===limit);
});

test('chunked summary keys, relation IDs and streamed values preserve the projection',()=>{
  const id='abcdef01-2345-6789-abcd-ef0123456789',key='trajectory_records_for_export';
  const summary={summary:'多字节🎵\udfff',trajectoryMetadata:{parentConversationId:id}};
  const parser=new TrajectoryJson();
  const raw=JSON.stringify({trajectorySummaries:{[id.toUpperCase()]:summary,bad:summary}}).replace('ABC','\\u0041BC');
  for(const unit of raw.split(''))parser.write(unit);
  assert.deepEqual(parser.end(),{trajectorySummaries:{[id]:summary}});

  const rows=[],stream=new TrajectoryJson({projection:{[key]:{'*':{value:'scalar'}}},recordKeys:[key],
    onRecord:(kind,index,row)=>rows.push({kind,index,row})});
  stream.write(JSON.stringify({[key]:[{value:summary.summary,ignored:'private'}]}));
  assert.equal(stream.end().recordCounts[key],1);
  assert.deepEqual(rows,[{kind:key,index:0,row:{value:summary.summary}}]);
});

// Keep the projections live through GC and measure each kind independently.
function measure(TrajectoryJson,count){
  const padding='x'.repeat(64*1024),key='trajectory_records_for_export';
  const id='abcdef01-2345-6789-abcd-ef0123456789';
  const held=[],growth={};
  function collect(){
    global.gc();global.gc();
    return process.memoryUsage().heapUsed;
  }
  function project(kind,i){
    const streamed=kind==='stream';
    const parser=new TrajectoryJson(streamed
      ?{projection:{[key]:{'*':{}}},recordKeys:[key],onRecord:name=>held.push(name)}
      :{projection:{value:kind}});
    const inputs={
      scalar:{value:'2026-12-14T06:00:00Z',padding},
      conversationId:{value:id,padding},
      textEstimate:{value:padding},
      stream:{[key]:[{}],padding},
    };
    parser.write(JSON.stringify({...inputs[kind],i}));
    const result=parser.end();
    if(!streamed)held.push(result.value);
  }
  for(const kind of ['scalar','conversationId','textEstimate','stream']){
    const before=collect();
    for(let i=0;i<count;i++)project(kind,i);
    growth[kind]=collect()-before;
  }
  return {growth,inputBytes:padding.length*count,held:held.filter(Boolean).length};
}

test('retaining projected fields or stream names does not pin discarded JSON chunks',async t=>{
  const count=128;
  const url=new URL('../trajectory-json.mjs',import.meta.url).href;
  const script=`
    import {TrajectoryJson} from ${JSON.stringify(url)};
    console.log(JSON.stringify((${measure})(TrajectoryJson,${count})));
  `;
  const {growth,inputBytes,held}=global.gc?measure(TrajectoryJson,count):JSON.parse(
    (await promisify(execFile)(process.execPath,['--expose-gc','--input-type=module','-e',script],{timeout:30000})).stdout);
  t.diagnostic(JSON.stringify({growth,inputBytes}));
  assert.equal(held,count*4);
  for(const [kind,bytes] of Object.entries(growth))assert.ok(bytes<inputBytes/3,kind+' retained '+bytes+' bytes');
});
