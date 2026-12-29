const test=require('node:test');
const assert=require('node:assert/strict');
const course=require('../studio/community-course');
const fifa=require('../studio/community-fifa');
const idx=require('../studio/fifa-packs/index.json');
fifa.setIndex(idx);

function read(id){
  const session=idx.sessions.find(e=>e.id===id);
  const drill=require('../studio/fifa-packs/'+id+'.json').drills[0];
  const src=fifa.post(fifa.list().find(e=>e.url===drill.fifa.url),drill);
  const stages=drill.trainings;
  const models=stages.map(t=>course.course({item:{trainings:[structuredClone(t)]}},src));
  return {session,stages,models};
}
for(const [id,counts,minutes] of [['006',[16,11,11,13],75],['007',[8,8,12,22],70]]){
  test('FIFA '+id+' · the four written parts and all saved boards agree',()=>{
    const {session,stages,models}=read(id);
    assert.deepEqual(session.players,[Math.min(...counts),Math.max(...counts)]);
    assert.equal(session.trainings.length,counts.length);
    for(const [i,t] of stages.entries()){
      const m=models[i];
      assert.equal(m.parts,counts.length);
      assert.equal(m.total,minutes);
      assert.equal(m.stage.verified,true);
      assert.equal(m.stage.conflict,false);
      assert.ok(m.objective&&m.main&&t.setup&&t.coaching);
      assert.equal(t.snap.players.length,counts[i]);
      assert.equal(t.frames.length,session.trainings[i].scenes);
      assert.deepEqual(t.snap,t.frames[0].snap);
      for(const {snap,cap} of t.frames){
        assert.equal(snap.players.length,counts[i]);
        assert.ok(cap&&snap.ball);
        assert.deepEqual(snap.players.map(p=>p.id),t.snap.players.map(p=>p.id));
      }
    }
  });
}
test('Peacock has eight pairs and two distinct 4v4+3 games with different areas and roles',()=>{
  const {stages:[pair,outside,inside,goals],models}=read('006');
  for(let i=1;i<=8;i++)assert.equal(pair.snap.players.filter(p=>+p.num===i).length,2);
  assert.equal(pair.snap.equipment.filter(p=>p.team==='ball').length,7);
  assert.match(models[0].facts[3][1],/공 8개/);
  assert.equal(models[1].facts[1][1],'30 × 25m');
  assert.match(models[2].facts[1][1],/20 × 20m.*3 × 3m/);
  for(const t of [outside,inside])for(const {snap} of t.frames){
    assert.equal(snap.players.filter(p=>p.team==='yellow').length,3);
  }
  assert.ok(outside.frames.every(f=>f.snap.players.filter(p=>p.team==='blue').every(p=>[72,668].includes(p.y))));
  const touches=outside.frames.map(f=>f.snap.players.find(p=>p.team==='yellow'&&Math.hypot(p.x-f.snap.ball.x,p.y-f.snap.ball.y)<30)?.id).filter(Boolean);
  assert.deepEqual([...new Set(touches)],[301,302,303]);
  assert.equal(goals.snap.players.filter(p=>p.pos==='GK').length,2);
});
test('Johnson · coaching, timing, both keepers and a 4-3-3 on each side',()=>{
  const {stages,models}=read('007');
  assert.deepEqual(models.map(m=>m.stage.timeNote),['운영 예시','운영 예시','운영 예시','원문']);
  assert.match(models[2].facts[3][1],/큰 골 1개.*미니 골 2개/);
  assert.equal(models[3].facts[1][1],'70 × 40m');
  const last=stages[3];
  assert.equal(last.minutes,15);
  for(const team of ['red','blue']){
    const players=last.snap.players.filter(p=>p.team===team);
    assert.equal(players.length,11);assert.equal(players.filter(p=>p.pos==='GK').length,1);
    assert.equal(new Set(players.map(p=>p.num)).size,11);
  }
  assert.ok(last.frames[2].snap.players.find(p=>p.id===109).x<last.snap.players.find(p=>p.id===109).x);
  assert.ok(last.frames[4].snap.players.find(p=>p.id===107).x>last.snap.players.find(p=>p.id===107).x);
});
test('an unreviewed stage cannot inherit the verified note. Keep the author’s times and warn on a conflict',()=>{
  const {models}=read('008');
  assert.equal(models[1].stage.verified,false);
  assert.equal(models[1].stage.conflict,true);
  assert.ok(models[1].stage.notes.some(note=>note.includes('4부')&&note.includes('3단계')));
  assert.ok(read('133').models[0].stage.notes.some(note=>note.includes('7부')));
  assert.equal(read('037').models[1].stage.different,true);
  assert.match(models[1].facts[2][1],/15분.*4분 × 4회/);
  const m=course.course({item:{snap:{players:[{}, {coach:true}]}}},{item:{}});
  assert.match(m.stage.pitch,/1명.*코치 1명/);
  assert.equal(m.stage.clip,'정지 도식');
});
