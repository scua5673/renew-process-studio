// 3.389 — 한 틀에 srcdoc 을 잇달아 넣는 미리보기 훑기(3.388 작전판 인쇄 미리보기와 같은 경합 — 웹킷이 뒤엣것을 버린다).
// 고친 곳: PDF 내보내기 창(pdf-export.js setDoc) · 개인 노트 양식 만들기(note.html → PSPdfExport.setDoc) ·
//          앱 «출력» 미리보기(app.html pvPut — 틀을 새로 세운다) · 미팅 A4 미리보기(board.html — 번호가 다르면 그 문서 안에서 다시 그린다).
// 브라우저 쪽 단정은 tests/browser/srcdoc-sweep-3389.mjs(웹킷에서 고치기 전 코드는 떨어진다).
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const P=require('../studio/pdf-export.js');

/* 웹킷 흉내: 넣은 글 · 지운 횟수를 적어 두고, 시험이 «i 번째로 넣은 것이 섰다»고 load 를 낸다 */
function fakeFrame(){
  const puts=[];let onload=null,removed=0,attr=null;
  const fr={contentDocument:null,addEventListener:(t,fn)=>{assert.equal(t,'load');assert.equal(onload,null,'load 는 한 번만 묶는다');onload=fn;},
    removeAttribute:n=>{assert.equal(n,'srcdoc');removed++;attr=null;},
    set srcdoc(v){attr=String(v);puts.push(attr);},get srcdoc(){return attr;}};
  const land=i=>{const m=/^<!--([\s\S]*?)-->/.exec(puts[i]);fr.contentDocument={firstChild:m?{nodeType:8,data:m[1]}:{nodeType:10}};onload();};
  const blank=()=>{fr.contentDocument={firstChild:{nodeType:1}};onload();};   /* about:blank — 주석 없음 */
  return {fr,puts,land,blank,removed:()=>removed};
}

test('PDF 창 setDoc — 넣을 때마다 맨 앞에 번호 주석 · 같은 글도 새 번호 · 틀이 없으면 아무 일도 없다',()=>{
  const {fr,puts}=fakeFrame();
  P.setDoc(fr,'<!doctype html><html><body>A</body></html>');P.setDoc(fr,'');P.setDoc(fr,'<!doctype html><html><body>A</body></html>');
  assert.deepEqual(puts,['<!--ps-pdfx-doc:1--><!doctype html><html><body>A</body></html>','<!--ps-pdfx-doc:2-->','<!--ps-pdfx-doc:3--><!doctype html><html><body>A</body></html>']);
  assert.equal(P.docSeq({firstChild:{nodeType:8,data:'ps-pdfx-doc:12'}}),12);
  assert.equal(P.docSeq({firstChild:{nodeType:8,data:'ps-ppb-doc:3'}}),0,'작전판 미리보기의 번호와 섞이지 않는다');
  assert.equal(P.docSeq({firstChild:{nodeType:10}}),0);assert.equal(P.docSeq(null),0);
  P.setDoc(null,'x');
});
test('고르개 둘 잇달아 — 앞 문서가 서면 마지막 문서를 다시 넣는다 · 제 문서가 서면 그대로',()=>{
  const {fr,puts,land}=fakeFrame();
  P.setDoc(fr,'깔끔하게');land(0);assert.equal(puts.length,1,'제 문서가 서면 다시 넣지 않는다');
  P.setDoc(fr,'자세히');P.setDoc(fr,'깔끔하게');       /* 웹킷은 뒤엣것(깔끔하게)을 버린다 */
  land(1);                                             /* load 는 «자세히»로 한 번 */
  assert.equal(puts.length,4);assert.equal(puts[3],'<!--ps-pdfx-doc:4-->깔끔하게');assert.equal(fr.__psDoc.fixed,1);
  land(3);assert.equal(puts.length,4,'다시 넣은 문서가 서면 끝');assert.equal(P.docCheck(fr),true);
});
test('닫기(null)는 srcdoc 을 지우고 그 뒤 load 는 살피지 않는다 · 닫자마자 다시 열어 빈 문서가 서면 다시 넣는다',()=>{
  const {fr,puts,land,blank,removed}=fakeFrame();
  P.setDoc(fr,'종이');land(0);
  P.setDoc(fr,null);assert.equal(removed(),1);assert.equal(fr.srcdoc,null);
  blank();assert.equal(puts.length,1,'닫힌 틀의 빈 문서 — 옛 종이를 되살리지 않는다');
  /* 고르개 직후 닫기: 웹킷이 «지우기»를 버려 앞 종이가 서도 닫힌 틀은 그대로 둔다 */
  P.setDoc(fr,'종이 2');P.setDoc(fr,null);land(1);assert.equal(puts.length,2);
  /* 닫기 → 바로 다시 열기: 지우기의 빈 문서가 서면(뒤엣것이 버려짐) 다시 넣는다 */
  P.setDoc(fr,'다시 연 종이');blank();
  assert.equal(puts.length,4);assert.match(puts[3],/^<!--ps-pdfx-doc:\d+-->다시 연 종이$/);
  land(3);assert.equal(puts.length,4);
});
test('끝없이 돌지 않는다 — 번호를 못 읽는 문서만 서면 네 번 다시 넣고 멈춘다 · 새로 넣으면 다시 센다',()=>{
  const {fr,puts}=fakeFrame();
  P.setDoc(fr,'X');const bare=()=>{fr.contentDocument={firstChild:{nodeType:1}};return P.docCheck(fr);};
  for(let i=0;i<10;i++)assert.equal(bare(),false);
  assert.equal(puts.length,5);
  P.setDoc(fr,'Y');assert.equal(puts.length,6);bare();assert.equal(puts.length,7);
  fr.contentDocument=null;assert.equal(P.docCheck(fr),true);assert.equal(P.docCheck({}),true);
});
test('배선 — PDF 창의 세 곳(열기 · 고르개 · 닫기)은 setDoc 으로만 넣는다',()=>{
  const s=read('studio/pdf-export.js'),inst=s.slice(s.indexOf('  function install(win) {'));
  assert.doesNotMatch(inst,/\.srcdoc\s*=/,'install 안에서 직접 넣지 않는다');assert.doesNotMatch(inst,/removeAttribute\('srcdoc'\)/);
  assert.match(inst,/function close\(\) \{[^\n]*setDoc\(f, null\);/);
  assert.match(inst,/if \(html\) \{ cfg\.html = html; setDoc\(ov\.querySelector\('iframe'\), html\); \}/);
  assert.match(inst,/setDoc\(ov\.querySelector\('iframe'\), cfg\.html \|\| ''\);/);
  assert.equal((s.match(/\.srcdoc\s*=/g)||[]).length,1,'직접 넣는 곳은 docPut 한 줄');
});
test('배선 — 양식 만들기 미리보기는 PSPdfExport.setDoc(없으면 예전처럼) · note.html 은 pdf-export.js 를 싣는다',()=>{
  const s=read('studio/note.html'),at=s.indexOf('function bldPreview(){'),body=s.slice(at,s.indexOf('\n}',at));
  assert.match(body,/const _doc=myDoc\(bldCur\);if\(window\.PSPdfExport&&PSPdfExport\.setDoc\)PSPdfExport\.setDoc\(ifr,_doc\);else ifr\.srcdoc=_doc;/);
  assert.equal((body.match(/\.srcdoc=/g)||[]).length,1);
  assert.ok(s.includes('<script src="pdf-export.js"></script>'));
});
test('배선 — 앱 «출력» 미리보기는 종이를 넣을 때마다 틀을 새로 세운다(pvPut)',()=>{
  const s=read('studio/app.html'),at=s.indexOf('function pvPut(doc){'),open=s.slice(at,s.indexOf("pv.addEventListener('click'",at));
  assert.ok(at>0);
  assert.match(open,/function pvPut\(doc\)\{var o=document\.getElementById\('shPvIfr'\),f=o\.cloneNode\(false\);f\.srcdoc=doc;o\.parentNode\.replaceChild\(f,o\);\}/);
  assert.equal((open.match(/\.srcdoc=/g)||[]).length,1,'넣는 곳은 pvPut 하나');
  assert.match(open,/if\(pvRebuild\)\{try\{pvPut\(pvRebuild\(!!e\.target\.checked\)\);\}catch\(_\)\{\}\}/);
  assert.match(open,/f\.style\.height=H\+'px';pvPut\(doc\);/);
  /* pvPut 을 가짜 문서에서 돌린다: 새 틀 · 같은 id · 모양 그대로 · 붙이기 전에 넣는다 */
  const made=[],old={id:'shPvIfr',style:'w',cloneNode(deep){assert.equal(deep,false);const f={id:this.id,style:this.style,srcdoc:null,attached:false};made.push(f);return f;},
    parentNode:{replaceChild(n,o){assert.equal(o,old);assert.notEqual(n.srcdoc,null,'붙이기 전에 문서를 넣는다');n.attached=true;}}};
  const pvPut=new Function('document',open.match(/function pvPut\(doc\)\{[^\n]*\}/)[0]+';return pvPut;')({getElementById:id=>id==='shPvIfr'?old:null});
  pvPut('<p>종이</p>');assert.equal(made.length,1);assert.deepEqual({id:made[0].id,style:made[0].style,srcdoc:made[0].srcdoc,attached:made[0].attached},{id:'shPvIfr',style:'w',srcdoc:'<p>종이</p>',attached:true});
});
test('배선 — 미팅 A4 미리보기: 넣을 때 번호 주석 · load 때 번호가 다르면 그 문서 안에서 다시 그린다',()=>{
  const s=read('studio/board.html'),at=s.indexOf("frame.id='ksPagePreview'"),load=s.slice(at,s.indexOf("doc.addEventListener('click'",at));
  assert.match(load,/dress\(doc,window\.__meet\?window\.__meet\.idx\(\):0\);liveDoc=doc;\n[^\n]*\n\s*var _pc=doc\.firstChild;if\(_pc&&_pc\.nodeType===8&&\+_pc\.data!==putN\)render\(\);/);
  assert.ok(s.includes("liveDoc=null;frame.srcdoc='<!--'+(++putN)+'-->'+_html;"));
  assert.ok(s.includes('var index=0,liveDoc=null,putN=0;'));
});
test('훑기 표 — 한 틀에 한 번만 넣는 곳은 그대로(틀을 매번 새로 만든다)',()=>{
  /* 새 틀의 첫 문서는 웹킷도 버리지 않는다(탐침 S3 0/8). 이 모양이 바뀌면 다시 훑는다. */
  assert.match(read('studio/injury-report.js'),/var old=document\.getElementById\('irPrintFrame'\);if\(old\)old\.remove\(\);\n\s*var f=document\.createElement\('iframe'\);/);
  const app=read('studio/app.html'),g=app.slice(app.indexOf('function genThumb(el){'),app.indexOf('var _tq=[]'));
  assert.match(g,/var f=document\.createElement\('iframe'\);[\s\S]*f\.srcdoc=t\.doc;\n\s*el\.appendChild\(f\);/);
});
