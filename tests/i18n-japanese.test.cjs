// 일본어 번역(사용자 12/2 «앱 일본어로 할 수 있게 완성도 있게»). 사전은 studio/i18n/ja-<영역>.js(용어집 GLOSSARY-ja.md), 걷기는 studio/i18n.js.
// ① 사전 파일의 모양(영역마다 하나 · 빈 값 없음 · 일본어에 한글이 섞이지 않음 · 틀의 구멍 수 = 규칙의 $n)
// ② 래칫: 영역마다 일본어가 없는 한국어 글이 기준(tests/i18n-baseline-ja.json)보다 늘지 않고, 앱 전체 비율이 내려가지 않는다
//    — 새 한국어 글은 영어와 함께 일본어도 넣는다. 기준 다시 적기: node scripts/i18n-coverage.mjs --lang ja --write-baseline
// ③ 배선: 일본어 사전도 일본어 사용자만 받는다 · 일본어 브라우저의 처음 기기는 일본어로 · 일본어 글꼴 · 줄바꿈 CSS
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const lib=()=>import('../scripts/i18n-lib.mjs');
const HANGUL=/[ㄱ-ㆎ가-힣]/;
let once=null;
const measured=()=>once||(once=lib().then(m=>{const files=m.extractAll(),dict=m.loadDictionaries({lang:'ja'});return {m,dict,cov:m.coverage(files,dict)};}));

test('사전 파일 — 영역마다 ja-<영역>.js · 빈 값 없음 · 일본어에 한글 없음 · 구멍 수',async()=>{
  const {m,dict:d}=await measured();
  assert.deepEqual(Object.keys(d.packs).sort(),[...m.AREAS].sort(),'영역마다 ja-<영역>.js 하나');
  let keys=0;
  for(const [k,v] of Object.entries(d.extra)){
    if(!v||!('ja' in v))continue;
    keys++;
    assert.ok(k===m.norm(k),'원문은 공백을 한 칸으로: '+JSON.stringify(k));
    assert.ok(HANGUL.test(k),'원문은 한국어: '+k);
    assert.ok(typeof v.ja==='string'&&v.ja.trim(),'일본어가 비었다: '+k);
    /* 한글이 남아도 되는 것: 원문의 낱말을 그대로 보이는 곳(입력해야 하는 확인 낱말 등) */
    for(const run of v.ja.match(/[ㄱ-ㆎ가-힣]+/g)||[])assert.ok(k.includes(run),'일본어에 한글: '+k+' → '+v.ja);
  }
  assert.ok(keys>10000,'일본어 열쇠 '+keys);
  for(const [re,to] of d.rules){
    if(!('ja' in to))continue;
    assert.ok(re.source.startsWith('^')&&re.source.endsWith('$'),'규칙은 글 전체에 맞춘다: '+re.source);
    assert.ok(typeof to.ja==='string'&&to.ja.trim(),'규칙의 일본어가 비었다: '+re.source);
    const groups=new RegExp(re.source+'|').exec('').length-1;
    const used=[...to.ja.matchAll(/\$(\d)/g)].map(x=>+x[1]);
    assert.deepEqual([...new Set(used)].sort((a,b)=>a-b),Array.from({length:groups},(_,i)=>i+1),'구멍 '+groups+'개와 $n 이 다르다: '+re.source+' → '+to.ja);
  }
});

test('찾기 — 용어집의 말 · 틀 · « · » 토막 · 기본 사전 고침이 이긴다',async()=>{
  const {dict:d}=await measured();
  for(const s of ['보관함','선수단','오류 제보','3분 전','앱 설정'])assert.equal(d.has(s),true,s);
  /* 기본 사전(app.html)의 옛 일본어(保管庫 · スカッド)를 용어집 말로 덮는다 */
  const tr=s=>{const w=d.extra[s];return w&&w.ja;};
  assert.equal(tr('보관함'),'ライブラリ');
  assert.equal(tr('선수단'),'選手名簿');
  assert.equal(d.has('세상에 없는 글'),false);
});

test('래칫 — 영역마다 일본어 없는 글이 늘지 않고 앱 전체 비율이 내려가지 않는다',async()=>{
  const {m,cov}=await measured();
  const baseline=JSON.parse(fs.readFileSync(path.join(__dirname,'i18n-baseline-ja.json'),'utf8'));
  const over=[];
  for(const a of m.AREAS){
    const now=cov.areas[a].untranslated,max=baseline.areas[a].untranslated;
    if(now>max)over.push(a+' '+now+' > '+max);
  }
  assert.deepEqual(over,[],'새 한국어 글에는 일본어도 함께(studio/i18n/ja-<영역>.js). 보기: node scripts/i18n-coverage.mjs --lang ja --missing <영역>');
  assert.ok(cov.app.pct>=baseline.app.pct,`앱 전체 일본어 ${cov.app.pct}% < 기준 ${baseline.app.pct}%`);
  assert.ok(baseline.app.pct>=90,'일본어는 앱 화면 글의 90% 이상');
});

test('배선 — 일본어 사전은 일본어 사용자만 받는다 · CORE 에 없다 · 자식 화면은 그대로',()=>{
  const i18n=fs.readFileSync(path.join(root,'studio/i18n.js'),'utf8');
  assert.match(i18n,/PACK_LANGS=\{en:1,ja:1\}/);
  const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
  assert.ok(!/i18n\/ja-/.test(sw),'일본어 사전은 CORE 에 없다 — 받은 뒤 캐시에 남는다');
  for(const f of ['board','process','scout','idp','gamemodel','community','note'])
    assert.ok(!/i18n\/ja-/.test(fs.readFileSync(path.join(root,'studio/'+f+'.html'),'utf8')),f+'.html 은 그대로');
  const el=fs.readFileSync(path.join(root,'studio/elsewhere.html'),'utf8');
  assert.match(el,/ja:\['別のウィンドウで続けています'/,'다른 창 안내도 일본어');
});

/* 가짜 창에서 i18n.js 를 돌려 첫 언어 · CSS 를 본다 */
function boot({nav,stored,keys=[]}){
  const store=Object.assign({},stored?{cs_lang:stored}:{});
  for(const k of keys)store[k]='1';
  const styles=[];
  const el=()=>({setAttribute(){},getAttribute(){return null;}});
  const doc={readyState:'loading',currentScript:{src:''},addEventListener(){},
    documentElement:{attrs:{},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k]??null;}},
    getElementById(id){return styles.find(s=>s.id===id)||null;},
    createElement(){const s=el();s.parentNode={removeChild(x){styles.splice(styles.indexOf(x),1);}};return s;},
    head:{appendChild(s){styles.push(s);},querySelector(){return null;}}};
  const win={document:doc,navigator:{language:nav},setTimeout(){return 0;},clearTimeout(){},addEventListener(){},
    localStorage:{getItem:k=>store[k]??null,setItem(k,v){store[k]=String(v);},key:i=>Object.keys(store)[i]??null,get length(){return Object.keys(store).length;}}};
  win.window=win;
  const ctx={window:win,Promise,Map,WeakMap,Object,String,RegExp};vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root,'studio/i18n.js'),'utf8'),ctx);
  return {lang:win.PSI18n.lang(),auto:win.PSI18n.auto(),store,styles,html:doc.documentElement.attrs};
}

test('첫 언어 — 일본어 브라우저의 처음 기기는 일본어 · 저장된 선택 · 쓰던 기기는 그대로',()=>{
  let r=boot({nav:'ja-JP'});
  assert.equal(r.lang,'ja');assert.equal(r.auto,true);assert.equal(r.store.cs_lang,'ja');assert.equal(r.html.lang,'ja');
  assert.equal(boot({nav:'en-US'}).lang,'en');
  assert.equal(boot({nav:'ko-KR'}).lang,'ko');
  assert.equal(boot({nav:'ja-JP',stored:'ko'}).lang,'ko','저장된 선택이 이긴다');
  assert.equal(boot({nav:'ja-JP',keys:['cs_team_attrs_v1']}).lang,'ko','이미 쓰던 기기는 한국어 그대로');
});

test('일본어 글꼴 · 줄바꿈 — 일본어일 때만 · 가나 · 한자 범위만 일본어 글꼴로',()=>{
  const r=boot({nav:'ja-JP'});
  const css=r.styles.find(s=>s.id==='psJaCss');
  assert.ok(css,'일본어 CSS');
  const t=css.textContent;
  assert.match(t,/@font-face\{font-family:'Pretendard Variable';src:local\("Hiragino Sans W3"\)/);
  assert.match(t,/unicode-range:U\+3000-30FF,U\+31F0-31FF,U\+3400-4DBF,U\+4E00-9FFF,U\+F900-FAFF,U\+FF00-FFEF\}/,'한글(AC00-D7A3)은 Pretendard 그대로');
  assert.ok(!/AC00/.test(t));
  assert.match(t,/html\[data-ps-lang=ja\] body \*:not\(\[style\*="break-all"\]\)\{word-break:normal!important;line-break:strict\}/,'keep-all 을 풀어 일본어가 줄을 바꾼다');
  const jaCss=r=>r.styles.filter(s=>s.id==='psJaCss').length;
  assert.equal(jaCss(boot({nav:'en-US'})),0,'영어 · 한국어는 넣지 않는다');
  assert.equal(jaCss(boot({nav:'ko-KR'})),0);
});
