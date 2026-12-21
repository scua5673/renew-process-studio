const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const course=require('../studio/community-course.js');
const clubs=require('../studio/community-clubs.js');
const fifa=require('../studio/fifa-packs/index.json');
function read(file){return JSON.parse(fs.readFileSync(path.join(__dirname,'../studio',file),'utf8'));}
test('all indexed FIFA stages expose the current rules, setup and progression',()=>{
  let total=0;
  for(const session of fifa.sessions){
    const item=read('fifa-packs/'+session.id+'.json').drills[0];
    for(const tr of item.trainings){
      const m=course.course({item:{trainings:[tr]}},{title:item.name,item,fifa:true});
      assert.equal(m.parts,session.trainings.length);
      assert.ok(m.facts.slice(0,3).every(f=>f[1]),session.id);
      assert.ok(m.main.length&&m.objective.length&&m.progress,session.id+' '+tr.name);
      total++;
    }
  }
  assert.ok(total>=578);
});
test('club sessions keep each authored exercise, total session time and original board',()=>{
  for(const entry of clubs.catalog){
    const item=read('club-training/'+entry.code+'.json');
    const source=clubs.asPost(entry,item);
    for(const tr of source.item.trainings){
      const m=course.course({item:{trainings:[tr]}},source);
      assert.equal(m.parts,source.item.trainings.length);
      assert.equal(m.total,Number(item.minutes));
      assert.ok(m.main&&m.title&&!m.title.startsWith('PS'),entry.code);
    }
  }
});
test('display changes never reach the board used for saving the session',()=>{
  const item=read('fifa-packs/002.json').drills[0],before=JSON.stringify(item);
  const {copy,bounds}=course.board({trainings:[item.trainings[0]]});
  assert.equal(copy.trainings[0].snap.pitchTheme,'grass');
  assert.equal(copy.trainings[0].frames[0].snap.tokShape,'shirt');
  assert.equal(JSON.stringify(item),before);
  assert.ok(bounds);
  for(const f of item.trainings[0].frames){
    for(const p of [...f.snap.players,...f.snap.equipment]){
      assert.ok(p.x>=bounds[0]&&p.x<=bounds[0]+bounds[2]&&p.y>=bounds[1]&&p.y<=bounds[1]+bounds[3]);
    }
  }
});
test('purpose groups show the selected drill, with authored counts and no fabricated sizes',()=>{
  const tr={players:14,minutes:12,overview:'전진 패스',func:'진행\n패스로 시작합니다.',snap:{equipment:[{team:'goalV'}]}};
  const source={curriculum:true,title:'빌드업',item:{trainings:[tr,{minutes:10}]}};
  const m=course.course({item:{trainings:[tr]}},source);
  assert.deepEqual(m.facts.map(f=>f[1]),['14명',undefined,'12분','골대 1개']);
  assert.equal(m.total,22);
  assert.equal(m.main,'패스로 시작합니다.');
});
