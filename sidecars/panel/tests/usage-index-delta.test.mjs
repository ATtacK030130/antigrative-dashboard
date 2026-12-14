import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,mkdtemp,readFile,rename,rm,stat,unlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,toNamespacedPath} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {INDEX_CANCELLED,INDEX_FILENAME,syncAndSummarizeIndex} from '../usage-index.mjs';

const hash=value=>createHash('sha256').update(String(value)).digest('hex');
const account=hash('account'),other=hash('other'),conversation=hash('conversation');
const now=Date.parse('2026-10-30T01:00:00Z');
const row=(i,overrides={})=>({
  id:hash(i),at:now,model:'Fixture',uncached:10,cacheRead:20,cacheWrite:0,output:30,partial:false,...overrides,
});
const json=(records,scope=account)=>JSON.stringify({schema:1,account:scope,records});

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'ag-index-delta-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  await mkdir(join(directory,account));
  const file=join(directory,account,conversation+'.json');
  const summary=options=>syncAndSummarizeIndex({
    directory,scope:account,now,readRecord:path=>readFile(path,'utf8'),...options,
  });
  const inspect=fn=>{
    const db=new DatabaseSync(toNamespacedPath(join(directory,INDEX_FILENAME)));
    try{return fn(db);}finally{db.close();}
  };
  // Triggers observe committed changes, including those made by another connection.
  const watch=()=>inspect(db=>db.exec(`
    CREATE TABLE changes(op TEXT, request_id TEXT);
    CREATE TRIGGER added AFTER INSERT ON source_rows BEGIN INSERT INTO changes VALUES('add',new.request_id); END;
    CREATE TRIGGER revised AFTER UPDATE ON source_rows BEGIN INSERT INTO changes VALUES('edit',new.request_id); END;
    CREATE TRIGGER removed AFTER DELETE ON source_rows BEGIN INSERT INTO changes VALUES('remove',old.request_id); END;
    CREATE TRIGGER invalidated AFTER DELETE ON scope_summary_cache BEGIN INSERT INTO changes VALUES('cache',old.scope); END;
  `));
  const changes=()=>inspect(db=>{
    const rows=db.prepare('SELECT * FROM changes ORDER BY op,request_id').all();
    db.exec('DELETE FROM changes');
    return rows.map(r=>[r.op,r.request_id]);
  });
  const source=()=>inspect(db=>db.prepare('SELECT * FROM source_files WHERE account=?').get(account));
  return {directory,file,summary,inspect,watch,changes,source};
}

test('small JSON reconciles external replacement, sparse fields, duplicate winners and forced rechecks',async t=>{
  const {file,summary,watch,changes,source}=await fixture(t);
  await writeFile(file,json([row(0),row(1),row(2),row(3)]));
  assert.equal((await summary()).totalTokens,240);
  const original=source();
  watch();
  const rows=[
    row(3),row(1,{output:1}),row(1,{output:2}),row(1,{output:2,model:'loses tie'}),
    row(0,{at:null,model:'Unknown',cacheRead:null,uncached:30,partial:true}),row(4),
  ];
  await writeFile(file+'.new',json(rows));
  await rename(file+'.new',file);
  const updated=await summary();
  assert.equal(updated.requests,4);
  assert.equal(updated.totalTokens,212);
  assert.equal(updated.unknownTokens,60);
  assert.equal(updated.partialRequests,1);
  assert.deepEqual(updated.models,['Fixture','Unknown']);
  assert.equal(source().source_id,original.source_id);
  assert.deepEqual(changes(),[
    ['add',hash(4)],['cache',account],...[hash(0),hash(1)].sort().map(id=>['edit',id]),['remove',hash(2)],
  ]);

  const dirtyFiles=new Set([account+'/'+conversation+'.json']);
  await summary({dirtyFiles});
  assert.deepEqual(changes(),[],'same projection keeps both rows and aggregate cache');
  // A forced recheck must honor data changes even with identical file metadata.
  const changed=await summary({dirtyFiles,readRecord:async()=>json([row(3,{uncached:0,output:40}),...rows.slice(1)])});
  assert.equal(changed.days[0].models.Fixture.output,72);
  assert.deepEqual(changes(),[['cache',account],['edit',hash(3)]]);
});

test('duplicates compare against the first new winner even when one copy matches the old row',async t=>{
  const {file,summary,watch,changes}=await fixture(t);
  await writeFile(file,json([row(0),row(1),row(2),row(3)]));
  await summary();
  watch();
  await writeFile(file,json([
    row(0),row(0,{output:1}),row(0,{model:'loses tie'}),
    row(1),row(1,{output:40}),
    row(2,{output:1}),row(2),
    row(3,{model:'First'}),row(3),
  ]));
  const updated=await summary({readRecord:null});
  assert.equal(updated.requests,4);
  assert.equal(updated.totalTokens,250);
  assert.deepEqual(updated.models,['First','Fixture']);
  assert.deepEqual(changes(),[['cache',account],...[hash(1),hash(3)].sort().map(id=>['edit',id])]);
});

test('a failed index write rolls back removals and file metadata, allowing a clean retry',async t=>{
  const {file,summary,watch,changes,source,inspect}=await fixture(t);
  await writeFile(file,json([row('old'),row('retained')]));
  await summary();
  const original=source();
  watch();
  inspect(db=>db.exec("CREATE TRIGGER fail BEFORE INSERT ON source_rows BEGIN SELECT RAISE(ABORT,'expected write failure'); END"));
  await writeFile(file,json([row('retained'),row('new'),row('another')]));
  await assert.rejects(summary(),/expected write failure/);
  assert.deepEqual(source(),original);
  assert.deepEqual(changes(),[]);
  inspect(db=>db.exec('DROP TRIGGER fail'));
  assert.equal((await summary()).requests,3);
});

test('streamed JSON, SQLite migration and JSON fallback use one source and only commit differences',async t=>{
  const {file,summary,watch,changes,source}=await fixture(t);
  const sqlite=file.replace(/\.json$/,'.sqlite');
  const rows=Array.from({length:5500},(_,i)=>row(i,{model:'Long model '+'x'.repeat(50)}));
  await writeFile(file,json(rows));
  assert.ok((await stat(file)).size>1024*1024);
  let directReads=0;
  assert.equal((await summary({readRecord:()=>{directReads++;}})).requests,rows.length);
  assert.equal(directReads,0);
  const original=source();
  watch();

  rows.push(row('new'));
  await writeFile(file,json(rows));
  assert.equal((await summary({readRecord:null})).requests,rows.length);
  assert.deepEqual(changes(),[['add',hash('new')],['cache',account]]);
  const db=new DatabaseSync(toNamespacedPath(sqlite));
  try{
    db.exec('CREATE TABLE meta(account TEXT); CREATE TABLE records(id TEXT PRIMARY KEY,j TEXT); BEGIN');
    db.prepare('INSERT INTO meta VALUES(?)').run(account);
    const put=db.prepare('INSERT INTO records VALUES(?,?)');
    for(const r of [...rows,row('more')])put.run(r.id,JSON.stringify(r));
    db.exec('COMMIT');
    assert.equal((await summary()).requests,rows.length+1);
    assert.equal(source().source_id,original.source_id);
    assert.deepEqual(changes(),[['add',hash('more')],['cache',account]]);

    db.prepare('UPDATE records SET j=? WHERE id=?').run(JSON.stringify(row('more',{output:1})),hash('more'));
    assert.equal((await summary()).totalTokens,rows.length*60+31);
    assert.deepEqual(changes(),[['cache',account],['edit',hash('more')]]);
  }finally{db.close();}
  await unlink(sqlite);
  assert.equal((await summary()).requests,rows.length);
  assert.equal(source().source_id,original.source_id);
  assert.deepEqual(changes(),[['cache',account],['remove',hash('more')]]);
});

test('Windows indexes long SQLite ledger paths on a fresh index',{skip:process.platform!=='win32'},async t=>{
  const {directory}=await fixture(t);
  const long=join(directory,'nested-'.repeat(26));
  await mkdir(join(long,account),{recursive:true});
  const path=join(long,account,conversation+'.sqlite');
  assert.ok(path.length>260);
  const db=new DatabaseSync(toNamespacedPath(path));
  try{
    db.exec('CREATE TABLE meta(account TEXT); CREATE TABLE records(id TEXT PRIMARY KEY,j TEXT)');
    db.prepare('INSERT INTO meta VALUES(?)').run(account);
    db.prepare('INSERT INTO records VALUES(?,?)').run(hash('long'),JSON.stringify(row('long')));
  }finally{db.close();}
  const result=await syncAndSummarizeIndex({directory:long,scope:account});
  assert.equal(result.requests,1);
  assert.equal(result.unreadableFiles,0);
});

test('cancelled streams keep the previous index, invalid tails cannot publish partial rows',async t=>{
  const {file,summary,watch,changes,source}=await fixture(t);
  await writeFile(file,json([row('old')]));
  await summary();
  const original=source();
  watch();
  const rows=Array.from({length:1500},(_,i)=>row(i));
  await writeFile(file,json(rows));
  let checks=0;
  await assert.rejects(summary({readRecord:null,onCheck(){
    if(++checks===700)throw Object.assign(Error('cancelled'),{code:INDEX_CANCELLED});
  }}),{code:INDEX_CANCELLED});
  assert.deepEqual(source(),original);
  assert.deepEqual(changes(),[]);

  await writeFile(file,JSON.stringify({schema:1,records:rows,account:other}));
  const bad=await summary({readRecord:null});
  assert.equal(bad.requests,0);
  assert.equal(bad.unreadableFiles,1);
  assert.deepEqual(changes(),[['cache',account],['remove',hash('old')]]);
  await writeFile(file,json([row('new')]));
  const recovered=await summary();
  assert.equal(recovered.requests,1);
  assert.equal(recovered.unreadableFiles,0);
  assert.deepEqual(changes(),[['add',hash('new')],['cache',account]]);
});

test('a different account with the same conversation hash invalidates ownership and all cached scopes',async t=>{
  const {file,directory,summary}=await fixture(t);
  const second=join(directory,other,conversation+'.json');
  await mkdir(join(directory,other));
  await writeFile(file,json([row(1),row(2)]));
  await writeFile(second,json([row(3)],other));
  assert.equal((await summary()).requests,2);
  assert.equal((await summary({scope:'all'})).requests,3);
  await writeFile(second,json([row(1,{output:50}),row(3)],other));
  assert.equal((await summary({scope:other})).requests,1);
  const first=await summary();
  assert.equal(first.requests,1);
  assert.equal(first.unattributedRequests,1);
  assert.equal((await summary({scope:'all'})).totalTokens,200);
  await unlink(second);
  assert.equal((await summary()).requests,2);
  assert.equal((await summary({scope:'all'})).accountsCount,1);
});
