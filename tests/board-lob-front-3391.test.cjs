// 3.391 — 로빙 곡선은 토큰 위로(제보 2c7a6efe «로빙패스는 화살표가 토큰보다 앞에 그려져야»).
// board.html drawingEl 이 로빙(d.front!==false)의 곡선 · 머리 · 선택 빛을 g.lob-air 로 묶고, board-shape-menu.js lobFront 가
// 그 묶음만 #lobFrontLayer(tokenLayer 바로 위)로 옮긴다 — 그림 g(누르는 선 · 그림자 · 손잡이)는 drawLayer 제자리.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const M=require('../studio/board-shape-menu.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');

// 가짜 DOM — lobFront 가 쓰는 것만
function fakeDoc(){
  const all=[];
  class El{
    constructor(tag){this.tagName=tag;this.attrs={};this.childNodes=[];this.parentNode=null;this.style={display:'',visibility:''};const self=this;this.classList={contains:c=>(self.attrs['class']||'').split(/\s+/).includes(c)};all.push(this);}
    get id(){return this.attrs.id||'';}
    get children(){return this.childNodes;}
    get firstElementChild(){return this.childNodes[0]||null;}
    sib(k){const p=this.parentNode;if(!p)return null;const i=p.childNodes.indexOf(this);return p.childNodes[i+k]||null;}
    get nextElementSibling(){return this.sib(1);}
    get previousElementSibling(){return this.sib(-1);}
    get nextSibling(){return this.sib(1);}
    get isConnected(){let n=this;while(n.parentNode)n=n.parentNode;return n===doc.root;}
    setAttribute(k,v){this.attrs[k]=String(v);doc.writes++;}
    getAttribute(k){return Object.prototype.hasOwnProperty.call(this.attrs,k)?this.attrs[k]:null;}
    hasAttribute(k){return Object.prototype.hasOwnProperty.call(this.attrs,k);}
    removeAttribute(k){delete this.attrs[k];doc.writes++;}
    detach(){if(this.parentNode){const a=this.parentNode.childNodes;a.splice(a.indexOf(this),1);this.parentNode=null;}}
    insertBefore(n,ref){n.detach();const a=this.childNodes,i=ref?a.indexOf(ref):-1;if(i<0)a.push(n);else a.splice(i,0,n);n.parentNode=this;doc.moves++;return n;}
    appendChild(n){return this.insertBefore(n,null);}
    removeChild(n){n.detach();doc.moves++;return n;}
  }
  const doc={moves:0,writes:0,El,
    createElementNS:(ns,tag)=>new El(tag),
    getElementById:id=>{const walk=n=>{if(n.id===id)return n;for(const c of n.childNodes){const r=walk(c);if(r)return r;}return null;};return walk(doc.root);}};
  doc.root=new El('svg');
  const world=new El('g');world.setAttribute('id','world');doc.root.appendChild(world);
  const dl=new El('g');dl.setAttribute('id','drawLayer');world.appendChild(dl);
  const tl=new El('g');tl.setAttribute('id','tokenLayer');world.appendChild(tl);
  doc.world=world;doc.dl=dl;doc.tl=tl;
  return doc;
}
// 그림 g 하나 — lob 이면 g.lob-air(곡선) 를 품는다(drawingEl 의 모양)
function drawing(doc,lob,name){
  const g=new doc.El('g');g.name=name;
  const sh=new doc.El('line');sh.setAttribute('class','lob-shadow');g.appendChild(sh);
  if(lob){const a=new doc.El('g');a.setAttribute('class','lob-air');a.setAttribute('pointer-events','none');a.name=name+':air';a.appendChild(new doc.El('path'));g.appendChild(a);}
  const hit=new doc.El('path');hit.setAttribute('pointer-events','stroke');g.appendChild(hit);
  return g;
}
const win=doc=>({document:doc});   // MutationObserver 없음 — 동기 길만 본다

test('lobFront — 곡선만 tokenLayer 바로 위 층으로 옮기고, 그림 g 는 제자리',()=>{
  const doc=fakeDoc(),L=M.lobFront(win(doc));
  const g1=drawing(doc,true,'a'),g2=drawing(doc,false,'b'),g3=drawing(doc,true,'c');
  [g1,g2,g3].forEach(g=>doc.dl.appendChild(g));
  L.sync();
  const layer=doc.getElementById('lobFrontLayer');
  assert.ok(layer,'층이 생긴다');
  assert.equal(layer.previousElementSibling,doc.tl,'tokenLayer 바로 위');
  assert.equal(layer.getAttribute('pointer-events'),'none');
  assert.deepEqual(layer.children.map(a=>a.name),['a:air','c:air'],'그림 차례대로');
  assert.deepEqual(doc.dl.children.map(g=>g.name),['a','b','c'],'drawLayer 자식 = 그림 차례 그대로');
  assert.ok(doc.dl.children.every(g=>!g.children.some(c=>c.classList.contains('lob-air'))),'g 안에 곡선이 남지 않는다');
  assert.ok(g1.children.some(c=>c.classList.contains('lob-shadow'))&&g1.children.some(c=>c.getAttribute('pointer-events')==='stroke'),'그림자 · 누르는 선은 g 에');
  const before=doc.moves;L.sync();assert.equal(doc.moves,before,'두 번째 sync 는 아무것도 옮기지 않는다');
});

test('lobFront — 다시 그린 그림의 옛 곡선은 걷고, 새 곡선을 그림 차례에 맞춰 넣는다',()=>{
  const doc=fakeDoc(),L=M.lobFront(win(doc));
  const g1=drawing(doc,true,'a'),g2=drawing(doc,true,'b');doc.dl.appendChild(g1);doc.dl.appendChild(g2);L.sync();
  const fresh=drawing(doc,true,'a2');doc.dl.insertBefore(fresh,g1);doc.dl.removeChild(g1);   // redrawOne 처럼 제자리 바꿔 끼우기
  L.sync();
  const layer=doc.getElementById('lobFrontLayer');
  assert.deepEqual(layer.children.map(a=>a.name),['a2:air','b:air'],'옛 곡선은 사라지고 새 곡선이 첫 자리');
  doc.dl.removeChild(g2);L.sync();
  assert.deepEqual(layer.children.map(a=>a.name),['a2:air'],'지운 그림의 곡선도 걷힌다');
  while(doc.dl.children.length)doc.dl.removeChild(doc.dl.children[0]);L.sync();   // renderDrawings 가 다 비울 때
  assert.equal(layer.children.length,0);
});

test('lobFront — 그림 g 의 transform · 투명도 · 숨김을 따라간다',()=>{
  const doc=fakeDoc(),L=M.lobFront(win(doc));
  const g=drawing(doc,true,'a');g.setAttribute('opacity','0.4');doc.dl.appendChild(g);L.sync();
  const air=doc.getElementById('lobFrontLayer').children[0];
  assert.equal(air.getAttribute('opacity'),'0.4','op · 장면 사이 _fade');
  g.setAttribute('transform','translate(12,-5)');g.style.display='none';L.sync();
  assert.equal(air.getAttribute('transform'),'translate(12,-5)','끄는 동안');
  assert.equal(air.style.display,'none');
  g.removeAttribute('transform');g.removeAttribute('opacity');g.style.display='';L.sync();
  assert.equal(air.hasAttribute('transform'),false);assert.equal(air.hasAttribute('opacity'),false);assert.equal(air.style.display,'');
});

test('lobFront.place — tokenLayer 를 맨 뒤로 보내도(renderTokens · renderDrawings) 층은 그 바로 위로 따라간다',()=>{
  const doc=fakeDoc(),L=M.lobFront(win(doc));L.sync();
  const front=new doc.El('g');front.setAttribute('id','textFrontLayer');doc.world.appendChild(front);
  doc.world.appendChild(doc.tl);   // 본문이 tokenLayer 를 맨 뒤로
  assert.notEqual(doc.getElementById('lobFrontLayer').previousElementSibling,doc.tl);
  L.place();
  const ids=doc.world.children.map(n=>n.id);
  assert.deepEqual(ids.slice(-2),['tokenLayer','lobFrontLayer'],'tokenLayer 바로 위: '+ids);
  doc.world.appendChild(front);L.place();   // 앞 글 층(board-text-polish raise)은 그 위
  assert.deepEqual(doc.world.children.map(n=>n.id).slice(-3),['tokenLayer','lobFrontLayer','textFrontLayer']);
});

test('lobFront — 판이 없으면(부팅 전 · 다른 화면) 조용히 넘어간다',()=>{
  const doc={getElementById:()=>null,createElementNS:()=>{throw new Error('만들면 안 된다');}};
  const L=M.lobFront({document:doc});
  assert.equal(L.place(),null);assert.doesNotThrow(()=>L.sync());assert.equal(L.fail,null);
});

test('board.html — 로빙 곡선 · 머리 · 선택 빛만 lob-air 에, 시작도 토큰 가장자리에, «맨 뒤»는 front:false',()=>{
  const h=read('studio/board.html');
  assert.ok(h.includes('const _lob=(type==="pass"&&!!d.lob),_lf=_lob&&d.front!==false;'),'로빙은 기본이 토큰 위');
  assert.ok(h.includes('const b=_tp(1,b0,cpt||a0),a=(d.head2||_lf)?_tp(0,a0,cpt||b0):a0;'),'토큰 위 로빙은 시작도 가장자리에서');
  assert.ok(h.includes('G=_lf?el("g",{"class":"lob-air","pointer-events":"none"}):g;'),'묶음은 누르지 않는다');
  assert.ok(h.includes('if(isSel)G.appendChild(el("path",{d:_pd,fill:"none",stroke:"#ffd60a"'),'선택 빛');
  assert.ok(h.includes('      G.appendChild(el("path",at));}'),'곡선');
  assert.ok(h.includes('_drawHeadAt(G,_hd,b,_tan,C,LW);')&&h.includes('if(d.head2)_drawHeadAt(G,_hd,a,cpt||b,C,LW);'),'머리');
  const i=h.indexOf('if(G!==g)g.appendChild(G);'),j=h.indexOf('"stroke-width":22,opacity:"0","pointer-events":"stroke"',i);
  assert.ok(i>0&&j>i&&j-i<200,'묶음은 누르는 선 바로 앞에 붙는다');
  assert.ok(/if\(_lob\)\{ g\.appendChild\(el\("line",\{[^}]*"class":"lob-shadow"/.test(h),'바닥 그림자는 g 에(토큰 아래)');
  assert.ok(h.includes('else if(o.lob){if(front)delete o.front;else o.front=false;}'),'«맨 앞 · 맨 뒤»');
});

test('board-shape-menu.js — 다 그린 뒤 옮기고 층 자리를 _rotHandleOnTop 에서, 빈 catch 없이',()=>{
  const s=read('studio/board-shape-menu.js');
  assert.ok(s.includes("['renderDrawings', 'redrawOne'].forEach(function (fn)"),'renderDrawings · redrawOne 뒤');
  assert.ok(s.includes('win._rotHandleOnTop = function () { try { lob.place(); }'),'tokenLayer 를 맨 뒤로 보낸 직후');
  assert.ok(s.includes("mo.observe(dl, { childList: true, subtree: true, attributes: true, attributeFilter: ['transform', 'opacity', 'style'] })"),'그리는 중 · 끄는 중은 지켜보기');
  const seg=s.slice(s.indexOf('function lobFront(win)'),s.indexOf('function esc(s)'));
  assert.ok(!/catch\s*\(\w+\)\s*\{\s*\}/.test(seg),'lobFront 에 빈 catch 없음');
});
