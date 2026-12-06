/* 3.411 — 게임모델 «한 장에서 고르기»의 답마다 장면(studio/gamemodel-scenes.js): 답을 고르면 그 단계에 신호 · 왜 · 성공 기준 · 작전판이 같이 붙고,
   다시 고르면 그 답이 넣은 것만 걷힌다. 직접 붙인 작전판 · 고친 신호는 남는다. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const S=require('../studio/gamemodel-sheet.js'),G=require('../studio/gamemodel-scenes.js');
const R=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const LIB=[{k:'ao',nm:'공격 조직',tag:'IN POSSESSION',ph:['빌드업','전진 · 전개','침투 · 마무리']},{k:'do',nm:'수비 조직',tag:'OUT OF POSSESSION',ph:['전방 압박','미드 블록','로우 블록']},{k:'dt',nm:'공격 → 수비 전환',tag:'TRANSITION −',ph:['즉시 반응 (역압박)','후퇴 · 재정비']},{k:'at',nm:'수비 → 공격 전환',tag:'TRANSITION +',ph:['빠른 역습','점유 안정화']}];
const deps=()=>({lib:LIB,cat:{ao:'ao',do:'do',dt:'dt',at:'at'},newPh:n=>({id:'p'+n,name:n,principles:[''],snap:null}),scenes:G});
const mom=(m,k)=>m.moments.find(x=>x.key===k);

test('every answer of the sheet has a scene: eleven of ours, eleven of theirs, a ball, a trigger, a why and a success line',()=>{
  S.Q.forEach(q=>q.opts.forEach(o=>{
    const key=q.k+':'+o.id,s=G.S[key]; assert.ok(s,key);
    assert.equal(Object.keys(s.us).length,11,key); assert.equal(s.op.length,11,key); assert.equal(s.ball.length,2);
    ['tr','why','ok'].forEach(f=>assert.ok(String(s[f]).trim().length>5,key+' '+f));
    Object.values(s.us).concat(s.op).forEach(p=>{ assert.ok(p[0]>=0&&p[0]<=105&&p[1]>=0&&p[1]<=68,key+' 운동장 안'); });
  }));
  assert.equal(Object.keys(G.S).length,10);
});

test('snap is a board the big board opens: world coordinates, blue numbered 4-3-3, red opponents, arrows and zones',()=>{
  const s=G.snap('dt:press');
  assert.equal(s.players.length,22); assert.equal(s.players.filter(p=>p.team==='blue').length,11);
  assert.deepEqual(s.players.filter(p=>p.team==='blue').map(p=>p.num).sort((a,b)=>a-b),['1','2','3','4','5','6','7','8','9','10','11']);
  assert.equal(new Set(s.players.map(p=>p.id)).size,22);
  s.players.forEach(p=>assert.ok(p.x>=30&&p.x<=1080&&p.y>=30&&p.y<=710));
  assert.equal(s.pitchSpec,'fifa'); assert.equal(s.orientation,'h'); assert.equal(s.tokV,2);
  assert.ok(s.drawings.some(d=>d.type==='ellipse')); assert.ok(s.drawings.filter(d=>d.type==='run').length>=3);
  assert.deepEqual(s.ball,{x:720,y:445});
  assert.equal(G.snap('nope'),null);
});

test('thumb stays inside the fast path of PSSafe.svg — allowed tags, double-quoted attributes, no addresses',()=>{
  const t=G.thumb('ao:short');
  assert.match(t,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 1110 740"/);
  const tags=new Set([...t.matchAll(/<([a-z]+)/g)].map(m=>m[1]));
  [...tags].forEach(x=>assert.ok(['svg','rect','g','line','circle','ellipse','polygon','text'].includes(x),x));
  assert.ok(!/href|url\(|style=|on[a-z]+=|'/.test(t.replace('xmlns="http://www.w3.org/2000/svg"','')));
  assert.equal((t.match(/<text /g)||[]).length,11,'우리 열한 명의 번호');
  assert.ok(t.length<12000,'가벼운 그림 '+t.length);
  assert.equal(G.thumb('nope'),'');
});

test('picking an answer dresses its phase: principle with why · ok, one trigger, a board — and the sheet still reads the text',()=>{
  const m={moments:[]};
  S.setPick(m,'dt','press',deps());
  const ph=mom(m,'dt').phases[0];
  assert.deepEqual(ph.principles[0],{t:'잃은 자리에서 5초 동안 가까운 셋이 달려듭니다',why:G.S['dt:press'].why,ok:G.S['dt:press'].ok});
  assert.deepEqual(ph.triggers,[{text:'공을 잃은 바로 그 순간',on:true,by:'dt:press'}]);
  assert.equal(ph.snap.by,'dt:press'); assert.equal(ph.snap.snap.players.length,22); assert.ok(ph.snap.thumb.startsWith('<svg'));
  assert.deepEqual(S.rows(mom(m,'dt')).map(r=>r.t),['잃은 자리에서 5초 동안 가까운 셋이 달려듭니다']);
  S.setPick(m,'do','low',deps());
  assert.equal(mom(m,'do').phases[2].snap.by,'do:low','고른 답의 단계(로우 블록)에');
  assert.equal(mom(m,'do').phases[0].snap,null);
});

test('picking again removes only what the old answer put: its line, its untouched trigger, its board',()=>{
  const m={moments:[]};
  S.setPick(m,'dt','press',deps());
  const p0=mom(m,'dt').phases[0];
  p0.triggers.push({text:'내가 적은 신호',on:true});
  S.addLine(m,'dt','직접 쓴 원칙',deps());
  S.setPick(m,'dt','drop',deps());
  assert.deepEqual(p0.triggers,[{text:'내가 적은 신호',on:true}]);
  assert.equal(p0.snap,null);
  assert.deepEqual(p0.principles.map(S.txt).filter(Boolean),['직접 쓴 원칙']);
  const p1=mom(m,'dt').phases[1];
  assert.equal(p1.snap.by,'dt:drop'); assert.equal(S.txt(p1.principles[0]),'공 뒤로 빠르게 내려와 줄을 맞춥니다');
});

test('what the coach attached or edited stays: own board is not replaced, an edited trigger is not removed, written why is kept',()=>{
  const m={moments:[]};
  S.setPick(m,'ao','short',deps());
  const ph=mom(m,'ao').phases[0];
  ph.snap={thumb:'<svg/>',snap:{mine:1}};                 /* 코치가 작전판을 다시 붙임 */
  ph.triggers[0].text='상대 9번이 뛰어나올 때';             /* 신호를 고침 */
  S.setPick(m,'ao','wide',deps());
  assert.deepEqual(ph.snap,{thumb:'<svg/>',snap:{mine:1}});
  assert.equal(ph.triggers[0].text,'상대 9번이 뛰어나올 때');
  assert.equal(ph.triggers.length,2,'새 답의 신호가 더해진다');
  const m2={moments:[]}; S.setPick(m2,'at','fast',deps());
  const q=mom(m2,'at').phases[0]; q.principles[0].why='우리 팀 말';
  S.setPick(m2,'at','fast',deps());
  assert.equal(q.principles[0].why,'우리 팀 말'); assert.equal(q.triggers.length,1,'같은 답을 다시 눌러도 겹치지 않는다');
});

test('an answer picked before this build gets its scene when the same answer is pressed again; without the module nothing changes',()=>{
  const old={moments:[]}, d0=deps(); delete d0.scenes;
  S.setPick(old,'do','mid',d0);
  const ph=mom(old,'do').phases[1];
  assert.equal(ph.principles[0],'가운데를 좁혀 공을 밖으로 내보냅니다'); assert.equal(ph.snap,null); assert.equal(ph.triggers,undefined);
  S.setPick(old,'do','mid',deps());
  assert.equal(ph.principles[0].ok,'가운데로 들어오는 패스가 없다'); assert.equal(ph.snap.by,'do:mid');
});

test('wiring: scenes before the sheet, in the service worker, one version, the export draws the three boxes',()=>{
  const gm=R('studio/gamemodel.html'),sw=R('sw.js'),js=R('studio/gamemodel-sheet.js');
  assert.ok(gm.includes('<script src="gamemodel-scenes.js"></script><script src="gamemodel-sheet.js"></script>'));
  assert.ok(sw.includes("'/studio/gamemodel-scenes.js'"));
  assert.match(js,/scenes:w\.PSGmScenes\|\|null/);
  assert.match(gm,/boxes\.push\(\['언제',trg\.join\(' · '\)\]\)/); assert.match(gm,/\['이러면 성공',det\.ok\]/);
  assert.ok(R('studio/release-notes.js').includes('v3.411'));
});
