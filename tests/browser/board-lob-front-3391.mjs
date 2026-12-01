import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SHOTS,SIZES} from '../fixtures/team-app.mjs';
// 3.391 — 로빙 곡선은 토큰 위로(제보 2c7a6efe «로빙패스는 화살표가 토큰보다 앞에 그려져야»). 합성 팀 fixture 에서만 · 실계정 · 서버 없음.
//  ① 로빙의 곡선 · 머리 · 선택 빛은 #lobFrontLayer(tokenLayer 바로 위) — 곡선 밑 선수 위에서 화면 색이 곡선 색이다(고치기 전 코드는 여기서 떨어진다)
//  ② 그림 g(누르는 선 · 바닥 그림자)는 drawLayer 제자리 — 곡선 밑 선수는 그대로 잡혀 끌리고, 선수가 없는 곳의 곡선을 누르면 그 패스가 골라진다
//  ③ 패스를 끄는 동안 곡선이 따라온다(transform) · 그리는 중인 로빙도 위 · 땅볼 패스는 그대로 아래
//  ④ «맨 뒤»는 토큰 아래(예전 그림) · «맨 앞»은 다시 위 · 저장 사본(captureSnap → loadSnap)에 남는다
//  ⑤ 내보내기 그림 · 썸네일도 토큰 위
// 폭: PS_SIZE=desktop(크롬 1280) · ipad(웹킷 1100) · phone(웹킷 375 — 작전판 보기 전용이라 ①⑤ 만). PS_SIZE_ENGINE 으로 엔진을 바꾼다.
const engine=process.env.PS_BROWSER_ENGINE||'chromium';
const size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
if(process.env.PS_SIZE_ENGINE)SIZES[size].engine=process.env.PS_SIZE_ENGINE;
const phone=size==='phone';
const fx=await startFixture(),browsers={};
let cur='';const step=s=>{cur=s;try{fx.setStep(s);}catch(_){}console.log('board-lob-front-3391 '+size+' '+s);};
try{
  const {page,logs}=await openApp(fx,size,{browsers,tilt3d:false});
  await page.waitForTimeout(2500);
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="board"]:not([data-train])').click());
  const frameEl=await page.waitForSelector('#fBoard');
  const f=await frameEl.contentFrame();
  await f.waitForFunction(()=>typeof renderTokens==='function'&&typeof anim==='object'&&window.__boardReady&&window.__boardRestoreDone&&window.PSShapeMenu&&window.__psLobFront,null,{timeout:45000});
  await page.waitForTimeout(800);
  // 판 좌표 → 페이지 좌표(틀 자리 더함)
  const toPage=async (x,y)=>{const box=await frameEl.boundingBox();const p=await f.evaluate(({x,y})=>{const m=document.getElementById('drawLayer').getScreenCTM();const q=svg.createSVGPoint();q.x=x;q.y=y;const s=q.matrixTransform(m);return {x:s.x,y:s.y};},{x,y});return {x:box.x+p.x,y:box.y+p.y};};
  const pix=async (x,y)=>{const p=await toPage(x,y);const clip={x:Math.round(p.x)-1,y:Math.round(p.y)-1,width:3,height:3};const png=(await page.screenshot({clip})).toString('base64');
    return page.evaluate(async src=>{const im=new Image();im.src='data:image/png;base64,'+src;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);
      const d=g.getImageData(0,0,c.width,c.height).data;let r=0,gr=0,b=0,n=0;for(let i=0;i<d.length;i+=4){r+=d[i];gr+=d[i+1];b+=d[i+2];n++;}return {r:Math.round(r/n),g:Math.round(gr/n),b:Math.round(b/n)};},png);};
  const ARC='#ff00ff',isArc=c=>c.r>170&&c.b>170&&c.g<110;   // 자홍 곡선 — 빨간 토큰(b 낮음) · 흰 번호(g 높음)와 갈린다
  // 판: 패스하는 선수(1) — 곡선 한가운데 밑의 상대(3) — 받는 선수(2), 로빙 하나(토큰에 묶임) + 땅볼 하나 + 묶이지 않은 로빙 하나
  const setup=()=>f.evaluate(ARC=>{
    try{stopAnim();}catch(_){}
    state.tool='move';sel=null;multiSel=[];
    const a={x:260,y:470},b={x:760,y:470},c=_lobCtrl(a,b),mid={x:a.x*.25+c.x*.5+b.x*.25,y:a.y*.25+c.y*.5+b.y*.25};
    state.players=[{id:1,team:'blue',num:'7',x:a.x,y:a.y},{id:2,team:'blue',num:'9',x:b.x,y:b.y},{id:3,team:'red',num:'',name:'',x:mid.x,y:mid.y},{id:4,team:'red',num:'',name:'',x:510,y:640}];
    state.equipment=[];
    state.drawings=[
      {type:'pass',color:ARC,lw:2,op:1,lob:true,pts:[a,b],tk:[1,2]},
      {type:'pass',color:ARC,lw:2,op:1,pts:[{x:330,y:640},{x:690,y:640}]},           // 땅볼 — 상대(4) 밑으로
      {type:'pass',color:ARC,lw:2,op:1,lob:true,pts:[{x:200,y:180},{x:520,y:180}]}];  // 묶이지 않은 로빙 — 끌기 시험
    renderTokens();renderDrawings();
    // 그려진 곡선 위의 실제 점(시작을 토큰 가장자리로 깎아 식의 점과 조금 다르다) — 상대(3)를 곡선 한가운데에
    const at=window.__arcAt=(i,k)=>{const g=document.getElementById('drawLayer').children[i],A=g.__psLobAir,root=(A&&A.__psLobOf===g)?A:g;
      const p=[...root.querySelectorAll('path')].find(p=>p.getAttribute('stroke')===ARC&&/ Q /.test(p.getAttribute('d')||''));const L=p.getTotalLength(),q=p.getPointAtLength(L*k);return {x:q.x,y:q.y};};
    const m=at(0,.5);state.players[2].x=m.x;state.players[2].y=m.y;renderTokens();void mid;
    return {mid:m,q20:at(0,.2),r:21*_tokScaleOf(state.players[2])};},ARC);
  const layers=()=>f.evaluate(()=>{
    const W=document.getElementById('tokenLayer').parentNode,kids=[...W.children].map(n=>n.id||n.tagName);
    const L=document.getElementById('lobFrontLayer'),dl=document.getElementById('drawLayer');
    const gs=[...dl.children];
    return {order:kids.filter(k=>/^(drawLayer|tokenLayer|lobFrontLayer|textFrontLayer)$/.test(k)),prevIsTok:!!L&&L.previousElementSibling===document.getElementById('tokenLayer'),
      airs:L?L.querySelectorAll(':scope>.lob-air').length:-1,airQ:L?[...L.querySelectorAll('.lob-air path')].some(p=>/ Q /.test(p.getAttribute('d')||'')):false,
      gN:gs.length,dN:state.drawings.length,inG:gs.map(g=>!!g.querySelector('.lob-air')),shadowsInG:gs.map(g=>g.querySelectorAll('.lob-shadow').length),
      hitInG:gs.map(g=>!!g.querySelector('path[pointer-events="stroke"]')),airPE:L?[...L.querySelectorAll('.lob-air')].every(a=>a.getAttribute('pointer-events')==='none'):false,
      fail:window.__psLobFront.fail?String(window.__psLobFront.fail):null};});

  step('render');
  const P=await setup();await page.waitForTimeout(250);
  let Ly=await layers();
  assert.deepEqual(Ly.order,['drawLayer','tokenLayer','lobFrontLayer','textFrontLayer'].filter(k=>Ly.order.includes(k)),'층 차례: 그림 → 토큰 → 로빙 곡선 → 앞 글 '+JSON.stringify(Ly.order));
  assert.ok(Ly.prevIsTok,'로빙 곡선 층은 tokenLayer 바로 위');
  assert.equal(Ly.airs,2,'로빙 둘의 곡선이 위 층에');
  assert.ok(Ly.airQ,'위 층의 곡선은 곡선(Q)');
  assert.ok(Ly.airPE,'위 층은 누르지 않는다(pointer-events none)');
  assert.equal(Ly.gN,Ly.dN,'그림 g 는 drawLayer 제자리 — 차례 = state.drawings');
  assert.deepEqual(Ly.inG,[false,false,false],'g 안에 남은 곡선 없음(땅볼은 처음부터 없음)');
  assert.deepEqual(Ly.shadowsInG,[2,0,2],'바닥 그림자는 g 에 — 토큰 아래');
  assert.deepEqual(Ly.hitInG,[true,true,true],'누르는 선은 g 에');
  assert.equal(Ly.fail,null);

  step('paint-over-token');
  const over=await pix(P.mid.x,P.mid.y);
  assert.ok(isArc(over),'곡선 밑 상대 선수 위에서 화면 색이 곡선 색: '+JSON.stringify(over));
  const ground=await pix(510,640);
  assert.ok(!isArc(ground),'땅볼 패스는 예전처럼 토큰 아래: '+JSON.stringify(ground));
  const start=await f.evaluate(()=>{const p=[...document.querySelectorAll('#lobFrontLayer .lob-air path')].find(p=>/ Q /.test(p.getAttribute('d')||'')&&p.getAttribute('stroke')!=='#ffd60a');const n=(p.getAttribute('d')||'').replace(/[A-Za-z]/g,' ').trim().split(/[\s,]+/).map(Number);return {x:n[0],y:n[1],r:21*_tokScaleOf(state.players[0])+3};});
  assert.ok(Math.abs(Math.hypot(start.x-260,start.y-470)-start.r)<0.1,'곡선은 패스하는 선수 가장자리에서 시작한다(토큰 위 번호를 덮지 않게): '+JSON.stringify(start));
  await page.screenshot({path:path.join(SHOTS,`lob-front-3391-${size}.png`)});

  if(!phone){
    step('token-under-arc-drag');
    const hit=await f.evaluate(({x,y})=>{const m=document.getElementById('drawLayer').getScreenCTM();const q=svg.createSVGPoint();q.x=x;q.y=y;const s=q.matrixTransform(m);const e=document.elementFromPoint(s.x,s.y);return {tok:!!(e&&e.closest('#tokenLayer')),air:!!(e&&e.closest('#lobFrontLayer'))};},P.mid);
    assert.deepEqual(hit,{tok:true,air:false},'곡선 밑 선수 자리를 누르면 선수가 잡힌다');
    const m0=await toPage(P.mid.x,P.mid.y);
    await page.mouse.move(m0.x,m0.y);await page.mouse.down();await page.mouse.move(m0.x+20,m0.y+30,{steps:4});await page.mouse.move(m0.x+40,m0.y+60,{steps:4});await page.mouse.up();
    await page.waitForTimeout(250);
    const moved=await f.evaluate(()=>({p:state.players.find(p=>p.id===3),d:state.drawings[0].pts}));
    assert.ok(Math.hypot(moved.p.x-P.mid.x,moved.p.y-P.mid.y)>20,'곡선 밑 선수가 끌려 옮겨졌다: '+JSON.stringify(moved.p));
    assert.deepEqual(moved.d,[{x:260,y:470},{x:760,y:470}],'로빙 자료는 그대로');

    step('select-arc');
    await f.evaluate(()=>{sel=null;multiSel=[];renderDrawings();});
    const q=await toPage(P.q20.x,P.q20.y);
    await page.mouse.click(q.x,q.y);await page.waitForTimeout(200);
    const picked=await f.evaluate(()=>({ok:!!sel&&sel.ref===state.drawings[0],glow:[...document.querySelectorAll('#lobFrontLayer .lob-air path')].some(p=>p.getAttribute('stroke')==='#ffd60a'),
      glowInG:!!document.querySelector('#drawLayer path[stroke="#ffd60a"]')}));
    assert.ok(picked.ok,'선수가 없는 곳의 곡선을 누르면 그 로빙이 골라진다');
    assert.ok(picked.glow&&!picked.glowInG,'선택 빛도 위 층');

    step('drag-follow');
    await f.evaluate(()=>{sel=null;multiSel=[];renderDrawings();});
    const mid2=await f.evaluate(()=>window.__arcAt(2,.5));
    const s0=await toPage(mid2.x,mid2.y);
    await page.mouse.move(s0.x,s0.y);await page.mouse.down();await page.mouse.move(s0.x+30,s0.y+40,{steps:5});
    await page.waitForTimeout(120);
    const live=await f.evaluate(()=>{const g=document.getElementById('drawLayer').children[2],a=g.__psLobAir;return {g:g.getAttribute('transform'),a:a&&a.getAttribute('transform'),inFront:!!a&&a.parentNode&&a.parentNode.id==='lobFrontLayer'};});
    await page.mouse.up();await page.waitForTimeout(200);
    assert.ok(live.g&&live.g===live.a&&live.inFront,'끄는 동안 위 층 곡선이 같은 transform 으로 따라온다: '+JSON.stringify(live));
    const after=await f.evaluate(()=>({pts:state.drawings[2].pts,stale:[...document.querySelectorAll('#lobFrontLayer>.lob-air')].filter(a=>!a.__psLobOf||!a.__psLobOf.isConnected).length,airs:document.querySelectorAll('#lobFrontLayer>.lob-air').length,tr:[...document.querySelectorAll('#lobFrontLayer>.lob-air')].map(a=>a.getAttribute('transform'))}));
    assert.ok(after.pts[0].x>200,'놓으면 로빙이 옮겨졌다: '+JSON.stringify(after.pts));
    assert.equal(after.stale,0,'옛 곡선이 남지 않는다');assert.equal(after.airs,2);
    assert.ok(after.tr.every(t=>!t),'놓은 뒤 다시 그린 곡선엔 transform 없음');

    step('drawing-lob');
    await f.evaluate(()=>{sel=null;multiSel=[];document.querySelector('#toolSeg [data-tool="pass"],[data-tool="pass"]').click();state.drawLob=true;});
    const p1=await toPage(320,330),p2=await toPage(680,300);
    await page.mouse.move(p1.x,p1.y);await page.mouse.down();await page.mouse.move(p2.x,p2.y,{steps:6});await page.waitForTimeout(120);
    const drawing=await f.evaluate(()=>({airs:document.querySelectorAll('#lobFrontLayer>.lob-air').length,inG:document.querySelectorAll('#drawLayer .lob-air').length,tmp:typeof _draw!=='undefined'&&_draw?{type:_draw.type,lob:_draw.lob}:null,gN:document.getElementById('drawLayer').children.length}));
    await page.mouse.up();await page.waitForTimeout(250);
    const drawn=await f.evaluate(()=>{const d=state.drawings[state.drawings.length-1];return {n:state.drawings.length,lob:d.lob,airs:document.querySelectorAll('#lobFrontLayer>.lob-air').length};});
    await f.evaluate(()=>{document.querySelector('#toolSeg [data-tool="move"],[data-tool="move"]').click();state.drawLob=false;});
    assert.ok(drawing.airs>=3&&drawing.inG===0,'그리는 중인 로빙도 위 층: '+JSON.stringify(drawing));
    assert.equal(drawn.n,4,'새 로빙 하나');assert.equal(drawn.lob,true);assert.equal(drawn.airs,3);
  }

  step('back-front');
  await setup();await page.waitForTimeout(200);
  await f.evaluate(()=>{zOrderItems([state.drawings[0]],false);renderDrawings();});
  await page.waitForTimeout(150);
  const back=await f.evaluate(()=>({front:state.drawings[0].front,airs:document.querySelectorAll('#lobFrontLayer>.lob-air').length,inG:!!document.getElementById('drawLayer').querySelector(':scope>g>path[stroke="#ff00ff"]')}));
  assert.equal(back.front,false,'«맨 뒤» = front:false');
  assert.equal(back.airs,1,'맨 뒤로 보낸 로빙은 위 층에서 빠진다');
  assert.ok(back.inG,'그 곡선은 g 안(토큰 아래)');
  const P2=await f.evaluate(()=>window.__arcAt(0,.5));
  const under=await pix(P2.x,P2.y);
  assert.ok(!isArc(under),'맨 뒤면 예전처럼 토큰이 곡선을 가린다: '+JSON.stringify(under));
  const snap=await f.evaluate(()=>{const s=captureSnap();loadSnap(JSON.parse(JSON.stringify(s)));renderTokens();renderDrawings();return {front:state.drawings[0].front,airs:document.querySelectorAll('#lobFrontLayer>.lob-air').length};});
  assert.deepEqual(snap,{front:false,airs:1},'저장 사본을 다시 열어도 맨 뒤 그대로');
  await f.evaluate(()=>{zOrderItems([state.drawings[state.drawings.findIndex(d=>d.front===false)]],true);renderDrawings();});
  await page.waitForTimeout(150);
  const fr=await f.evaluate(()=>({front:state.drawings.find(d=>d.lob&&d.tk)?.front,airs:document.querySelectorAll('#lobFrontLayer>.lob-air').length}));
  assert.deepEqual(fr,{front:undefined,airs:2},'«맨 앞»은 다시 토큰 위');

  step('export');
  await setup();await page.waitForTimeout(200);
  const ex=await f.evaluate(()=>{const x=boardImageXML().xml,t=boardThumbSVG();
    const ord=s=>{const i=s.search(/id="tokenLayer[^"]*"/),j=s.search(/id="lobFrontLayer[^"]*"/);return {tok:i,lob:j};};
    return {xml:ord(x),xmlQ:/id="lobFrontLayer[^"]*"[^]*?class="lob-air"/.test(x),th:ord(t)};});
  assert.ok(ex.xml.tok>0&&ex.xml.lob>ex.xml.tok&&ex.xmlQ,'내보내기 그림: 로빙 곡선 층이 토큰 뒤(위) '+JSON.stringify(ex));
  assert.ok(ex.th.tok>0&&ex.th.lob>ex.th.tok,'썸네일도 '+JSON.stringify(ex.th));

  const bad=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text||''));
  assert.deepEqual(bad,[],'페이지 오류 없음');
  console.log(JSON.stringify({engine:SIZES[size].engine,size,passed:true,over,ground}));
}catch(e){console.error('board-lob-front-3391 '+size+' failed at '+cur);throw e;}
finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
