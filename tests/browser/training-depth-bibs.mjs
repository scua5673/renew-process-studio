import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SIZES,SHOTS,WT,A} from '../fixtures/team-app.mjs';

const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
SIZES.training={engine,ctx:{...SIZES.desktop.ctx,viewport:{width:1676,height:885}}};
// The eleven squad cards in their own order. Players are consecutive by position,
// with shirt numbers descending within each depth chart. Neither order is a team.
const slots=[['GK',14,50],['LB',32,14],['LCB',29,34],['RCB',29,66],['RB',32,86],
 ['DM',46,50],['CM',57,32],['AM',57,68],['LW',79,15],['RW',79,85],['CF',89,50]];
const main=fx.db.get(WT+'|scout_tool_v1'),seed=JSON.parse(main.v),expected=[[],[],[],[]];
seed.meta.form='433';
seed.meta.tbSlots=slots.map(([ab,x,y])=>({ab,x,y}));
seed.meta.tbCards=slots.map(([ab])=>'pos_'+ab);
seed.meta.tbXY=Object.fromEntries(slots.map(([ab,x,y])=>['pos_'+ab,{x,y}]));
seed.players=[];
function add(pos,depth,status='ok'){
 const i=seed.players.length+1,id='vp'+String(i).padStart(2,'0'),name='선수'+String(i).padStart(2,'0');
 const p={id,name,num:String(60-i),posId:'pos_'+pos,posName:pos,grp:i%2?'A팀':'B팀',status,type:'ours',levels:{},profile:{}};
 seed.players.push(p);
 if(status==='ok')expected[depth].push(name);
 const k='sq:'+id;
 fx.db.set(WT+'|'+k,{workspace_id:WT,k,v:JSON.stringify(p),cupd:1000,updated_by:A});
}
for(const [pos] of slots){
 const n=['LB','RCB','DM','LW','CF'].includes(pos)?4:3;
 for(let d=0;d<n;d++)add(pos,d);
}
slots.forEach(([pos],i)=>add(pos,0,i<5?'rehab':'injury'));
main.v=JSON.stringify(seed);
try{
 const {page,logs}=await openApp(fx,'training',{browsers});
 await page.locator('#appSeg [data-app="board"]:not([data-train])').click();
 const f=await(await page.waitForSelector('#fBoard')).contentFrame();
 await f.waitForFunction(()=>window.PSBoardScoutImport&&window.__boardReady&&window.__boardRestoreDone&&window._boardPrivateLoaded&&boardPrivateCurrent(_boardPrivateOwner));
 await f.waitForFunction(()=>{try{PSBoardScoutImport.teamContext(window);return true;}catch(_){return false;}});
 const source=await f.evaluate(()=>localStorage.getItem('scout_tool_v1'));
 await page.evaluate(()=>document.querySelector('#appSeg [data-app=design]').click());
 await f.locator('#dfNew').click();
 await f.locator('#vCreateChooser .vcc-item').filter({hasText:'훈련 설계'}).click();
 await f.locator('body.editing #editorModal.on').waitFor();
 await f.locator('#epNameTop').fill('선수단 뎁스 훈련');
 const all=f.locator('#epSquadRow .ep-sq-all');
 await all.click();
 await f.waitForFunction(()=>state.players.filter(p=>!p.coach&&p.name).length===38);
 await f.evaluate(()=>document.fonts.ready.then(()=>true));
 await f.waitForFunction(()=>document.getElementById('cs-ftoast')?.getAttribute('aria-hidden')!=='false');
 await page.screenshot({path:path.join(SHOTS,'training-depth-bibs-'+engine+'.png')});
 assert.deepEqual(await f.evaluate(()=>[session.pGk,session.pField,session.pRehab,session.pOut]),['3','35','5','6']);
 async function check(){
  const {players,keys,overlaps}=await f.evaluate(()=>{
   const pitch=PR(),boxes=[],overlaps=[];
   const players=state.players.filter(p=>!p.coach).map(p=>{
    const token=document.querySelector('#tokenLayer [data-kind="player"][data-id="'+p.id+'"]');
    const vest=token.querySelector('.ps-bib'),label=[...token.querySelectorAll('text')].find(n=>n.textContent===p.name);
    // Test visible SVG parts separately so an enlarged transparent hit area or the
    // empty space next to a name cannot create a spurious collision.
    for(const part of [token.querySelector('.tok-c'),vest,token.querySelector('rect[rx]'),label]){
     if(!part)continue;
     const r=part.getBoundingClientRect();
     if(r.width<=0||r.height<=0)throw Error('Hidden token part for '+p.name);
     for(const b of boxes)if(b.id!==p.id&&Math.min(r.right,b.r.right)-Math.max(r.left,b.r.left)>.5&&
        Math.min(r.bottom,b.r.bottom)-Math.max(r.top,b.r.top)>.5)overlaps.push([b.name,p.name]);
     boxes.push({id:p.id,name:p.name,r});
    }
    return {name:p.name,team:p.team,pos:p.pos,bib:p.bib,fill:vest?.getAttribute('fill'),named:!!label,
     x:(p.x-pitch.L)/pitch.PW,y:(p.y-pitch.T)/pitch.PH};
   });
   return {players,keys:PSTeams.KEYS.slice(0,4),overlaps};
  });
  assert.equal(players.length,38);
  assert.equal(new Set(players.map(p=>p.name)).size,38);
  const colors=keys.map((team,i)=>{
   const members=players.filter(p=>p.team===team);
   assert.deepEqual(members.map(p=>p.name).sort(),expected[i].slice().sort(),'one depth tier per team '+team);
   assert.equal(members.filter(p=>p.pos==='GK').length,i<3?1:0);
   const color=members[0].bib;
   assert.match(color,/^#[0-9a-f]{6}$/i);
   assert.ok(members.every(p=>p.named&&p.bib===color&&p.fill.toLowerCase()===color.toLowerCase()),'visible names and matching bibs');
   return color.toLowerCase();
  });
  assert.equal(new Set(colors).size,4);
  for(const axis of ['x','y']){
   const v=players.map(p=>p[axis]),lo=Math.min(...v),hi=Math.max(...v);
   assert.ok(lo>=0&&lo<.15&&hi>.85&&hi<=1,'use both ends of '+axis+' within pitch, got '+lo+'..'+hi);
  }
  assert.deepEqual(overlaps,[],'players and name tags must stay clear of one another');
 }
 await check();
 await all.click();
 await f.waitForFunction(()=>document.getElementById('cs-ftoast')?.getAttribute('aria-hidden')==='false');
 await check();
 await f.locator('#editorDone').click();
 await f.waitForFunction(()=>!document.body.classList.contains('editing'));
 await f.waitForFunction(async()=>(await libGet()).some(d=>d.name==='선수단 뎁스 훈련'));
 await f.evaluate(async()=>openLibDrawEditor((await libGet()).find(d=>d.name==='선수단 뎁스 훈련').libId,false));
 await f.locator('body.editing #editorModal.on').waitFor();
 await f.waitForFunction(()=>state.players.some(p=>p.name));
 await check();
 assert.equal(await f.evaluate(()=>localStorage.getItem('scout_tool_v1')),source);
 assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[]);
 console.log('training-depth-bibs ok',engine);
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
