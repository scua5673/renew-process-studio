const test=require('node:test');const assert=require('node:assert/strict');
const T=require('../studio/community-training.js');const TX=require('../studio/community-tax.js');
const row=(i=0,o={})=>Object.assign({id:T.catalog.posts[i].id,owner:T.catalog.owner,owner_name:'이슬기',cat:'bp,std_ao_1',title:'빌드업',summary:'압박을 지나 전진'},o);
test('Process curriculum keeps exactly 314 items in 64 groups across eleven purposes',()=>{assert.equal(T.catalog.purposes.length,11);assert.equal(T.catalog.posts.length,64);assert.equal(new Set(T.catalog.posts.map(p=>p.id)).size,64);assert.equal(T.catalog.posts.reduce((n,p)=>n+p.n,0),314);for(const b of T.catalog.purposes){const ps=T.catalog.posts.filter(p=>p.purpose===b.id);assert.equal(ps.reduce((n,p)=>n+p.n,0),b.n);assert.equal(ps.length,b.groups);assert.ok(b.stage&&b.description);assert.equal(b.source,undefined);}assert.equal(T.catalog.books,undefined);});
test('public collection rejects wrong owners, hidden entries, duplicates and invented ids',()=>{const good=row();const got=T.read([good,good,row(1,{owner:'other'}),row(2,{deleted:true}),row(3,{id:'books-20261026-b99-any'})]);assert.equal(got.length,1);assert.equal(got[0].owner_name,'프로세스');assert.equal(good.owner_name,'이슬기');});
test('coach and training server selectors are disjoint before the coach limit is applied',()=>{for(const m of T.catalog.posts){assert.ok(T.exclude().includes(m.id));assert.ok(T.path('id,title').includes(m.id));}assert.ok(T.path('id').includes('owner=eq.'+T.catalog.owner));assert.ok(T.path('id').includes('deleted=eq.false'));assert.equal(T.known({id:'ordinary-coach-post'}),false);});
test('purpose, format, search and phase filters intersect rather than broadening the result',()=>{const rows=T.read(T.catalog.posts.map((p,i)=>row(i)));const purpose='ao_1';const result=T.choose(rows,{purpose,kind:'rondo',q:'압박',ok:p=>T.tax(p,TX).subs.includes('std_ao_1')});assert.ok(result.length>0);assert.ok(result.every(p=>T.catalog.posts.find(m=>m.id===p.id).purpose===purpose));assert.ok(result.every(p=>T.catalog.posts.find(m=>m.id===p.id).kinds.includes('rondo')));assert.equal(T.choose(rows,{purpose,kind:'rondo',q:'존재하지않는훈련'}).length,0);assert.equal(T.choose(rows,{purpose,ok:()=>false}).length,0);});
test('known group headcounts remain a range and transition phases stay transitions',()=>{const p=row(0,{cat:'tr_def,std_dt_1'});const t=T.tax(p,TX);assert.deepEqual(t.topics,['trd']);assert.equal(t.min,T.catalog.posts[0].min);assert.equal(t.max,T.catalog.posts[0].max);assert.equal(T.total([p]),T.catalog.posts[0].n);});
test('training search matches titles and summaries within the selected purpose',()=>{
  const first=T.catalog.posts[0];
  const other=T.catalog.posts.findIndex(p=>p.purpose!==first.purpose);
  assert.ok(other>0);
  const same={title:'4v2 론도',summary:'빌드업 전환'};
  const rows=T.read([row(0,same),row(other,same)]);
  assert.equal(rows.length,2);
  for(const q of [' 4V2 ','론도','빌드업 전환']){
    assert.deepEqual(T.choose(rows,{purpose:first.purpose,q}).map(p=>p.id),[first.id]);
  }
});
