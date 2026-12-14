/* 3.442 — 커뮤니티 «프로필» 칸: 같은 내용이면 #grid 를 갈아 끼우지 않는다.
   그릴 때마다 innerHTML 을 통째로 바꾸면 누르는 사이(down ↔ up) 단추가 새 요소가 되어 click 이 사라진다(브라우저 시험 profiles-repaint-3442).
   여기서는 모듈을 가짜 문서에 올려 «몇 번 넣었나»를 센다. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../studio/community-profiles.js');

const UID='11111111-1111-4111-8111-111111111111';
function mount(rows){
  const handlers={},host={sets:0,html:'',firstChild:null,lastChild:null,
    get innerHTML(){return this.html;},
    set innerHTML(v){this.sets++;this.html=String(v);this.firstChild=this.lastChild=this.html?{}:null;},   /* 넣을 때마다 새 요소 */
    addEventListener(type,fn){handlers[type]=fn;},
    querySelector(sel){return /pp-edit iframe/.test(sel)&&/class="pp pp-edit"/.test(this.html)?{contentWindow:null}:null;},
    querySelectorAll(){return [];},contains(){return true;}};
  const count={textContent:''},classes=new Set();
  const win={location:{search:''},scrollTo(){},confirm(){return true;},storage:{get:async()=>null}};
  const doc={defaultView:win,head:{appendChild(){}},createElement(){return {};},
    body:{classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)}},
    getElementById(id){return id==='grid'?host:id==='commCount'?count:null;}};
  let on=true,fetches=0;
  const tab=P.create({doc,active:()=>on,query:()=>'',now:()=>Date.parse('2026-12-13T00:00:00Z'),
    fetch:async url=>{fetches++;const own=/owner=eq\.([0-9a-f-]+)/.exec(url);return {status:200,ok:true,json:async()=>(rows||[]).filter(r=>!own||r.owner===own[1])};},
    deps:{sess:()=>({uid:UID,at:'t'}),toast(){},base:()=>'',hd:()=>({})}});
  const click=attrs=>handlers.click({target:{closest(){return {hasAttribute:n=>n in attrs,getAttribute:n=>attrs[n]};}}});
  return {tab,host,count,click,active:v=>{on=v;},fetches:()=>fetches};
}
const settle=async tab=>{for(let i=0;i<50&&tab.state().rows===null;i++)await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));};
const row=(n,o)=>Object.assign({owner:'00000000-0000-4000-8000-00000000000'+n,kind:'player',status:'seek',name:'가상 선수'+n,role:'RB',team:'프로세스FC',want:'',regions:['서울'],birth_year:2010,has_contact:false,
  created_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z',expires_at:'2027-02-01T00:00:00Z',hidden_at:null},o||{});

test('같은 목록은 다시 넣지 않는다 — render() 를 거듭 불러도 요소가 그대로',async()=>{
  const m=mount([row(1),row(2,{kind:'coach'})]);
  m.tab.render();
  assert.match(m.host.html,/불러오는 중/);
  m.tab.render();m.tab.render();
  assert.equal(m.host.sets,1,'받는 중 안내도 한 번만 넣는다');
  await settle(m.tab);
  assert.match(m.host.html,/class="pp-strip"/);assert.match(m.host.html,/data-pp-open/);
  const sets=m.host.sets,first=m.host.firstChild;
  m.tab.render();m.tab.render();m.tab.open('');
  assert.equal(m.host.sets,sets,'같은 내용이면 건너뛴다');
  assert.equal(m.host.firstChild,first,'요소가 바뀌지 않았다');
  assert.equal(m.fetches(),2,'목록 한 번 + 내 줄 한 번 — 다시 그린다고 다시 받지 않는다');
});

test('내용이 바뀌면 다시 넣는다 — 거르기 · 한 장 열기 · 목록으로',async()=>{
  const m=mount([row(1),row(2,{kind:'coach'})]);
  m.tab.render();await settle(m.tab);
  let sets=m.host.sets;
  m.click({'data-pp-kind':'coach'});
  assert.equal(m.host.sets,sets+1);assert.doesNotMatch(m.host.html,/가상 선수1/);assert.match(m.host.html,/가상 선수2/);
  sets=m.host.sets;m.click({'data-pp-kind':'coach'});
  assert.equal(m.host.sets,sets,'같은 칩을 또 눌러도 그대로');
  m.click({'data-pp-kind':'all'});
  assert.equal(m.host.sets,sets+1);assert.match(m.host.html,/가상 선수1/);
  const list=m.host.html;
  m.click({'data-pp-open':row(1).owner});
  assert.match(m.host.html,/data-pp-view="00000000-0000-4000-8000-000000000001"/);assert.match(m.host.html,/불러오는 중/);
  for(let i=0;i<20&&/불러오는 중/.test(m.host.html);i++)await new Promise(r=>setImmediate(r));
  assert.doesNotMatch(m.host.html,/불러오는 중/,'한 장을 다 받으면 다시 그린다');
  sets=m.host.sets;m.tab.render();
  assert.equal(m.host.sets,sets,'한 장도 같은 내용이면 그대로');
  m.click({'data-pp-back':''});
  assert.equal(m.host.html,list,'목록으로');
});

test('다른 칸이 #grid 를 덮었으면 글이 같아도 다시 넣는다 · 칸을 떠나면 잊는다',async()=>{
  const m=mount([row(1)]);
  m.tab.render();await settle(m.tab);
  const list=m.host.html;
  m.host.innerHTML='<div class="files">다른 칸</div>';   /* 다른 칸이 같은 #grid 에 그렸다 */
  let sets=m.host.sets;
  m.tab.render();
  assert.equal(m.host.sets,sets+1);assert.equal(m.host.html,list,'목록이 돌아왔다');
  /* 떠났다 돌아오면 — 뿌리가 그대로여도 — 새로 그린다 */
  sets=m.host.sets;m.tab.leave();m.tab.render();
  assert.equal(m.host.sets,sets+1);assert.equal(m.host.html,list);
  /* 요소가 더 붙어 있어도(뿌리 하나가 아니면) 새로 그린다 */
  sets=m.host.sets;m.host.lastChild={};m.tab.render();
  assert.equal(m.host.sets,sets+1);
});

test('편집 칸은 그대로 — 다시 그리기 · 다시 열기 모두 틀(iframe)을 갈지 않는다',async()=>{
  const m=mount([]);
  m.tab.render();await settle(m.tab);
  m.tab.open('edit');
  assert.match(m.host.html,/<iframe title="프로필 만들기" src="profile.html">/);assert.equal(m.tab.state().mode,'edit');
  const sets=m.host.sets,frame=m.host.firstChild;
  m.tab.render();m.tab.render();m.tab.open('edit');
  assert.equal(m.host.sets,sets);assert.equal(m.host.firstChild,frame);assert.equal(m.tab.state().mode,'edit');
});

test('서버 표가 없을 때의 안내도 한 번만 넣는다',async()=>{
  const m=mount([]);let st=404;
  const tab=P.create({doc:{defaultView:{location:{search:''},scrollTo(){},storage:{get:async()=>null}},head:{appendChild(){}},createElement(){return {};},body:{classList:{add(){},remove(){}}},
    getElementById:id=>id==='grid'?m.host:null},active:()=>true,query:()=>'',fetch:async()=>({status:st,ok:false,json:async()=>({})}),deps:{sess:()=>null,toast(){},base:()=>'',hd:()=>({})}});
  tab.render();await settle(tab);
  assert.equal(tab.state().missing,true);assert.match(m.host.html,/준비하고 있습니다/);
  const sets=m.host.sets;tab.render();tab.render();
  assert.equal(m.host.sets,sets);
});
