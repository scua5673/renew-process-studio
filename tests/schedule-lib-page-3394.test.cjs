// 3.394 — 세션 채우기 «＋ 블록»의 «보관함» 묶음: 보관함 훈련에서 한 장만 쌓기(studio/schedule-lib-page.js).
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const SRC=fs.readFileSync(path.join(root,'studio/schedule-lib-page.js'),'utf8');
const M=require('../studio/schedule-lib-page.js');

const card=(o)=>Object.assign({libId:'c1',type:'train',name:'MD-4 전환',folder:'MD',thumb:'<svg/>',focus:'tr_att',gmPhases:['p9'],gmPhaseNames:['카드'],trainings:[
  {name:'워밍업 론도 4v1',minutes:10,thumb:'<svg id="a"/>',snap:{players:[]},focus:'warm',gmPhases:['p1'],gmPhaseNames:['국면1']},
  {name:'',minutes:5},
  {name:'론도 5v5+5',minutes:3,sets:6,thumb:'<svg id="b"/>',snap:{players:[1]}},
  {name:'7v7+1 3GOAL',minutes:7,sets:3}]},o||{});

test('페이지 목록 — 카드를 통째로 가져올 때와 같은 차례 · 번호는 카드 안 번호',()=>{
  const p=M.pagesOf(card());
  assert.deepEqual(p.map(x=>[x.name,x.idx]),[['워밍업 론도 4v1',0],['론도 5v5+5',2],['7v7+1 3GOAL',3]],'이름 없는 훈련은 빼고 번호는 그대로');
  const d=M.pagesOf({name:'옛 카드',drills:[{name:'패스'},{name:'슈팅'}]});
  assert.deepEqual(d.map(x=>[x.name,x.idx]),[['패스',null],['슈팅',null]],'drills 는 번호 없음(예전과 같다)');
  const b=M.pagesOf({type:'board',name:'세트피스',pages:[{name:'코너',thumb:'t1',snap:{a:1}},{name:''},{name:'프리킥'}]});
  assert.deepEqual(b.map(x=>[x.name,x.idx,x.card]),[['코너',0,1],['페이지 2',1,1],['프리킥',2,1]]);
  const one=M.pagesOf({type:'board',name:'한 장',pages:[{name:'x'}],minutes:12});
  assert.deepEqual(one.map(x=>[x.name,x.idx,x.minutes]),[['한 장',0,12]],'페이지 하나 = 카드 하나');
  assert.deepEqual(M.pagesOf(null),[]);
  assert.deepEqual(M.pagesOf({trainings:[{name:''}]}),[],'이름 없는 카드는 쌓을 것이 없다');
});

test('한 장 → 일정 줄: 분 × 세트 · 국면 · 그림 · 보관함 번호(▶ 가 그 페이지로)',()=>{
  const c=card(),p=M.pagesOf(c),F={warm:'피지컬',tr_att:'전환'};
  const a=M.rowFor(c,p[0],F);
  assert.equal(a.name,'워밍업 론도 4v1');assert.equal(a.theme,'피지컬');
  assert.deepEqual(a.data,{minutes:10,thumb:'<svg id="a"/>',snap:{players:[]},focus:'warm',gmPhases:['p1'],gmPhaseNames:['국면1'],fromLib:'c1',libIdx:0});
  const b=M.rowFor(c,p[1],F);
  assert.equal(b.data.sets,6);assert.equal(b.data.libIdx,2);assert.equal(b.theme,'전환','훈련에 focus 가 없으면 카드 것');
  assert.deepEqual(b.data.gmPhases,[],'여러 훈련 카드의 합집합은 얹지 않는다');
  const solo=M.rowFor({id:'k',name:'한 장',gmPhases:['x'],gmPhaseNames:['X'],minutes:900},M.pagesOf({id:'k',name:'한 장',minutes:900})[0],null);
  assert.equal(solo.data.fromLib,'k');assert.equal(solo.data.minutes,600,'600분에서 자른다');
  assert.deepEqual(solo.data.gmPhases,['x'],'카드가 곧 한 장이면 카드 국면');
  const noMin=M.rowFor(c,{name:'x',sets:4,idx:1},F);
  assert.equal(noMin.data.sets,undefined,'시간이 없으면 세트도 적지 않는다');
  assert.equal(M.timeLab({minutes:3,sets:6}),'3분 × 6');assert.equal(M.timeLab({minutes:0}),'');
});

test('보일 카드 — 보고 있는 주에 가까운 일정의 카드 먼저 · 나머지는 보관함 최근 순 · 찾기 · 펼친 카드',()=>{
  const day=(f,l)=>({board:{trainData:f.map(x=>({fromLib:x})),libData:(l||[]).map(x=>({libId:x}))}});
  const weeks={'-3':[day(['old','old','old'])],'0':[day(['a']),day([],['b'])],'1':[day(['b'])],'5':[null,{}]};
  assert.deepEqual(M.usedIds(weeks,0),['b','a','old'],'거리 0 인 a · b 중 두 번 쓴 b 먼저 · 세 주 전 old 는 뒤(일정 줄 · 보관함 칩 둘 다 센다)');
});

test('보일 카드 차례',()=>{
  const day=(f)=>({board:{trainData:f.map(x=>({fromLib:x}))}});
  assert.deepEqual(M.usedIds({'0':[day(['a']),day(['b','b'])]},0),['b','a'],'같은 거리면 많이 쓴 것');
  assert.deepEqual(M.usedIds({'-2':[day(['a'])],'1':[day(['b'])]},0),['b','a'],'가까운 주');
  const cards=[1,2,3,4,5,6,7,8].map(i=>({libId:'k'+i,name:'카드 '+i,folder:i%2?'MD':'론도',tags:i===8?['압박']:[],editedAt:i}));
  const ids=l=>l.map(c=>c.libId);
  assert.deepEqual(ids(M.pick(cards,['k2','zz'],'','')),['k2','k8','k7','k6','k5','k4'],'일정 카드 → 최근 순 · 여섯');
  assert.deepEqual(ids(M.pick(cards,[],'론도','')),['k2','k4','k6','k8'],'폴더로 찾기');
  assert.deepEqual(ids(M.pick(cards,[],'압박','')),['k8'],'태그로 찾기');
  assert.deepEqual(ids(M.pick(cards,[],'','k1')).slice(0,1),['k1'],'펼친 카드는 목록 밖이어도 맨 앞');
  assert.equal(M.cardsOf([{libId:'m',type:'meeting',name:'미팅'},{libId:'t',name:'훈련'},{name:'id 없음'},{libId:'b',type:'board',name:'판'}]).map(c=>c.libId).join(),'t,b','훈련 · 세트피스 · 작전판만');
});

test('그리기 — 칩 · 펼친 카드의 타일 · 글자 이스케이프',()=>{
  const c=card({name:'<b>MD</b>'}),solo={libId:'s',name:'한 장',thumb:''};
  const o={cards:[c,solo],used:[],q:'',open:'',safe:s=>'[svg]'};
  const g=M.groupHTML(o);
  assert.match(g,/id="wfLibPg"/);assert.match(g,/id="wfLibPgQ"/);
  assert.match(g,/data-wlp-card="c1" aria-expanded="false"/);
  assert.match(g,/&lt;b&gt;MD&lt;\/b&gt;<\/span><em>3장<\/em>/,'이름은 글자로 · 장 수');
  assert.doesNotMatch(g,/data-wlp-pg=/,'펼치기 전엔 타일 없음');
  assert.doesNotMatch(g,/data-wlp-card="s"[^>]*aria-expanded/,'한 장짜리 카드는 펼치지 않는다');
  const open=M.listHTML(Object.assign({},o,{open:'c1'}));
  assert.equal((open.match(/data-wlp-pg="/g)||[]).length,3);
  assert.match(open,/data-wlp-pg="1" aria-label="론도 5v5\+5 · 3분 × 6 쌓기"/,'타일 번호는 목록 차례(pagesOf 차례)');
  assert.match(open,/aria-expanded="true"/);
  assert.equal(M.groupHTML({cards:[],used:[],q:'',open:''}),'','보관함에 훈련이 없으면 묶음도 없다');
  assert.match(M.listHTML({cards:[c],used:[],q:'없는말',open:''}),/찾는 훈련이 없습니다/);
});

/* process.html 의 전역 이름을 흉내 낸 창에서 — 픽커에 붙고 · 칩 → 펼침 → 한 장 → 그 한 줄만 */
function fakeWindow(lib){
  const listeners={},els={};
  const host={children:[],querySelector:(s)=>s==='#wfLibPg'?host.group:null,insertAdjacentHTML(_,h){host.group={html:h,parentNode:{removeChild(){host.group=null;}}};}};
  const doc={
    head:{appendChild(n){els[n.id]=n;}},documentElement:{},
    getElementById:(id)=>els[id]||(id==='wfLibPgList'&&host.group?(host.list||(host.list={innerHTML:''})):null),
    querySelector:(s)=>s==='#sheet .wft-pick'&&W.__pickOpenDom?host:null,
    createElement:()=>({}),
    addEventListener:(t,f)=>{listeners[t]=f;}
  };
  const b={trains:['워밍업'],trainSlot:['오후'],trainThemes:[''],trainData:[null],libs:[]};
  const W={document:doc,__pickOpenDom:true,listeners,host,els,board:b,toasts:[],saves:0,acts:[],renders:0,
    week:[{},{board:b}],weeksMap:{0:[{},{board:b}]},wk:0,__fillDi:1,__fillSlot:'오후',__fillNoSes:false,__fillPickOpen:true,
    FOCUS2THEME:{tr_att:'전환',warm:'피지컬'},
    libDrills:()=>lib,psLibraryDataUnlocked:()=>true,psLibraryRequireUnlocked:()=>true,
    schedEditBlocked:()=>false,schedBlockNotice:()=>{},dayBoard:(d)=>d.board,wkbdAutoTheme:()=>false,
    psAct:(n)=>W.acts.push(n),toast:(m)=>W.toasts.push(m),PSSafe:{svg:()=>'[svg]'},
    _fillSave:()=>{W.saves++;W.wksFillRender(true);},
    wksFillRender:function(){W.renders++;host.group=null;host.list=null;W.__pickOpenDom=!!W.__fillPickOpen;}
  };
  W.window=W;
  return W;
}
function load(W){
  const ctx=vm.createContext(W);
  vm.runInContext(SRC,ctx,{filename:'schedule-lib-page.js'});
  return ctx;
}
function click(W,attrs){
  const t={hasAttribute:k=>k in attrs,getAttribute:k=>attrs[k],closest:s=>s==='#wfLibPg'?{}:t};
  let prevented=false;
  W.listeners.click({target:t,preventDefault(){prevented=true;}});
  return prevented;
}

test('창에서 — 픽커에 붙고, 칩 → 펼침 → 한 장 → 그 한 줄만 · 보관함 칩 없음 · 픽커 닫힘',()=>{
  const W=load(fakeWindow([card()]));
  assert.equal(W.wksFillRender.__psLibPage,true,'wksFillRender 를 감쌌다');
  assert.equal(W.PSLibPage.mount(W),false,'두 번 감싸지 않는다');
  W.wksFillRender(true);
  assert.ok(W.host.group&&/data-wlp-card="c1"/.test(W.host.group.html),'픽커 끝에 묶음');
  assert.ok(W.els['ps-libpg-css']&&!/!important/.test(W.els['ps-libpg-css'].textContent),'CSS 는 한 번 · !important 없음');
  assert.ok(click(W,{'data-wlp-card':'c1'}));
  assert.equal(W.PSLibPage.state.open,'c1');
  assert.match(W.host.list.innerHTML,/data-wlp-pg="2"/,'펼친 카드의 타일');
  assert.ok(click(W,{'data-wlp-pg':'1'}));
  const b=W.board;
  assert.deepEqual(b.trains,['워밍업','론도 5v5+5']);
  assert.deepEqual(b.trainSlot,['오후','오후'],'그 세션에');
  assert.deepEqual(b.trainThemes,['','전환']);
  assert.deepEqual(JSON.parse(JSON.stringify(b.trainData[1])),{minutes:3,thumb:'<svg id="b"/>',snap:{players:[1]},focus:'tr_att',gmPhases:[],gmPhaseNames:[],fromLib:'c1',libIdx:2,sets:6});
  assert.deepEqual(b.libs,[],'보관함 칩은 달지 않는다');
  assert.equal(W.__fillPickOpen,false,'픽커가 닫힌다');
  assert.equal(W.saves,1);assert.deepEqual(W.acts,['a_train']);
  assert.deepEqual(W.toasts,['«론도 5v5+5» 쌓았습니다 · 3분 × 6']);
  assert.equal(W.host.group,null,'닫힌 픽커엔 다시 붙이지 않는다(옛 묶음은 걷힘)');
  // 같은 이름도 다시 쌓는다(직접 고른 한 장)
  W.__fillPickOpen=true;W.__pickOpenDom=true;
  assert.equal(W.PSLibPage.add('c1',1),true);
  assert.equal(b.trains.filter(x=>x==='론도 5v5+5').length,2);
  assert.equal(W.PSLibPage.diag.fail,0,JSON.stringify(W.PSLibPage.diag));
});

test('창에서 — 한 장짜리 카드는 칩을 누르면 바로 · 막힌 일정 · 잠긴 보관함 · 세션 없는 창은 쌓지 않는다',()=>{
  const W=load(fakeWindow([{libId:'s',type:'board',name:'코너킥',pages:[{name:'코너',thumb:'t',snap:{a:1}}]}]));
  W.wksFillRender(true);
  click(W,{'data-wlp-card':'s'});
  assert.deepEqual(W.board.trains,['워밍업','코너킥']);
  assert.equal(W.board.trainData[1].libIdx,0);
  assert.deepEqual(W.toasts,['«코너킥» 쌓았습니다 · 시간을 정해 주세요']);
  const n=W.board.trains.length;
  W.schedEditBlocked=()=>true;assert.equal(W.PSLibPage.add('s',0),false);
  W.schedEditBlocked=()=>false;W.psLibraryRequireUnlocked=()=>false;assert.equal(W.PSLibPage.add('s',0),false);
  W.psLibraryRequireUnlocked=()=>true;W.__fillNoSes=true;assert.equal(W.PSLibPage.add('s',0),false);
  W.__fillNoSes=false;assert.equal(W.PSLibPage.add('없는카드',0),false);
  assert.equal(W.board.trains.length,n,'하나도 쌓이지 않았다');
  W.psLibraryDataUnlocked=()=>false;W.__fillPickOpen=true;W.wksFillRender(true);
  assert.equal(W.host.group,null,'잠긴 보관함이면 묶음이 없다');
});

test('배선 — process.html 끝 한 줄 · 서비스워커 · 빈 catch 없음',()=>{
  const html=fs.readFileSync(path.join(root,'studio/process.html'),'utf8');
  assert.equal((html.match(/<script src="schedule-lib-page\.js"><\/script>/g)||[]).length,1);
  assert.ok(html.indexOf('schedule-lib-page.js')>html.indexOf('function wksFillRender('),'본문 뒤에 읽힌다');
  assert.match(fs.readFileSync(path.join(root,'sw.js'),'utf8'),/'\/studio\/schedule-lib-page\.js'/);
  assert.doesNotMatch(SRC,/catch\s*\(\s*\w*\s*\)\s*\{\s*\}/,'실패를 삼키는 빈 catch 없음');
});
