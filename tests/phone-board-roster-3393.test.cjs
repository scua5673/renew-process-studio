// 3.393 폰보드 «선수 불러오기» — 고른 선수단 선수를 우리 팀에 넣는 순수 규칙(rosterPlan)과 배선(가용인원 셈은 큰 작전판과 같은 dayState).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('../studio/board-phone-board.js');
const src=fs.readFileSync(path.join(__dirname,'../studio/board-phone-board.js'),'utf8');
const pl=(id,name,no,pos)=>({id,name,no:String(no),pos});

test('tokens on the pitch get names only: same shirt number first, the 1 slot gets a keeper, the rest in squad order',()=>{
  const d=P.docNew('11','4-3-3',true),us=d.players.filter(p=>p.team==='us'),before=JSON.stringify(d);
  const sel=[pl('a','필드1',21,'CB'),pl('b','키퍼',31,'GK'),pl('c','아홉',9,'ST'),pl('d','필드2',22,'CM')];
  const r=P.rosterPlan(d,sel);
  assert.equal(JSON.stringify(d),before,'the plan does not touch the document');
  const by=n=>r.set[us.find(p=>p.num===String(n)).id];
  assert.equal(by(9),'아홉');assert.equal(by(1),'키퍼');
  const rest=us.filter(p=>p.num!=='1'&&p.num!=='9').map(p=>r.set[p.id]);
  assert.deepEqual(rest.filter(Boolean),['필드1','필드2'],'remaining slots in squad order');
  assert.equal(rest.filter(v=>v==='').length,rest.length-2,'unfilled slots are cleared');
  assert.deepEqual([r.n,r.left,r.add.length],[4,0,0]);
  assert.ok(d.players.filter(p=>p.team==='op').every(p=>!(p.id in r.set)),'the other team is not touched');
});

test('more players than slots: the extra are reported, not placed; a keeper waits for the 1 slot',()=>{
  const d=P.docNew('5','1-2-1',false),us=d.players.filter(p=>p.team==='us');
  const sel=Array.from({length:8},(_,i)=>pl('p'+i,'선수'+i,40+i,i===7?'GK':'CM'));
  const r=P.rosterPlan(d,sel);
  assert.equal(r.n,us.length);assert.equal(r.left,8-us.length);assert.equal(r.add.length,0);
  assert.equal(r.set[us.find(p=>p.num==='1').id],'선수7','the keeper takes the 1 slot even from the end of the list');
});

test('no own tokens (training pitch): new tokens in rows from the bottom, squad numbers kept, every scene-safe id is new',()=>{
  const d=P.docNew('g20','',false,null,{min:15});d.players.push({id:7,team:'op',num:'4',name:'',x:3,y:3});
  const sp=P.SPECS.g20,sel=[pl('a','가',7,'CM'),pl('b','나','', 'GK'),pl('c','다',7,'ST'),pl('d','라','', 'CB'),pl('e','마',10,'CB'),pl('f','바',11,'CB')];
  const r=P.rosterPlan(d,sel);
  assert.deepEqual(r.add.map(p=>p.num),['7','1','2','3','10','11'],'own number · keeper 1 · free numbers from 2 · no duplicates');
  assert.deepEqual(r.add.map(p=>p.id),[8,9,10,11,12,13]);
  assert.ok(r.add.every(p=>p.team==='us'&&p.x>0&&p.x<sp.w&&p.y>0&&p.y<sp.h&&p.x*2%1===0&&p.y*2%1===0),'inside the pitch, on the half-metre grid');
  assert.ok(r.add[5].y<r.add[0].y,'the sixth starts a second row above');
  assert.equal(new Set(r.add.map(p=>p.x+','+p.y)).size,6);
  assert.deepEqual([r.n,r.left],[6,0]);
  const many=Array.from({length:60},(_,i)=>pl('m'+i,'선수'+i,'', 'CM')),big=P.rosterPlan(d,many);
  assert.equal(d.players.length+big.add.length,40,'stops at the player limit');assert.equal(big.left,21);
});

test('wiring: the sheet reads the squad through the big board import (availability of today), nothing is stored',()=>{
  assert.match(src,/S\.dayState\(meta,r,td,td,P\)/,'the same day model as the availability screen');
  assert.match(src,/S\.read\(win,'team'\)/);assert.match(src,/R\.check\(\)/,'the squad is re-checked at import');
  assert.match(src,/R\.avail==='all'\|\|r\.availability==='ok'/,'default tick = available today');
  assert.ok(!/setItem\(/.test(src.slice(src.indexOf('function ymd('),src.indexOf('function canWrite('))),'no new storage');
  assert.match(src,/data-phb="roster" aria-label="선수 불러오기"/,'entry in the «놓기» row');
  assert.match(src,/'phbNote','phbRos'\]/,'the sheet closes with the others');
});
