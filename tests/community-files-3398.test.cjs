'use strict';
// 3.398 — 커뮤니티 «자료실» 칸(studio/community-files.js): 글 목록 · 그리기 · 파일 · 배선.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const F=require('../studio/community-files.js');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('글마다 파일 · 그림이 저장소에 있고 적힌 크기가 실제와 같다',()=>{
  assert.ok(F.LIST.length>=1);
  const ids=new Set();
  for(const f of F.LIST){
    assert.ok(f.id&&!ids.has(f.id));ids.add(f.id);
    assert.ok(F.okPath(f.file),f.file);
    assert.equal(fs.statSync(path.join(root,'studio',f.file)).size,f.bytes,'bytes 는 실제 파일 크기');
    for(const p of [f.cover].concat((f.shots||[]).map(s=>s[0])))assert.ok(F.okPath(p)&&fs.existsSync(path.join(root,'studio',p)),p);
    assert.match(f.date,/^\d{4}-\d{2}-\d{2}$/);
  }
  const b=fs.readFileSync(path.join(root,'studio/files/process-forms.pptx'));
  assert.deepEqual([b[0],b[1],b[2],b[3]],[0x50,0x4b,3,4],'pptx = zip');
});

test('경로는 files/ 아래의 단순한 이름만',()=>{
  for(const ok of ['files/a.pptx','files/process-forms-1.jpg'])assert.equal(F.okPath(ok),true,ok);
  for(const bad of ['https://example.invalid/a.pptx','//example.invalid/a','files/../app.html','files/a/b.pptx','/files/a.pptx','javascript:alert(1)','data:text/html,x','files/a b.pptx','',null])assert.equal(F.okPath(bad),false,String(bad));
  assert.equal(F.find([{id:'x',file:'https://example.invalid/x'}],'x'),null);
  assert.deepEqual(F.select([{id:'x',title:'가',file:'../x'}],''),[]);
});

test('목록 · 글은 값을 글자로만 넣는다',()=>{
  const evil={id:'e"x',no:1,kind:'<b>k</b>',title:'<img src=x onerror=1>',sum:'"s"',by:'<s>',date:'2026-12-03',file:'files/e.pptx',name:'a"b.pptx',ext:'PPT',bytes:2048,pages:3,
    intro:['<script>x</script>'],parts:['<u>p</u>'],howto:['<a>h</a>'],shots:[['files/s.jpg','<c>'],['https://example.invalid/s.jpg','바깥']],cover:'javascript:x'};
  const list=F.listHTML([evil],'',Date.parse('2026-12-04T00:00:00+09:00')),post=F.postHTML(evil);
  for(const h of [list,post]){assert.ok(!/<img src=x|<script>|<b>k|<u>p|<a>h|<s>|<c>/.test(h));assert.ok(!h.includes('example.invalid')&&!h.includes('javascript:'));}
  assert.ok(list.includes('data-file-open="e&quot;x"')&&list.includes('NEW')&&list.includes('PPT · 2KB')&&list.includes('2026.12.03'));
  assert.ok(post.includes('download="a&quot;b.pptx"')&&post.includes('PPT · 3장 · 2KB'));
  assert.equal((post.match(/class="pf-down"/g)||[]).length,2,'내려받기는 위 · 아래 둘');
  assert.equal((post.match(/<figure>/g)||[]).length,1,'바깥 주소 그림은 그리지 않는다');
  assert.ok(!F.listHTML([evil],'',Date.parse('2027-01-01T00:00:00+09:00')).includes('NEW'),'두 주가 지나면 NEW 없음');
  assert.ok(F.listHTML([],'없음').includes('찾는 글이 없습니다.'));
  assert.equal(F.sizeLabel(2032111),'1.9MB');assert.equal(F.sizeLabel(500),'1KB');
});

test('찾기는 제목 · 분류 · 들어 있는 것',()=>{
  assert.equal(F.select(F.LIST,'양식').length>=1,true);assert.equal(F.select(F.LIST,'토큰')[0].id,'process-forms');assert.deepEqual(F.select(F.LIST,'없는말'),[]);
});

test('가짜 문서에서 목록 → 글 → 목록',()=>{
  const host={innerHTML:'',l:null,addEventListener(t,f){this.l=f;},querySelector(){return null;}},count={textContent:''},cls=new Set();
  const doc={getElementById:id=>id==='grid'?host:id==='commCount'?count:id==='ps-files-css'?{}:null,body:{classList:{add:c=>cls.add(c),remove:c=>cls.delete(c)}},defaultView:null};
  let on=true;const tab=F.create({doc,active:()=>on});
  tab.render('');assert.ok(cls.has('pr-files')&&host.innerHTML.includes('pf-board'));assert.equal(count.textContent,'자료 '+F.LIST.length+'개');
  const hit=(attr,val)=>({target:{closest:s=>s==='['+attr+']'?{getAttribute:()=>val}:null}});
  host.l(hit('data-file-open','process-forms'));assert.ok(host.innerHTML.includes('data-file-post="process-forms"'));assert.equal(count.textContent,'');
  tab.render('');assert.ok(host.innerHTML.includes('data-file-post'),'다시 그려도 읽던 글 그대로');
  host.l(hit('data-file-back',''));assert.ok(host.innerHTML.includes('pf-board'));
  tab.open('없는글');assert.ok(host.innerHTML.includes('pf-board'),'없는 글은 목록으로');
  tab.open('process-forms');tab.render('토큰');assert.equal(tab.state().selected,'','찾는 글이 바뀌면 목록으로');
  on=false;const before=host.innerHTML;tab.render('x');assert.equal(host.innerHTML,before,'다른 칸에서는 그리지 않는다');
  tab.leave();assert.equal(cls.has('pr-files'),false);
});

test('배선 — 칸 · 스크립트 · sw · 배포 묶음',async()=>{
  const html=read('studio/community.html');
  assert.ok(html.includes('<script src="community-files.js"></script>')&&html.includes('id="prTabFiles" data-pr-tab="files"'));
  assert.ok(html.includes("if(tabF==='files'){filesRender();return;}")&&html.includes("else if(t==='files')filesRender();")&&html.includes("if(t!=='files'&&filesTab)filesTab.leave();"));
  assert.ok(read('sw.js').includes("'/studio/community-files.js'"));
  assert.ok(!read('sw.js').includes('.pptx'),'큰 파일은 미리 받지 않는다');
  assert.ok(/#prSeg\{\s*display:flex;order:2/.test(read('studio/community-library.css')),'칸 줄은 flex — 이름 사이 간격이 고르다(3.399)');
  const {isRuntimeFile}=await import('../scripts/package-site.mjs');
  for(const f of F.LIST)assert.equal(isRuntimeFile('studio/'+f.file),true);
  const src=read('studio/community-files.js');
  assert.ok(!/localStorage|setItem/.test(src),'저장 없음');
  assert.equal((src.match(/fetch\(/g)||[]).length,1,'요청은 아이폰 «내려받기»가 그 파일을 받는 한 곳뿐(3.401)');
});

test('3.401 — 아이폰은 «내려받기»를 공유 시트로(앱 창이 파일 미리보기로 바뀌지 않는다) · 그 밖은 원래 링크',async()=>{
  const mk=(nav)=>{const shared=[],toasts=[];
    const w={navigator:Object.assign({share:x=>{shared.push(x);return Promise.resolve();}},nav),File:function(parts,name,o){this.name=name;this.type=o.type;},
      fetch:u=>Promise.resolve({ok:true,blob:()=>Promise.resolve({type:'application/x'})}),toast:t=>toasts.push(t),scrollY:0,scrollTo(){}};
    const host={innerHTML:'',l:null,addEventListener(t,f){this.l=f;},querySelector(){return null;}};
    const doc={getElementById:id=>id==='grid'?host:id==='ps-files-css'?{}:null,body:{classList:{add(){},remove(){}}},defaultView:w};
    const tab=F.create({doc,active:()=>true});tab.render('');return {w,host,shared,toasts};};
  const press=(host,id)=>{const a={href:'files/x.pptx',textContent:'내려받기',getAttribute:()=>id};let stopped=false;
    host.l({target:{closest:s=>s==='[data-file-down]'?a:null},preventDefault(){stopped=true;}});return {a,stopped:()=>stopped};};
  const ios={userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',maxTouchPoints:5};
  assert.equal(F.iosShare({navigator:Object.assign({share(){}},ios),File:function(){},fetch(){}}),true);
  assert.equal(F.iosShare({navigator:{share(){},userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/130',maxTouchPoints:0},File:function(){},fetch(){}}),false,'맥 · 윈도는 원래 내려받기');
  assert.equal(F.iosShare({navigator:{share(){},userAgent:'Mozilla/5.0 (Linux; Android 14)',maxTouchPoints:5},File:function(){},fetch(){}}),false,'안드로이드는 원래 내려받기');
  assert.equal(F.iosShare({navigator:{userAgent:ios.userAgent,maxTouchPoints:5},File:function(){},fetch(){}}),false,'공유를 못 하는 기기는 원래 링크');
  let m=mk(ios),p=press(m.host,F.LIST[0].id);
  assert.equal(p.stopped(),true);assert.equal(p.a.textContent,'받는 중…');
  await new Promise(r=>setTimeout(r,10));
  assert.equal(m.shared.length,1);assert.equal(m.shared[0].files[0].name,F.LIST[0].name);assert.equal(p.a.textContent,'내려받기');
  m=mk({userAgent:'Mozilla/5.0 (Windows NT 10.0) Chrome/130',maxTouchPoints:0});p=press(m.host,F.LIST[0].id);
  assert.equal(p.stopped(),false,'컴퓨터는 링크 그대로');assert.equal(m.shared.length,0);
  m=mk(Object.assign({},ios,{share:()=>Promise.reject({name:'NotAllowedError'})}));p=press(m.host,F.LIST[0].id);
  await new Promise(r=>setTimeout(r,10));
  assert.equal(p.a.textContent,'준비됨 · 한 번 더 눌러 저장','받는 사이 누름의 효력이 끝나면 다음 누름에 바로');
});
