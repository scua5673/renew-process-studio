const {test} = require('node:test');
const assert = require('node:assert/strict');
const C = require('../studio/community-clubs');
const TX = require('../studio/community-tax');
const Detail = require('../studio/community-detail');
const T = require('../studio/community-training');
const b = C.catalog.find(v=>v.code==='PS002');
const drill = require('../studio/club-training/PS002.json');
test('Public drill links open training and reject arbitrary paths',()=>{
  const sections=require('../studio/community-sections');
  assert.equal(sections.initial('?club=PS002','read'),'training');
  assert.equal(sections.initial('?club=all','field'),'training');
  assert.equal(sections.initial('?club=../../other','field'),'field');
});
test('Club drills are distinct from member posts and the 314-drill training catalog',()=>{
  assert.equal(T.known({id:'club-PS002'}),false);
  assert.equal(new Set(C.catalog.map(x=>x.code)).size,C.catalog.length);
  assert.throws(()=>C.asPost({...b},drill));
  assert.throws(()=>C.asPost(b,{...drill,name:'PS003'}));
  assert.throws(()=>C.asPost(b,{...drill,snap:{players:[]}}));
  assert.ok(C.catalog.every(e=>/^PS\d+$/.test(e.code)&&!e.file));
});
test('A coach can find the same 10-player drill across both phases by code, team, coach or drill type',()=>{
  const meta = C.tax(b,TX);
  assert.deepEqual(meta.topics,['trd','tra']);
  assert.deepEqual(meta.subs,['std_dt_1','std_at_1']);
  assert.equal(meta.min,10);
  assert.equal(meta.max,10);
  for(const topic of ['trd','tra']){
    TX.set({topic,age:'성인',n:10,any:false});
    for (const q of ['ps002', '한지플릭 3v3', '바르셀로나 역압박', '빠른 역습', '10명 론도']) {
      assert.deepEqual(C.matches([b],{q,club:'바르셀로나',kind:'론도',checkTax:true},TX),[b]);
    }
  }
  assert.equal(C.matches([b],{club:'리버풀'},TX).length,0);
  assert.equal(C.matches([b],{kind:'1대1'},TX).length,0);
  for(const opts of [{topic:'def'},{topic:'tra',n:9},{age:'U8',any:true}]){
    TX.set(opts);
    assert.equal(C.matches([b],{checkTax:true},TX).length,0);
  }
  TX.set({topic:'',age:'',any:true,n:12});
});
test('PS002 has the same ten bibs in every frame, a coach outside the count, and a complete training detail',()=>{
  const p=C.asPost(b,drill),m=Detail.model(p,p);
  assert.equal(m.source,'프로팀 훈련');
  assert.ok(m.facts.some(x=>x.value==='10명'));
  assert.ok(m.panels.coaching.length && m.panels.description.length);
  assert.equal(p.item.trainings[0].frames.length,40);
  for (const s of [drill.snap,...drill.frames.map(f=>f.snap)]) {
    assert.equal(s.players.filter(x=>x.coach).length,1);
    const players=s.players.filter(x=>!x.coach);
    assert.equal(players.length,10);
    for(const player of players) assert.equal(player.bib,player.num==='N'?'#4ade80':['#f472b6','#facc15','#38bdf8'][Math.floor((+player.num-1)/3)]);
  }
});
