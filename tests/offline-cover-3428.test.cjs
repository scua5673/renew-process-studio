'use strict';
/* 3.428 — 인터넷 없이 다시 연 앱: «오프라인이에요» 덮개는 팀 화면만 가린다(studio/offline-cover.js).
   실제 덮개 · 서비스 워커 · 닫을 때 지우기와 함께 도는 시험은 tests/browser/offline-board-3428.mjs */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../studio/offline-cover.js');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');

/* 덮개 모양은 sync.js renderCacheWait 그대로: 오프라인 판은 [data-ps-cw-retry] 단추가 있고, «받는 중» 판은 없다 */
function el(tag,attrs){
  const e={tagName:tag,attrs:attrs||{},children:[],parentNode:null,textContent:'',className:'',
    classList:{set:new Set(),contains(c){return this.set.has(c);},toggle(c,on){on?this.set.add(c):this.set.delete(c);}},
    appendChild(c){c.parentNode=e;e.children.push(c);return c;},
    insertBefore(c,ref){c.parentNode=e;const i=e.children.indexOf(ref);e.children.splice(i<0?e.children.length:i,0,c);return c;},
    querySelector(sel){for(const c of e.children){if(match(c,sel))return c;const d=c.querySelector(sel);if(d)return d;}return null;}};
  return e;
}
function match(e,sel){
  if(sel==='[data-ps-cw-retry]')return 'data-ps-cw-retry' in e.attrs;
  if(sel==='.ps-cw-keep')return e.className==='ps-cw-keep';
  return false;
}
function cover(offline){
  const ov=el('div'),box=ov.appendChild(el('div'));
  box.appendChild(el('b'));box.appendChild(el('span'));
  if(offline)box.appendChild(el('button',{'data-ps-cw-retry':''}));
  return ov;
}
const docWith=ov=>({getElementById:id=>id==='psCacheWait'?ov:null,createElement:t=>el(t)});

test('KEEP: 닫을 때 지우지 않는 자료로 도는 화면만 — 팀 화면은 덮개 그대로',()=>{
  for(const a of ['board','design','note','memo','profile','print','analysis'])assert.equal(C.keep(a),true,a);
  for(const a of ['scout','process','idp','gamemodel','playbook','terms','learning','community','',undefined])assert.equal(C.keep(a),false,String(a));
});

test('css: KEEP 화면의 오프라인 판 덮개만 숨긴다(«받는 중» 판 · 다른 화면은 그대로)',()=>{
  const css=C.css();
  for(const a of C.KEEP)assert.ok(css.includes('body[data-ps-app="'+a+'"] #psCacheWait.ps-cw-offline'),a);
  assert.doesNotMatch(css,/data-ps-app="(scout|process|idp|gamemodel|playbook|community)"/);
  assert.match(css,/\{display:none!important\}/,'덮개의 인라인 display:flex 를 이긴다');
  assert.doesNotMatch(css,/#psCacheWait\{/,'덮개 전체를 숨기는 규칙은 없다');
});

test('paint: 오프라인 판에만 표시 · 안내 한 줄은 한 번 · 단추 앞에',()=>{
  const ov=cover(true),doc=docWith(ov);
  assert.equal(C.paint(doc),true);
  assert.equal(ov.classList.contains('ps-cw-offline'),true);
  C.paint(doc);C.paint(doc);
  const box=ov.children[0],notes=box.children.filter(c=>c.className==='ps-cw-keep');
  assert.equal(notes.length,1,'몇 번 그려도 한 줄');
  assert.equal(notes[0].textContent,C.NOTE);
  assert.equal(box.children.indexOf(notes[0]),box.children.length-2,'«다시 시도» 바로 앞');
});

test('paint: «팀에서 받는 중…»(온라인) 판은 손대지 않는다 · 판이 바뀌면 표시를 뗀다 · 덮개가 없으면 아무것도 안 한다',()=>{
  const wait=cover(false);
  assert.equal(C.paint(docWith(wait)),false);
  assert.equal(wait.classList.contains('ps-cw-offline'),false);
  assert.equal(wait.children[0].children.some(c=>c.className==='ps-cw-keep'),false);
  const ov=cover(true),doc=docWith(ov);C.paint(doc);
  ov.children=[];ov.appendChild(el('div'));   /* sync.js 가 innerHTML 을 «받는 중»으로 바꿈 */
  assert.equal(C.paint(doc),false);
  assert.equal(ov.classList.contains('ps-cw-offline'),false);
  assert.equal(C.paint(docWith(null)),false);
});

test('배선: 셸이 sync.js 뒤에 싣고 · 서비스 워커가 미리 받는다(인터넷 없이 열 때 있어야 한다)',()=>{
  const app=read('studio/app.html'),sw=read('sw.js');
  const s=app.indexOf('<script src="sync.js'),o=app.indexOf('<script src="offline-cover.js"></script>');
  assert.ok(s>0&&o>s,'sync.js 뒤');
  const core=sw.slice(sw.indexOf('const CORE = ['),sw.indexOf('];',sw.indexOf('const CORE = [')));
  assert.ok(core.includes("'/studio/offline-cover.js'"),'sw.js CORE');
  const src=read('studio/offline-cover.js');
  assert.doesNotMatch(src,/localStorage|storage\.set|syncNow|removeItem/,'저장 · 동기화에 손대지 않는다 — 덮개의 보임만');
  assert.match(src,/observe\(host,\{childList:true,subtree:true\}\)/,'속성은 보지 않는다(class 를 바꿔도 다시 돌지 않게)');
});

test('KEEP 의 이름은 셸 화면 이름이다(작전판 틀 · 그 밖의 틀 표)',()=>{
  const app=read('studio/app.html');
  for(const a of ['board','design'])assert.ok(app.includes('data-app="'+a+'"'),'메뉴 단추 '+a);
  assert.ok(app.includes("app==='print'"),'print');
  for(const a of ['note','memo','profile','analysis'])assert.ok(new RegExp('\\b'+a+':\\[').test(app),'ensureAppFrame 표에 '+a);
});
