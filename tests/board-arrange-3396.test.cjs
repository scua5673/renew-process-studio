// 3.396 — 배치 줄(사용자 12/2 «구역을 그리고 그 위 장비를 세우고 · 장비 간격이나 구역의 정가운데 · 다중 선택했을 때 한번에 돌릴 수 있게»).
// 순수 셈: 구역 둘레 자리 · 가장 덜 움직이는 짝 · 간격 맞추기 · 품은 구역 찾기. 화면은 tests/browser/board-arrange-3396.mjs
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const A=require('../studio/board-arrange.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const rect=(x0,y0,x1,y1,type)=>({type:type||'rect',pts:[{x:x0,y:y0},{x:x1,y:y1}]});
const key=p=>p.x+','+p.y;

test('구역 — 사각형 · 점선 사각형 · 선 사각형 · 원형만, 뒤집어 그린 것도 같은 상자',()=>{
  for(const t of ['rect','rectdash','rectline','ellipse'])assert.equal(A.isZone(rect(0,0,10,10,t)),true,t);
  for(const t of ['line','pass','poly','text'])assert.equal(A.isZone(rect(0,0,10,10,t)),false,t);
  assert.equal(A.isZone({type:'rect',pts:[{x:0,y:0}]}),false);
  const b=A.bbox(rect(720,500,300,200));
  assert.deepEqual([b.x0,b.y0,b.x1,b.y1,b.cx,b.cy,b.w,b.h],[300,200,720,500,510,350,420,300]);
});

test('둘레 자리 — 사각형은 네 모서리를 꼭 쓰고 남은 수는 변 길이에 맞춰',()=>{
  const b=A.bbox(rect(300,200,720,500));
  assert.deepEqual(A.ringPlan(b,4).map(key),['300,200','720,200','720,500','300,500']);
  const eight=A.ringPlan(b,8).map(key).sort();
  assert.deepEqual(eight,['300,200','300,350','300,500','510,200','510,500','720,200','720,350','720,500'].sort(),'모서리 넷 + 변 가운데 넷');
  const six=A.ringPlan(b,6).map(key);
  assert.ok(six.includes('510,200')&&six.includes('510,500'),'여섯이면 긴 변 가운데에 하나씩: '+six);
  const five=A.ringPlan(b,5);assert.equal(five.length,5);assert.equal(five.filter(p=>p.y===200).length,3,'홀수 하나는 위 변');
  for(const n of [1,2,3,7,12,20]){const r=A.ringPlan(b,n);assert.equal(r.length,n);assert.equal(new Set(r.map(key)).size,n,'겹치는 자리 없음 '+n);
    assert.ok(r.every(p=>(Math.abs(p.x-300)<1e-9||Math.abs(p.x-720)<1e-9||Math.abs(p.y-200)<1e-9||Math.abs(p.y-500)<1e-9)&&A.inside(b,p,1e-6)),'모두 테두리 위 '+n);}
  assert.deepEqual(A.ringPlan(b,0),[]);
});

test('둘레 자리 — 정사각형 12개는 변마다 같은 수 · 원형은 맨 위부터 각도를 고르게',()=>{
  const sq=A.ringPlan(A.bbox(rect(0,0,90,90)),12);
  for(const side of [p=>p.y===0,p=>p.y===90,p=>p.x===0,p=>p.x===90])assert.equal(sq.filter(side).length,4);
  const c=A.ringPlan(A.bbox(rect(0,0,200,100,'ellipse')),4).map(p=>[Math.round(p.x),Math.round(p.y)]);
  assert.deepEqual(c,[[100,0],[200,50],[100,100],[0,50]]);
});

test('짝짓기 — 가까운 자리로, 한 자리에 하나씩',()=>{
  const pts=[{x:9,y:9},{x:0,y:1},{x:10,y:0}],t=[{x:0,y:0},{x:10,y:0},{x:10,y:10}];
  assert.deepEqual(A.assign(pts,t).map(key),['10,10','0,0','10,0']);
  const same=A.assign([{x:0,y:0},{x:0,y:0}],[{x:1,y:0},{x:5,y:0}]);assert.equal(new Set(same.map(key)).size,2);
});

test('간격 — 긴 쪽 방향으로 차례 그대로 · 가운데를 지키고 · 다른 쪽 좌표는 그대로',()=>{
  const pts=[{x:300,y:10},{x:100,y:12},{x:180,y:11}];
  assert.deepEqual(A.spread(pts),{axis:'x',gap:100});
  const out=A.gapPlan(pts,50);
  assert.deepEqual(out,[{x:250,y:10},{x:150,y:12},{x:200,y:11}]);
  const col=A.gapPlan([{x:5,y:0},{x:5,y:30}],20);assert.deepEqual(col,[{x:5,y:5},{x:5,y:25}]);
  assert.deepEqual(A.gapPlan([{x:1,y:1}],20),[]);assert.deepEqual(A.gapPlan(pts,0),[]);
});

test('간격 단추 — 0.5m 칸으로, 칸 위에 있으면 한 칸 · 사이에 있으면 가까운 칸',()=>{
  assert.equal(A.stepGap(10,1),10.5);assert.equal(A.stepGap(10,-1),9.5);
  assert.equal(A.stepGap(9.8,1),10);assert.equal(A.stepGap(9.8,-1),9.5);
  assert.equal(A.stepGap(0.5,-1),0.5,'0.5m 아래로는 안 간다');assert.equal(A.stepGap(60,1),60);
});

test('품은 구역 — 고른 것을 모두 품은 가장 작은 구역 · 테두리에 걸친 것도 · 하나라도 밖이면 없음',()=>{
  const big=rect(0,0,1000,600),small=rect(300,200,720,500,'rectdash'),ring=rect(400,250,600,450,'ellipse'),line={type:'line',pts:[{x:0,y:0},{x:900,y:500}]};
  const ds=[line,big,small,ring];
  assert.equal(A.zoneOf(ds,[{x:310,y:210},{x:700,y:480}]),small);
  assert.equal(A.zoneOf(ds,[{x:300,y:200},{x:725,y:505}]),small,'테두리 · 조금 밖');
  assert.equal(A.zoneOf(ds,[{x:500,y:350}]),ring);
  assert.equal(A.zoneOf(ds,[{x:402,y:252}]),small,'원형의 모서리 쪽은 원 밖');
  assert.equal(A.zoneOf(ds,[{x:310,y:210},{x:900,y:100}]),big);
  assert.equal(A.zoneOf([small],[{x:10,y:10}]),null);assert.equal(A.zoneOf(ds,[]),null);
});

test('배선 — 작전판이 싣고 · 캐시 목록에 있고 · 원래 길(alignMulti · rotateSel · pushUndo · boardSaveLive)로 · 저장 칸 없음',()=>{
  const src=read('studio/board-arrange.js'),board=read('studio/board.html'),sw=read('sw.js');
  assert.equal(board.split('<script src="board-arrange.js"></script>').length,2);
  assert.ok(sw.includes("'/studio/board-arrange.js'"));
  for(const s of ['win.alignMulti(','win.rotateSel(','win.pushUndo()','win.boardSaveLive()','win.autoSaveAnimFrame()'])assert.ok(src.includes(s),s);
  assert.ok(!/localStorage|sessionStorage|indexedDB/.test(src),'기기에 적는 것 없음');
  assert.ok(!/catch\s*\(\s*\w*\s*\)\s*\{\s*\}/.test(src),'빈 catch 없음');
  assert.ok(/meet-mode/.test(src)&&/psPhoneBoardReadOnly/.test(src)&&/__vaultReadOnly/.test(src),'보기 전용 · 미팅 · 폰에서는 안 뜬다');
});
