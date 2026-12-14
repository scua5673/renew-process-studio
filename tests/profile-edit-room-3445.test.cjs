/* 3.445 — 커뮤니티 «프로필» 칸: 폰에서 «만드는 칸»이 화면을 쓴다(목업 A «머리 접기»).
   편집 중일 때만 body 에 pr-edit 를 달고, CSS 는 폭 767px 아래에서만 커뮤니티 머리를 접는다(브라우저 시험 profile-edit-room-3445 가 화면을 본다).
   여기서는 모듈을 가짜 문서에 올려 «언제 달고 언제 떼나»와 CSS 의 약속을 본다. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../studio/community-profiles.js');

function mount(){
  const handlers={},styles=[],classes=new Set();
  const host={html:'',firstChild:null,lastChild:null,
    get innerHTML(){return this.html;},
    set innerHTML(v){this.html=String(v);this.firstChild=this.lastChild=this.html?{}:null;},
    addEventListener(type,fn){handlers[type]=fn;},
    querySelector(sel){return /pp-edit iframe/.test(sel)&&/class="pp pp-edit"/.test(this.html)?{contentWindow:null}:null;},
    querySelectorAll(){return [];},contains(){return true;}};
  const win={location:{search:''},scrollTo(){},confirm(){return true;},storage:{get:async()=>null}};
  const doc={defaultView:win,head:{appendChild(el){styles.push(el);}},createElement(){return {};},
    body:{classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)}},
    getElementById(id){return id==='grid'?host:id==='commCount'?{textContent:''}:null;}};
  const tab=P.create({doc,active:()=>true,query:()=>'',now:()=>Date.parse('2026-12-14T00:00:00Z'),
    fetch:async()=>({status:200,ok:true,json:async()=>[]}),
    deps:{sess:()=>({uid:'11111111-1111-4111-8111-111111111111',at:'t'}),toast(){},base:()=>'',hd:()=>({})}});
  const click=attrs=>handlers.click({target:{closest(){return {hasAttribute:n=>n in attrs,getAttribute:n=>attrs[n]};}}});
  return {tab,host,classes,click,css:()=>styles.map(s=>s.textContent||'').join('')};
}
const settle=async tab=>{for(let i=0;i<50&&tab.state().rows===null;i++)await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));};
const until=async ok=>{for(let i=0;i<50&&!ok();i++)await new Promise(r=>setImmediate(r));};

test('pr-edit 는 편집 중일 때만 — 열면 달고, 목록으로 나오면 뗀다',async()=>{
  const m=mount();
  m.tab.render();await settle(m.tab);
  assert.equal(m.classes.has('pr-profiles'),true);assert.equal(m.classes.has('pr-edit'),false,'목록에서는 달지 않는다');
  m.tab.open('edit');
  assert.equal(m.tab.state().mode,'edit');assert.equal(m.classes.has('pr-edit'),true,'편집 칸을 열면 단다');
  m.tab.render();m.tab.render();
  assert.equal(m.classes.has('pr-edit'),true,'다시 그려도(다른 앱에 다녀와도) 그대로');
  m.click({'data-pp-back':''});
  await until(()=>m.tab.state().mode==='');
  assert.equal(m.tab.state().mode,'');assert.equal(m.classes.has('pr-edit'),false,'«← 프로필 목록»으로 나오면 뗀다');
  assert.match(m.host.html,/class="pp-strip"/);
});

test('편집 중에 칸을 떠나면(다른 칸 · 다른 길) 바로 뗀다 — 접힌 머리가 남지 않는다',async()=>{
  const m=mount();
  m.tab.render();await settle(m.tab);
  m.tab.open('edit');
  assert.equal(m.classes.has('pr-edit'),true);
  m.tab.leave();
  assert.equal(m.classes.has('pr-edit'),false);assert.equal(m.classes.has('pr-profiles'),false);assert.equal(m.tab.state().mode,'');
  /* 돌아오면 목록 — 편집 칸이 아니므로 달지 않는다 */
  m.tab.render();
  assert.equal(m.classes.has('pr-edit'),false);assert.equal(m.classes.has('pr-profiles'),true);
});

test('편집 칸이 사라졌는데 편집 중으로 남았으면(다른 칸이 #grid 를 덮음) 목록으로 돌아가며 뗀다',async()=>{
  const m=mount();
  m.tab.render();await settle(m.tab);
  m.tab.open('edit');
  m.host.innerHTML='<div class="files">다른 칸</div>';
  m.tab.render();
  assert.equal(m.tab.state().mode,'');assert.equal(m.classes.has('pr-edit'),false);
});

test('올리기 창 · 한 장 보기에는 달지 않는다',async()=>{
  const m=mount();
  m.tab.render();await settle(m.tab);
  m.tab.open('up');
  await until(()=>m.tab.state().mode==='up');
  assert.equal(m.tab.state().mode,'up');assert.equal(m.classes.has('pr-edit'),false);
});

test('CSS 의 약속 — 폭 767px 아래에서만 머리를 접고, 넓은 화면의 편집 칸 높이는 그대로',()=>{
  const css=mount().css();
  assert.match(css,/\.pp-edit iframe\{width:100%;height:calc\(100vh - 170px\);height:calc\(100dvh - 170px\);min-height:520px;/,'넓은 화면의 높이 규칙은 그대로');
  const at=css.indexOf('@media (max-width:767px){');
  assert.ok(at>0,'폰 블록이 있다');
  /* 폰 블록 = 그 @media 부터 짝이 맞는 닫는 중괄호까지 */
  let depth=0,end=-1;
  for(let i=css.indexOf('{',at);i<css.length;i++){if(css[i]==='{')depth++;else if(css[i]==='}'&&--depth===0){end=i;break;}}
  const phone=css.slice(at,end+1),rest=css.slice(0,at)+css.slice(end+1);
  for(const sel of ['.cl-heading','.top','.pr-src','.comm-list .bar','.cl-topics','#commCount'])
    assert.ok(phone.includes('html body.pr-edit #wrap#wrap#wrap '+sel),'접는 것: '+sel);
  assert.match(phone,/\{display:none!important\}/);
  assert.match(phone,/body\.pr-edit \.pp-edit\{gap:8px;height:calc\(100vh - 20px\);height:calc\(100dvh - 20px\)\}/,'편집 칸 틀이 프레임 높이를 쓴다(dvh 를 모르는 브라우저는 vh)');
  assert.match(phone,/body\.pr-edit \.pp-edit iframe\{flex:1 1 0;height:auto;min-height:0\}/,'편집 칸은 남는 높이 전부(아래 한도 520px 는 폰에서 걷는다)');
  assert.match(phone,/body\.pr-edit \.pp-edit-bar\{flex-wrap:nowrap\}/,'«← 프로필 목록»과 안내는 한 줄');
  assert.doesNotMatch(rest,/pr-edit/,'pr-edit 규칙은 폰 블록 안에만 있다 — 아이패드 · 데스크톱은 그대로');
});
