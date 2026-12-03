'use strict';
// 3.396 — 커뮤니티 «칼럼» 칸(studio/community-column.js): 받은 글을 거르는 규칙 · 그리기 · 배선.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../studio/community-column.js');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const PNG='data:image/png;base64,iVBORw0KGgo=',W='33333333-3333-4333-8333-333333333333',O='22222222-2222-4222-8222-222222222222';

test('사진은 base64 그림 data URL 만 받는다',()=>{
  assert.equal(C.okImg(PNG),PNG);
  for(const bad of ['https://example.invalid/a.png','data:image/svg+xml;base64,PHN2Zy8+','data:text/html;base64,AAAA','data:image/png;base64,AA"onerror="x','javascript:alert(1)',null,{}])assert.equal(C.okImg(bad),'');
  assert.equal(C.okImg('data:image/jpeg;base64,'+'A'.repeat(C.MAX.imgChars)),'','너무 큰 사진');
});
test('글 칸은 아는 것만 · 개수 한도 안에서 남긴다',()=>{
  const rows=[{t:'p',text:'  '},{t:'p',text:'가\r\n나'},{t:'h',text:'소\n제목'},{t:'img',src:'x'},{t:'img',src:PNG,cap:'설명'},{t:'x',text:'?'},null,{t:'board',name:'판',kind:'훈련',thumb:'<svg/>',item:{snap:{}}},{t:'board'}];
  const out=C.cleanBlocks(rows);
  assert.deepEqual(out.map(b=>b.t),['p','h','img','board']);
  assert.equal(out[0].text,'가\n나');assert.equal(out[1].text,'소 제목');
  assert.equal(C.cleanBlocks(Array.from({length:30},()=>({t:'img',src:PNG}))).length,C.MAX.img);
  assert.equal(C.cleanBlocks(Array.from({length:9},()=>({t:'board',item:{}}))).length,C.MAX.board);
  assert.equal(C.cleanBlocks(Array.from({length:200},()=>({t:'p',text:'가'}))).length,C.MAX.blocks);
  assert.deepEqual(C.cleanBlocks('x'),[]);
});
test('본문은 글자로만 들어간다',()=>{
  const html=C.bodyHTML(C.cleanBlocks([{t:'p',text:'<script>x</script>\n둘째 줄\n\n둘째 문단'},{t:'h',text:'<b>소</b>'},{t:'img',src:PNG,cap:'"><img onerror=x>'},{t:'board',name:'<i>판</i>',kind:'훈련',thumb:'T',item:{}}]),{thumb:s=>'[thumb:'+s+']'});
  assert.ok(!/<script|<b>|<i>|<img onerror/.test(html));
  assert.ok(html.includes('<p>&lt;script&gt;x&lt;/script&gt;<br>둘째 줄</p><p>둘째 문단</p>'));
  assert.ok(html.includes('data-col-play="0"')&&html.includes('[thumb:T]'));
  const art=C.articleHTML({id:'K"1',title:'<u>제목</u>',summary:'요약',by:'필진',likes:2,created_at:'2026-11-30T03:00:00Z'},[],{mine:true});
  assert.ok(art.includes('data-col-reader="K&quot;1"')&&art.includes('&lt;u&gt;제목&lt;/u&gt;')&&art.includes('data-col-edit')&&!art.includes('data-col-report'));
  assert.ok(C.articleHTML({id:'K1',title:'t',by:'b'},[],{}).includes('data-col-report'));
});
test('목록은 필진 계정의 칼럼만 · 이름은 필진 표의 것',()=>{
  const writers=C.writersRead([{uid:W,name:'가상 필진'},{uid:W,name:'겹침'},{uid:'x'},null]);
  assert.deepEqual(writers,[{uid:W,name:'가상 필진'}]);
  const list=C.listRead([{id:'K1',owner:W,owner_name:'흉내',cat:'column',title:'가',thumb:'<svg/>',created_at:'2026-11-30T03:00:00Z'},{id:'K1',owner:W,cat:'column',title:'겹침'},{id:'K2',owner:O,cat:'column',title:'남'},{id:'K3',owner:W,cat:'tech',title:'훈련'},{id:'K4',owner:W,cat:'column',deleted:true}],writers);
  assert.deepEqual(list.map(p=>[p.id,p.by,p.cover]),[['K1','가상 필진','']]);
  assert.equal(C.select(list,'필진').length,1);assert.equal(C.select(list,'없는 말').length,0);
  assert.ok(C.cardHTML(list[0]).includes('pc-nocover'));
  assert.equal(C.readMin([{t:'p',text:'가'.repeat(1200)}]),3);
});
test('배선 — 칸 · 코치 자료에서 제외 · 서비스 워커 · 서버 규칙',()=>{
  const html=read('studio/community.html');
  assert.ok(html.includes('<script src="community-column.js"></script>')&&html.includes('id="prTabColumn" data-pr-tab="column"'));
  assert.ok(html.includes("&cat=not.in.(column,manager)&deleted=eq.false")&&html.includes("p.cat!=='column'"),'코치 자료 목록에 칼럼이 섞이지 않는다');
  assert.ok(html.includes("if(tabF==='column'){columnRender();return;}"));
  assert.ok(read('sw.js').includes("'/studio/community-column.js'"));
  assert.ok(read('studio/community-library.css').includes('grid-template-columns:repeat(8,minmax(0,1fr))'),'칸 여덟이 한 줄(3.398 감독 · 자료실)');
  const src=read('studio/community-column.js');
  assert.ok(src.includes("&cat=eq.'+CAT+'&owner=in.("),'목록은 필진 계정으로 거른다');
  assert.ok(!/localStorage|sessionStorage/.test(src),'새 저장 칸 없음');
  const sql=read('migrations/20261202_column_writers.sql');
  assert.ok(/BEFORE INSERT OR UPDATE OF cat, owner ON public\.ps_community/.test(sql)&&sql.includes("NEW.cat = 'column' AND NOT EXISTS"));
  assert.ok(sql.includes('IF NOT public.ps_is_admin()'));
});
