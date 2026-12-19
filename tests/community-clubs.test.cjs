const {test} = require('node:test');
const assert = require('node:assert/strict');
const C = require('../studio/community-clubs');
const TX = require('../studio/community-tax');
const Detail = require('../studio/community-detail');
const T = require('../studio/community-training');
const b = C.catalog.find(v=>v.code==='PS001');
const drill = require('../studio/club-training/PS001.json');
test('Public drill links open training and reject arbitrary paths',()=>{
  const sections=require('../studio/community-sections');
  assert.equal(sections.initial('?club=PS001','read'),'training');
  assert.equal(sections.initial('?club=all','field'),'training');
  assert.equal(sections.initial('?club=../../other','field'),'field');
});
test('Club drills are distinct from member posts and the 314-drill training catalog',()=>{
  assert.equal(T.known({id:'club-PS001'}),false);
  assert.equal(new Set(C.catalog.map(x=>x.code)).size,C.catalog.length);
  assert.throws(()=>C.asPost({...b},drill));
  assert.throws(()=>C.asPost(b,{...drill,name:'PS003'}));
  assert.throws(()=>C.asPost(b,{...drill,snap:{players:[]}}));
  assert.ok(C.catalog.every(e=>/^PS\d+$/.test(e.code)&&!e.file));
});
test('The three public sessions can be found by number, coach, team and role',()=>{
  const expected=[
    ['PS001',7,'att','std_ao_2','바르셀로나','한지 플릭','5대2','DhHj6UBSF29',63],
    ['PS008',13,'tra','std_at_2','바이에른 뮌헨','뱅상 콤파니','전환 론도','DhHkD1eyg8E',76],
    ['PS021',8,'tra','std_at_1','리버풀','아르네 슬롯','미니게임','DhHkJglSCLO',59]
  ];
  for (const [code,n,topic,sub,club,coach,term,reel,count] of expected){
    const entry=C.catalog.find(e=>e.code===code);
    assert.equal(entry.reel,reel);
    const meta=C.tax(entry,TX);
    assert.deepEqual(meta.topics,[topic]);
    assert.deepEqual(meta.subs,[sub]);
    assert.equal(meta.min,n);
    assert.equal(meta.max,n);
    TX.set({topic,age:'성인',n,any:false});
    for(const q of [code.toLowerCase(),coach,term,club,n+'명']){
      assert.deepEqual(C.matches([entry],{q,club,kind:entry.kind,checkTax:true},TX),[entry]);
    }
    for(const opts of [{topic:'def'},{n:n-1},{age:'U8',any:true}]){
      TX.set({topic,age:'성인',any:false,n,...opts});
      assert.equal(C.matches([entry],{q:code,checkTax:true},TX).length,0);
    }
    TX.set({topic:'',age:'',any:true,n:12});
    const drill=require('../studio/club-training/'+code+'.json');
    const post=C.asPost(entry,drill),m=Detail.model(post,post);
    assert.equal(m.source,'프로세스 훈련');
    assert.ok(m.facts.some(x=>x.value===n+'명'));
    assert.ok(m.panels.description.some(x=>x.text===drill.method));
    assert.ok(m.panels.coaching.some(x=>x.text===drill.coaching));
    assert.ok(m.panels.coaching.some(x=>x.text===drill.success));
    assert.ok(m.panels.progressions.some(x=>x.text===drill.prog));
    assert.equal(post.item.trainings[0].frames.length,count);
    const bibs=drill.snap.players.map(p=>[p.num,p.bib]);
    assert.equal(bibs.length,n);
    assert.equal(drill.frames.filter(f=>f.hold>=2.4&&f.hl.length>=2).length,1);
    for(const f of drill.frames){
      assert.deepEqual(f.snap.players.map(p=>[p.num,p.bib]),bibs);
      assert.ok(f.snap.players.every(p=>/^#[0-9a-f]{6}$/i.test(p.bib)));
      assert.ok(Number.isFinite(f.snap.ball.x)&&Number.isFinite(f.snap.ball.y));
    }
  }
  assert.equal(C.matches([b],{club:'리버풀'},TX).length,0);
  assert.equal(C.matches([b],{kind:'1대1'},TX).length,0);
});
