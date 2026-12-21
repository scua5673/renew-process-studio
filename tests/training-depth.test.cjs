'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {assign}=require('../studio/training-depth.js');
const load=require('../studio/team-load.js');
const form=[[.045,.5,1,'GK'],[.15,.15,3,'LB'],[.15,.38,4,'LCB'],[.15,.62,5,'RCB'],[.15,.85,2,'RB'],
  [.30,.30,8,'LCM'],[.26,.50,6,'DM'],[.30,.70,10,'RCM'],[.45,.20,7,'LW'],[.46,.50,9,'ST'],[.45,.80,11,'RW']];
const sizes=groups=>groups.map(g=>g.length);
const names=g=>g.map(r=>r.p.name);
const countGK=g=>g.filter(r=>r.p.pos==='GK').length;

function squad(){
  const team={players:[],positions:[],meta:{tbCards:[],tbSlots:[]}},list=[];
  for(const [i,[x,y,,pos]] of form.entries()){
    const ab=i===2||i===3?'CB':pos,id='card'+i;
    team.positions.push({id,name:ab});
    team.meta.tbCards.push(id);
    team.meta.tbSlots.push({ab,x:x*200,y:y*100});
    for(let j=1;j<=(i>0&&i<=5?4:3);j++){
      const p={id:id+'-'+j,name:pos+j,no:String(90-list.length),pos:ab,kind:'team'};
      team.players.push({id:p.id,posId:id});
      list.push(p);
    }
  }
  return {team,list};
}

test('38 players use the squad depth order and distinct card IDs even with two CB cards',()=>{
  const {team,list}=squad();
  list.reverse();
  const before=JSON.stringify({team,list,form});
  const groups=assign(list,team,form);
  assert.deepEqual(sizes(groups),[11,11,11,5]);
  assert.deepEqual(groups.map(countGK),[1,1,1,0]);
  for(let i=0;i<3;i++)assert.deepEqual(names(groups[i]),form.map(s=>s[3]+(i+1)));
  assert.deepEqual(names(groups[3]),['LB4','LCB4','RCB4','RB4','LCM4']);
  assert.deepEqual(groups[0][2].slot,[.3,.38,3,'CB']);
  assert.deepEqual(groups[0][3].slot,[.3,.62,4,'CB']);
  assert.deepEqual(new Set(groups.flat().map(r=>r.p)),new Set(list));
  groups[0][0].slot[0]=1;
  assert.notEqual(groups[1][0].slot[0],1);
  assert.equal(JSON.stringify({team,list,form}),before);
});

test('the selected group promotes the first available player without reintroducing omitted names',()=>{
  const {team,list}=squad();
  const chosen=list.filter(p=>p.name.endsWith('2')||p.name==='GK3'||p.name==='LB4');
  const groups=assign(chosen,team,form);
  assert.deepEqual(sizes(groups),[11,2]);
  assert.deepEqual(names(groups[0]),form.map(s=>s[3]+'2'));
  assert.deepEqual(names(groups[1]),['GK3','LB4']);
  assert.ok(groups.flat().every(r=>chosen.includes(r.p)));
});

test('reserve the next side’s keeper and first choices before filling gaps from other positions',()=>{
  const list=['GK','GK','CB','CB','CB','CB','LB','LB','CF','CF',...Array(12).fill('RW')]
    .map((pos,i)=>({pos,name:String(i)}));
  const groups=assign(list,null,form);
  assert.deepEqual(sizes(groups),[11,11]);
  assert.deepEqual(groups.map(countGK),[1,1]);
  for(const i of [0,1]){
    const first=groups[i].slice(0,4);
    assert.deepEqual(names(first),[i,6+i,2+2*i,3+2*i].map(String));
    assert.equal(groups[i].find(r=>r.slot[3]==='ST').p,list[8+i]);
  }
  const twelve=assign(list.slice(0,12),null,form);
  assert.deepEqual(sizes(twelve),[11,1]);
  assert.deepEqual(twelve.map(countGK),[1,1]);
});

test('invalid saved coordinates use the supplied formation and its near-position matching',()=>{
  const {team}=squad();
  team.meta.tbSlots[3].x='invalid';
  const list=[{pos:'왼쪽 미드필더'},{pos:'골키퍼'},{pos:'CF'}];
  const code=v=>({'왼쪽 미드필더':'LM','골키퍼':'GK'})[v]||load.code(v);
  const [g]=assign(list,team,form,{code,base:load.base,group:load.group});
  assert.deepEqual(g.map(r=>r.slot[3]),['GK','LW','ST']);
  assert.deepEqual(g.map(r=>list.indexOf(r.p)),[1,0,2]);
  assert.equal(g[0].slot[0],form[0][0]);
});

test('all selected rows survive sparse rosters, missing positions and repeated names exactly once',()=>{
  for(let n=0;n<=70;n++){
    const list=Array.from({length:n},(_,i)=>({name:'동명',pos:['','DM','GK','CB','RW','CF',''][i%7]}));
    const groups=assign(list,{},form);
    assert.equal(groups.length,Math.ceil(n/11));
    assert.equal(groups.flat().length,n);
    assert.equal(new Set(groups.flat().map(r=>r.p)).size,n);
    groups.forEach((g,i)=>{
      assert.equal(g.length,Math.min(11,n-11*i));
      assert.equal(new Set(g.map(r=>r.slot[2])).size,g.length);
      assert.ok(g.every(r=>list.includes(r.p)));
    });
  }
});
