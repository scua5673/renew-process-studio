'use strict';
/* 3.381 — 보관함 훈련 파일 PDF «넣을 훈련» 고르기(사용자 «원하는 페이지만 골라서 인쇄» · 목업 UI-보관함-훈련-골라인쇄 A안).
   ① vaultPrintSpec 은 opts.pick 의 훈련만 현장 시트에 넘기고, 번호(nums)는 파일 순서 그대로 · 고를 목록(pick)은 이름 · 분(분×세트)
   ② buildFieldSheetDoc 은 nums 로 번호를 찍고, 빈 칸은 번호 없이 · 머리글 분 · 개수는 고른 것만
   ③ 칩 줄 — 누르면 끄고 켬, 마지막 하나는 남음, «모두»는 전부, 열 때마다 전부 켜진 채 */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../studio/board.html'),'utf8');
const part=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return source.slice(i,j);};
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const TR=[['웜업 론도',12,1],['패스 앤 무브',15,1],['3v2 전환',6,3],['포지션 게임',20,1],['SSG',24,1],['쿨다운',8,1]].map(([name,minutes,sets])=>({name,minutes,sets,focus:'att',snap:{},thumb:'<svg/>'}));

function specCtx(){
  const seen=[];const c=vm.createContext({Math,Array,String,JSON,esc,seen,
    buildFieldSheetDoc:(sess,opts)=>{seen.push({sess,opts});return '@page{size:A4 landscape;}FS';},
    buildDrillPage:()=>'ONE',printDocHTML:(t,o,b)=>b,DRILL_PDF_CSS:'',meetingPdfOrientation:()=>'portrait',buildMeetingPrintDoc:()=>'MEET'});
  vm.runInContext(part('function vaultPrintSpec(','async function vaultPdfPayload('),c);return c;
}
function sheetCtx(){
  const c=vm.createContext({Math,Array,String,JSON,esc,session:{drills:[]},
    focusOf:()=>({c:'#123456',label:'공격'}),inkifySVG:s=>s,printThumb:()=>'<svg/>',drillScenesAll:d=>[d],fsxHeadcount:()=>'',fsxRoster:()=>'',
    BLANK_PITCH:'<svg/>',sectionsOf:()=>[['method','훈련 방법'],['coaching','코칭 포인트'],['prog','발전'],['custom','추가 주제']],_legacyMethodText:d=>d.method||d.setup||'',printDocHTML:(t,o,b)=>b,FIELD_SHEET_CSS:'',drillTotalMin:d=>(+d.minutes||0)*((+d.sets>0?+d.sets:1))});
  vm.runInContext(part('function fsxPrintSections(','function printFieldSheet('),c);return c;
}
const nos=html=>Array.from(html.matchAll(/class="fsx-no">([^<]*)</g),m=>m[1]);

test('① 전부(고르기 없음) — 6개 그대로 · 번호 표 없음 · 고를 목록은 이름과 분×세트',()=>{
  const c=specCtx(),spec=c.vaultPrintSpec({name:'화요일',trainings:TR},'화요일',{});
  assert.equal(c.seen[0].sess.drills.length,6);assert.equal(c.seen[0].sess.nums,null);assert.equal(spec.land,true);
  assert.deepEqual(JSON.parse(JSON.stringify(spec.pick)),[{name:'웜업 론도',min:12},{name:'패스 앤 무브',min:15},{name:'3v2 전환',min:18},{name:'포지션 게임',min:20},{name:'SSG',min:24},{name:'쿨다운',min:8}]);
});
test('① 고른 훈련만 · 번호는 파일 순서 그대로 · 순서는 파일 순서',()=>{
  const c=specCtx();c.vaultPrintSpec({name:'화요일',trainings:TR},'화요일',{pick:[4,1]});
  const s=c.seen[0].sess;assert.deepEqual(Array.from(s.drills,d=>d.name),['패스 앤 무브','SSG']);assert.deepEqual(Array.from(s.nums),[2,5]);
});
test('① 하나만 남아도 현장 시트(가로) 그대로 · 빈 · 잘못된 고르기는 전부',()=>{
  const c=specCtx();const one=c.vaultPrintSpec({trainings:TR},'f',{pick:[2]});assert.equal(one.land,true);assert.equal(c.seen[0].sess.drills.length,1);assert.deepEqual(Array.from(c.seen[0].sess.nums),[3]);
  c.vaultPrintSpec({trainings:TR},'f',{pick:[]});assert.equal(c.seen[1].sess.drills.length,6);assert.equal(c.seen[1].sess.nums,null);
  c.vaultPrintSpec({trainings:TR},'f',{pick:[9,-1,'x']});assert.equal(c.seen[2].sess.drills.length,6);
});
test('① 훈련 하나 · 미팅 파일은 고를 목록 없음',()=>{
  const c=specCtx();assert.equal(c.vaultPrintSpec({trainings:[TR[0]]},'f',{}).pick,undefined);
  assert.equal(c.vaultPrintSpec({type:'meeting',slides:[{title:'a'}]},'f',{}).pick,undefined);
});
test('① printDrill 이 고를 목록을 창에 넘기고, 다시 그릴 때 opts.pick 을 쓴다',()=>{
  const c=specCtx();let args;c.printStandaloneB=(...a)=>args=a;c.printDrill({name:'화요일',trainings:TR});
  assert.equal(args[4].pick.length,6);assert.equal(args[4].perPage,true);
  args[1]({pick:[0,5]});assert.deepEqual(Array.from(c.seen.at(-1).sess.nums),[1,6]);
  c.printDrill({name:'한 개',trainings:[TR[0]]});assert.equal(args[4].pick,null);
});
test('② 현장 시트 — 번호는 nums, 빈 칸은 번호 없이, 머리글 분 · 개수는 고른 것만',()=>{
  const c=sheetCtx();
  const h4=c.buildFieldSheetDoc({title:'화요일',drills:[TR[1],TR[4]],nums:[2,5]},{});
  assert.deepEqual(nos(h4),['2','5','','']);assert.match(h4,/<b>39분<\/b> · 2개/);assert.doesNotMatch(h4,/>훈련 3</);
  const h2=c.buildFieldSheetDoc({title:'화요일',drills:[TR[2]],nums:[3]},{perPage:2});assert.deepEqual(nos(h2),['3','']);
  const all=c.buildFieldSheetDoc({title:'화요일',drills:TR.slice(0,5)},{});assert.deepEqual(nos(all),['1','2','3','4','5','6','7','8'],'고르기 없으면 예전처럼 통번호(빈 칸 포함)');
});
test('③ 칩 줄(board-print-pick.js) — 끄고 켜기 · 마지막 하나 · 모두 · 이름 글자 막기',()=>{
  const P=require('../studio/board-print-pick.js');
  const list=[{name:'가',min:10},{name:'<b>나</b>',min:20},{name:'다',min:5}],opts={pick:null};
  let h=P.html(list,opts);assert.equal((h.match(/ppb-chip on/g)||[]).length,3);assert.match(h,/3\/3 · 35분/);assert.doesNotMatch(h,/data-pall/);
  assert.match(h,/&lt;b&gt;나&lt;\/b&gt;/);assert.doesNotMatch(h,/<b>나<\/b>/,'이름은 글자로');
  const chip=i=>({closest:q=>q==='[data-pi]'?{getAttribute:()=>String(i)}:null}),all={closest:q=>q==='[data-pall]'?{}:null};
  assert.equal(P.tap(list,opts,chip(1)),true);assert.deepEqual(opts.pick,[0,2]);h=P.html(list,opts);assert.match(h,/2\/3 · 15분/);assert.match(h,/data-pall/);
  P.tap(list,opts,chip(0));assert.deepEqual(opts.pick,[2]);
  assert.equal(P.tap(list,opts,chip(2)),false,'마지막 하나는 남는다');assert.deepEqual(opts.pick,[2]);assert.match(P.html(list,opts),/aria-disabled="true"/);
  P.tap(list,opts,chip(0));assert.deepEqual(opts.pick,[0,2],'다시 켜면 파일 순서로');
  assert.equal(P.tap(list,opts,all),true);assert.equal(opts.pick,null);assert.equal(P.tap(list,opts,all),false,'이미 전부');
  P.tap(list,opts,chip(0));P.tap(list,opts,chip(1));P.tap(list,opts,chip(1));assert.equal(opts.pick.length,2);P.tap(list,opts,chip(0));assert.equal(opts.pick,null,'다 켜지면 null(전부)');
  assert.equal(P.html([list[0]],opts),'','하나뿐이면 줄 없음');assert.equal(P.html(null,opts),'');
  const box={hidden:false,innerHTML:'x'};P.paint(box,null,opts);assert.equal(box.hidden,true);assert.equal(box.innerHTML,'');P.paint(box,list,opts);assert.equal(box.hidden,false);
});
test('③ board.html 배선 — 열 때마다 전부 켜진 채 · 닫으면 목록 비움 · 모듈 싣기 · sw 미리 받기',()=>{
  const open=part('function printStandaloneB(','function buildSessionPrintDoc(');
  assert.match(open,/_ppbOpts\.pick=null;_ppbPickList=\(settings&&Array\.isArray\(settings\.pick\)&&settings\.pick\.length>1\)\?settings\.pick:null;if\(window\.PSPrintPick\)PSPrintPick\.paint\(\$\("ppbPick"\),_ppbPickList,_ppbOpts\);/);
  assert.match(open,/<div class="ppb-pick" id="ppbPick" role="group" aria-label="넣을 훈련" hidden><\/div>/);
  assert.match(open,/PSPrintPick\.mount\(\$\("ppbPick"\),function\(\)\{return \{list:_ppbPickList,opts:_ppbOpts,refresh:_ppbRefresh\};\}\);/);
  assert.match(part('function closePrintPrevB(){','\n'),/_ppbPickList=null;/);
  assert.match(source,/<script src="board-print-pick\.js"><\/script>/);
  assert.match(fs.readFileSync(require.resolve('../sw.js'),'utf8'),/'\/studio\/board-print-pick\.js'/);
});

/* 3.388 — 미리보기 틀에 문서 넣기(setDoc). 웹킷은 앞서 넣은 srcdoc 의 이동이 떠 있는 동안 다시 넣은 srcdoc 의 이동을 버린다:
   틀은 앞 문서로 굳고 load 는 그 문서로 한 번만 온다(CI 웹킷 print-pick-3381 ⑦ 세 번 · 탐침으로 재현). 가짜 틀로 그 차례를 그대로 만든다. */
function fakeFrame(){
  const puts=[];let onload=null;
  const fr={contentDocument:null,addEventListener:(t,fn)=>{assert.equal(t,'load');assert.equal(onload,null,'load 는 한 번만 묶는다');onload=fn;},
    set srcdoc(v){puts.push(String(v));},get srcdoc(){return puts[puts.length-1];}};
  /* i 번째로 넣은 글이 문서로 섰다고 치고 load 를 낸다 — 주석이 맨 앞이면 문서의 첫 자식 */
  const land=i=>{const m=/^<!--([\s\S]*?)-->/.exec(puts[i]);fr.contentDocument={firstChild:m?{nodeType:8,data:m[1]}:{nodeType:10}};onload();};
  return {fr,puts,land};
}
test('④ setDoc — 넣을 때마다 맨 앞에 번호 주석 · 빈 문서(닫기)도 · 같은 값을 다시 넣지 않는다',()=>{
  const P=require('../studio/board-print-pick.js'),{fr,puts}=fakeFrame();
  P.setDoc(fr,'<!DOCTYPE html><html><body>A</body></html>');P.setDoc(fr,'');P.setDoc(fr,null);P.setDoc(fr,'<!DOCTYPE html><html><body>A</body></html>');
  assert.deepEqual(puts,['<!--ps-ppb-doc:1--><!DOCTYPE html><html><body>A</body></html>','<!--ps-ppb-doc:2-->','<!--ps-ppb-doc:3-->','<!--ps-ppb-doc:4--><!DOCTYPE html><html><body>A</body></html>']);
  assert.equal(new Set(puts).size,puts.length);
  assert.equal(P.docSeq({firstChild:{nodeType:8,data:'ps-ppb-doc:12'}}),12);
  assert.equal(P.docSeq({firstChild:{nodeType:8,data:'다른 주석'}}),0);assert.equal(P.docSeq({firstChild:{nodeType:10}}),0);assert.equal(P.docSeq(null),0);
  P.setDoc(null,'x');   /* 틀이 없으면 아무 일도 없다 */
});
test('④ 닫기 → 바로 다시 열기: 앞 문서(빈 문서)가 서면 마지막 문서를 다시 넣는다 · 제 문서가 서면 그대로',()=>{
  const P=require('../studio/board-print-pick.js'),{fr,puts,land}=fakeFrame();
  P.setDoc(fr,'5쪽');land(0);assert.equal(puts.length,1,'제 문서가 서면 다시 넣지 않는다');
  P.setDoc(fr,'');P.setDoc(fr,'6쪽');              /* 닫기 · 다시 열기 — 웹킷은 뒤엣것(6쪽)의 이동을 버린다 */
  land(1);                                        /* load 는 빈 문서로 한 번 */
  assert.equal(puts.length,4);assert.equal(puts[3],'<!--ps-ppb-doc:4-->6쪽','빈 문서가 섰으면 6쪽을 새 번호로 다시');
  assert.equal(fr.__psDoc.fixed,1);
  land(3);assert.equal(puts.length,4,'다시 넣은 문서가 서면 끝');assert.equal(P.docCheck(fr),true);
});
test('④ 칩 둘 잇달아 · 크로미움 차례(앞 문서의 load 가 늦게 옴)도 마지막 문서로 모인다 · 끝없이 돌지 않는다',()=>{
  const P=require('../studio/board-print-pick.js');
  let {fr,puts,land}=fakeFrame();
  P.setDoc(fr,'5쪽');P.setDoc(fr,'4쪽');land(0);assert.equal(puts[2],'<!--ps-ppb-doc:3-->4쪽');land(2);assert.equal(puts.length,3);
  /* 다시 넣은 것까지 버려지고 앞엣것이 서는 사슬 — 설 때마다 한 번씩 다시, 마지막엔 제 문서 */
  ({fr,puts,land}=fakeFrame());
  P.setDoc(fr,'A');P.setDoc(fr,'B');land(0);land(1);assert.equal(puts.length,4);land(3);assert.equal(puts.length,4);
  /* 번호를 못 읽는 문서만 서는 틀 — 네 번 다시 넣고 멈춘다 · 새로 넣으면 다시 센다 */
  ({fr,puts,land}=fakeFrame());
  P.setDoc(fr,'X');const bare=()=>{fr.contentDocument={firstChild:{nodeType:1}};return P.docCheck(fr);};
  for(let i=0;i<10;i++)assert.equal(bare(),false);
  assert.equal(puts.length,5,'처음 한 번 + 다시 넣기 네 번');
  P.setDoc(fr,'Y');assert.equal(puts.length,6);bare();assert.equal(puts.length,7);
  /* 문서를 못 읽으면 건드리지 않는다 */
  fr.contentDocument=null;assert.equal(P.docCheck(fr),true);assert.equal(puts.length,7);
  assert.equal(P.docCheck({}),true);
});
test('④ board.html 배선 — 미리보기 틀에 넣는 세 곳(열기 · 갱신 · 닫기)은 모두 _ppbDoc → setDoc',()=>{
  const refresh=part('function _ppbRefresh(){','function _ppbFitMeeting(){');
  assert.match(refresh,/_ppbDoc\(f,html\);\}\}\nfunction _ppbDoc\(f,h\)\{if\(typeof PSPrintPick!=="undefined"&&PSPrintPick\.setDoc\)PSPrintPick\.setDoc\(f,h\);else f\.srcdoc=h;\}/);
  assert.equal((refresh.match(/\.srcdoc=/g)||[]).length,1,'직접 넣는 곳은 모듈이 없을 때의 한 줄뿐');
  assert.match(part('function closePrintPrevB(){','\n'),/if\(f\)_ppbDoc\(f,""\);/);
  const open=part('function printStandaloneB(','function buildSessionPrintDoc(');
  assert.match(open,/_ppbDoc\(f,html\);\}/);assert.doesNotMatch(open,/\.srcdoc=/);
  /* 갱신 구간은 모듈 없이도 돈다(meeting-pdf 시험이 이 구간만 잘라 돌린다) */
  const frame={classList:{toggle(){}},srcdoc:''},c=vm.createContext({$:()=>frame,_ppbOpts:{},_ppbRebuild:()=>'DOC'});
  vm.runInContext(refresh,c);c._ppbRefresh();assert.equal(frame.srcdoc,'DOC');
});

test('훈련별 PDF 항목 — 첫 훈련 두 항목, 둘째 발전·추가 주제는 4·3·2·1개 배치 모두 출력',()=>{
 const c=sheetCtx(),drills=[{name:'첫 훈련',method:'첫 방법',coaching:'첫 코칭'},{name:'둘째 훈련',method:'둘 방법',coaching:'둘 코칭',prog:'둘 발전 내용',custom:'사용자 추가 내용'}];
 for(const perPage of [4,3,2,1]){
  const html=c.buildFieldSheetDoc({drills},{perPage});
  for(const value of ['첫 방법','첫 코칭','둘 방법','둘 코칭','둘 발전 내용','사용자 추가 내용'])assert.ok(html.includes(value),perPage+'개 배치: '+value);
  assert.equal(html.split('둘 발전 내용').length-1,1,'발전은 둘째에만 출력');
  assert.equal(html.split('추가 주제').length-1,1,'비어 있는 첫 훈련의 추가 주제는 출력하지 않음');
 }
});
