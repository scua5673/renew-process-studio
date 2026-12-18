import assert from 'node:assert/strict';
import path from 'node:path';
import {startFixture,openApp,SHOTS,SIZES,A} from '../fixtures/team-app.mjs';
// 3.398 — 커뮤니티 «감독» 칸(«내가 감독이라면»): 경기 주제 · 한 팀의 감독이 되어 미팅을 만들어 올린다.
// 합성 팀 fixture 에서만 돈다(경기 · 팀 명단 · 글은 아래 route 가 흉내 낸다). 선수 이름은 모두 가상.
SIZES.phonec={engine:'chromium',ctx:{viewport:{width:375,height:812},deviceScaleFactor:2,isMobile:true,hasTouch:true}};
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
const OTHER='22222222-2222-4222-8222-222222222222';
const roster=(tag,n)=>Array.from({length:n},(_,i)=>({no:String(i+1),name:`${tag}선수${i+1}`,pos:i===0?'GK':i<5?'DF':i<8?'MF':i<11?'FW':i===11?'GK':'MF'}));
const TEAMS=[{id:'Tblue001',name:'가상 블루',color:'#1d3f8f',players:roster('블루',16)},{id:'Tred0001',name:'가상 레드',color:'#b3122e',players:roster('레드',14)},{id:'Twhite01',name:'가상 화이트',color:'#f2f2f2',players:[]}];
const DAY=864e5,iso=d=>new Date(Date.now()+d).toISOString();
const MATCHES=[{id:'Gopen001',cat:'big',home:'Tblue001',away:'Tred0001',kickoff:iso(2*DAY),hidden:false},{id:'Gopen002',cat:'k',home:'Tred0001',away:'Twhite01',kickoff:iso(5*DAY),hidden:false},
  {id:'Gpast001',cat:'a',home:'Tblue001',away:'Twhite01',kickoff:iso(-3*DAY),hidden:false},{id:'Ghide001',cat:'a',home:'Tred0001',away:'Tblue001',kickoff:iso(4*DAY),hidden:true}];
const snap=s=>({pitchSpec:'fifa',players:[{id:101,team:'blue',num:'9',pos:'ST',name:'블루선수9',x:400+s*40,y:300},{id:102,team:'red',num:'4',pos:'LCB',name:'<b>레드선수4</b>',x:520,y:330+s*12}],equipment:[],drawings:[],
  ball:{x:410+s*30,y:310,scale:.62},lines:true,gridType:'grid15',tokenScale:.6,label:'num',tokShape:'circle',orientation:'h',area:'full',pitchView:'full',pitchN:1,tokV:2});
const THUMB='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 60"><rect width="90" height="60" fill="#16233f"/><circle cx="40" cy="30" r="6" fill="#b3122e"/></svg>';
const MEET={type:'meeting',name:'남의 미팅',slides:[{title:'하이블록',points:['바깥으로 몬다'],snap:snap(0),thumb:''},{title:'침투',points:[],snap:snap(1),thumb:''}],snap:snap(0),mgr:{m:'Gopen001',s:'a',t:'가상 레드',o:'가상 블루'}};
const ROW={id:'Mseed001',owner:OTHER,owner_name:'coach_x',title:'바깥으로 몰아서 뺏는다<img src=x onerror="window.__xss=1">',summary:'측면에서 뺏고 뒷공간으로',cat:'manager',age:'',players:'',thumb:THUMB,views:5,copies:2,likes:7,created_at:'2026-12-01T01:00:00Z'};
const fx=await startFixture(),browsers={};
try{
  const {page,context,logs}=await openApp(fx,size,{browsers});
  const store=new Map([[ROW.id,{...ROW,item:MEET}]]),writes=[],teams=TEAMS.map(t=>({...t})),matches=MATCHES.map(m=>({...m}));let isAdmin=false,handle=null;
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
  const J=(route,b,st=200)=>route.fulfill({status:st,contentType:'application/json',headers:cors,body:JSON.stringify(b)});
  const rest=(name,rows)=>context.route(`**/rest/v1/${name}**`,route=>{const r=route.request(),u=new URL(r.url()),m=r.method();
    if(m==='OPTIONS')return route.fulfill({status:204,headers:cors,body:''});
    const id=(u.searchParams.get('id')||'').replace(/^eq\./,'');
    if(m==='GET')return J(route,isAdmin?rows:rows.filter(x=>!x.hidden));
    const body=r.postData()?JSON.parse(r.postData()):null;writes.push({t:name,m,id:id||(body&&body.id),body});
    if(!isAdmin)return J(route,{message:'denied'},403);
    if(m==='POST')rows.push(body);else if(m==='PATCH')Object.assign(rows.find(x=>x.id===id)||{},body);else if(m==='DELETE'){const i=rows.findIndex(x=>x.id===id);if(i>=0)rows.splice(i,1);}
    return J(route,[],m==='POST'?201:204);});
  await rest('ps_mgr_teams',teams);await rest('ps_mgr_matches',matches);
  await context.route('**/rest/v1/rpc/ps_mgr_admin**',route=>route.request().method()==='OPTIONS'?route.fulfill({status:204,headers:cors,body:''}):J(route,isAdmin));
  await context.route('**/rest/v1/rpc/ps_comm_view**',route=>route.fulfill({status:204,headers:cors,body:''}));
  await context.route('**/rest/v1/ps_handles**',route=>{const r=route.request();if(r.method()==='OPTIONS')return route.fulfill({status:204,headers:cors,body:''});
    if(r.method()==='GET')return J(route,handle?[{handle}]:[]);handle=JSON.parse(r.postData()).handle;writes.push({t:'ps_handles',m:'POST',body:{handle}});return J(route,[],201);});
  await context.route('**/rest/v1/ps_community**',route=>{const r=route.request(),u=new URL(r.url()),m=r.method(),q=u.searchParams;
    if(m==='OPTIONS')return route.fulfill({status:204,headers:cors,body:''});
    const id=(q.get('id')||'').replace(/^eq\./,'');
    if(m==='GET'){
      if(id)return J(route,store.has(id)?[store.get(id)]:[]);
      if(q.get('cat')!=='eq.manager')return J(route,[]);   // 코치 자료 · 전술노트 · 칼럼
      const mid=(q.get('item->mgr->>m')||'').replace(/^eq\./,'');
      return J(route,[...store.values()].filter(x=>x.item.mgr.m===mid).map(({item,...meta})=>({...meta,mgr:item.mgr})));
    }
    const body=r.postData()?JSON.parse(r.postData()):null;writes.push({t:'ps_community',m,id:id||(body&&body.id),body});
    if(m==='POST'){store.set(body.id,{...body,views:0,copies:0,likes:0,created_at:new Date().toISOString()});return J(route,[],201);}
    if(m==='PATCH'){store.set(id,{...store.get(id),...body});return J(route,[],204);}
    if(m==='DELETE'){store.delete(id);return J(route,[],204);}
    return route.fallback();});
  await page.waitForTimeout(2500);
  await page.evaluate(()=>window.__psShowApp('community'));
  const c=await (await page.waitForSelector('#fComm')).contentFrame();
  await c.waitForSelector('#prSeg');
  const shot=n=>page.screenshot({path:path.join(SHOTS,`community-manager-${engine}-${size}-${n}.png`)});
  const st=()=>c.evaluate(()=>PSCommunityManager.tab.state());
  const toast=()=>c.evaluate(()=>document.getElementById('toast').textContent);

  // 1) 칸 · 경기 목록 — 열린 경기가 킥오프 차례로, 숨긴 경기는 안 보인다. 고른 경기의 미팅만
  assert.deepEqual(await c.evaluate(()=>[...document.querySelectorAll('#prSeg button')].map(b=>b.dataset.prTab)),['coach','proc','podcast','training','elmiha','manager','files','profiles']);
  await c.click('#prTabManager');
  await c.waitForSelector('.mg-post',{timeout:10000}).catch(async e=>{console.error('DBG',await st(),await c.evaluate(()=>document.getElementById('grid').innerHTML.slice(0,400)));throw e;});
  let s=await c.evaluate(()=>({matches:[...document.querySelectorAll('.mg-match')].map(b=>b.dataset.mgMatch),on:document.querySelector('.mg-match.on').dataset.mgMatch,theme:document.querySelector('.mg-theme b').textContent,
    sub:document.querySelector('.mg-theme span').textContent,title:document.querySelector('.mg-post strong').textContent,side:document.querySelector('.mg-post .mg-side').textContent,admin:!!document.querySelector('[data-mg-admin]'),
    make:document.querySelector('[data-mg-make]').textContent,del:!!document.querySelector('[data-mg-del]'),fab:getComputedStyle(document.getElementById('upBtn')).display,xss:window.__xss,count:document.getElementById('commCount').textContent,
    vw:innerWidth,docW:document.documentElement.scrollWidth,tops:[...new Set([...document.querySelectorAll('#prSeg button')].map(b=>Math.round(b.getBoundingClientRect().top)))].length,
    clip:[...document.querySelectorAll('#prSeg button')].filter(b=>(g=>{g.selectNodeContents(b);return g.getBoundingClientRect().width;})(document.createRange())>b.clientWidth+1).map(b=>b.textContent),hit:[...document.querySelectorAll('.mg-chip,.mg-btn,.mg-match')].map(b=>Math.round(b.getBoundingClientRect().height))}));
  assert.deepEqual(s.matches,['Gopen001','Gopen002','Gpast001']);assert.equal(s.on,'Gopen001');assert.equal(s.theme,'가상 블루 vs 가상 레드');
  assert.equal(s.sub,'가상 블루 감독 0명 · 가상 레드 감독 1명');assert.equal(s.title,ROW.title.slice(0,40));assert.equal(s.side,'가상 레드 감독');
  assert.deepEqual([s.admin,s.make,s.del,s.fab,s.xss,s.count],[false,'＋ 내 미팅 만들기',false,'none',undefined,'미팅 1개']);
  assert.ok(s.docW<=s.vw+1,'가로 넘침 없음 '+s.docW+'/'+s.vw);assert.equal(s.tops,size==='phonec'?2:1,'넓은 화면 한 줄 · 휴대폰 두 줄');assert.deepEqual(s.clip,[],'칸 이름이 잘리지 않는다');assert.ok(s.hit.every(h=>h>=36),'누르는 자리 36px+ '+s.hit);
  await shot('list');
  // 맡은 팀으로 가르기 · 지난 경기는 만들기 없음
  await c.click('[data-mg-side="h"]');assert.equal(await c.evaluate(()=>document.querySelectorAll('.mg-post').length),0);
  await c.click('[data-mg-side="a"]');assert.equal(await c.evaluate(()=>document.querySelectorAll('.mg-post').length),1);
  await c.click('[data-mg-match="Gpast001"]');
  await c.waitForFunction(()=>/마감$/.test(document.querySelector('.mg-theme small').textContent));
  assert.equal(await c.evaluate(()=>!!document.querySelector('[data-mg-make]')),false);
  await c.click('[data-mg-match="Gopen001"]');await c.waitForSelector('.mg-post');

  // 2) 보기 — 미팅 슬라이드 뷰어. 남의 글 제목은 글자로만
  await c.click('.mg-post');
  await c.waitForFunction(()=>document.getElementById('cvMask').classList.contains('on'),null,{timeout:20000});
  await page.waitForTimeout(1500);await shot('view');
  assert.equal(await c.evaluate(()=>window.__xss),undefined);
  await c.click('#cvClose');

  if(size==='phonec'||size==='phone'){
    // 폰: 만들기는 안내만(작전판 편집은 아이패드 · 컴퓨터)
    await c.click('[data-mg-make]');await c.waitForFunction(()=>/아이패드/.test(document.getElementById('toast').textContent));
    assert.equal((await st()).mode,'');
    // 가장 좁은 폰(320)도 일곱 칸 한 줄 · 이름이 잘리지 않는다
    await page.setViewportSize({width:320,height:700});await page.waitForTimeout(600);
    const n=await c.evaluate(()=>({tops:[...new Set([...document.querySelectorAll('#prSeg button')].map(b=>Math.round(b.getBoundingClientRect().top)))].length,clip:[...document.querySelectorAll('#prSeg button')].filter(b=>(g=>{g.selectNodeContents(b);return g.getBoundingClientRect().width;})(document.createRange())>b.clientWidth+1).map(b=>b.textContent+':'+b.scrollWidth+'/'+b.clientWidth),vw:innerWidth,docW:document.documentElement.scrollWidth}));
    assert.equal(n.tops,2);assert.deepEqual(n.clip,[],'320 폭 칸 이름');assert.ok(n.docW<=n.vw+1,'320 폭 가로 넘침 '+n.docW+'/'+n.vw);
    await shot('320');
    await page.setViewportSize({width:375,height:812});await page.waitForTimeout(600);
  }else{
    // 3) 만들기 — 팀 · 선발 11 → 작전판 미팅(팀 색 · 이름 · 등번호) → «커뮤니티에 올리기»
    const bf=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
    await bf.waitForFunction(()=>{ try{ return psVaultUnlocked()&&!!psMyUid(); }catch(_){ return false; } },null,{timeout:20000});
    await c.click('[data-mg-make]');await c.waitForSelector('[data-mg-go]');
    await c.click('[data-mg-pickside="a"]');
    s=await c.evaluate(()=>({n:document.getElementById('mgXiN').textContent,on:[...document.querySelectorAll('[data-mg-xi]:checked')].map(x=>x.dataset.mgXi),all:document.querySelectorAll('[data-mg-xi]').length,
      rows:[...document.querySelectorAll('.mg-xi label')].map(b=>Math.round(b.getBoundingClientRect().height)),vw:innerWidth,docW:document.documentElement.scrollWidth}));
    assert.equal(s.n,'11 / 11');assert.equal(s.all,14);assert.equal(s.on.length,11);assert.ok(s.rows.every(h=>h>=44));assert.ok(s.docW<=s.vw+1);
    // 열두째는 못 고른다 · 한 명을 빼고 벤치 선수를 넣는다
    await c.click('[data-mg-xi="레드선수13"]');assert.equal(await c.evaluate(()=>document.querySelector('[data-mg-xi="레드선수13"]').checked),false);
    await c.click('[data-mg-xi="레드선수8"]');await c.click('[data-mg-xi="레드선수13"]');
    assert.equal(await c.evaluate(()=>document.getElementById('mgXiN').textContent),'11 / 11');
    await shot('make');
    await c.click('[data-mg-go]');
    await bf.waitForSelector('#psMeetForm .mf-go',{timeout:20000});
    await page.waitForTimeout(400);await shot('form');
    await bf.click('#psMeetForm .mf-go');
    await bf.waitForFunction(()=>{const b=document.getElementById('vCreateMgrUp');return !!(b&&!b.hidden&&document.body.classList.contains('meet-mode')&&anim.slides&&anim.slides.length>=9);},null,{timeout:30000})
      .catch(async e=>{console.error('DBG board',await bf.evaluate(()=>({st:window.__psBoardManager&&window.__psBoardManager.state(),bar:!!document.getElementById('vCreateBar'),cur:window.__curVaultId,meet:document.body.className.slice(0,200)})));throw e;});
    await page.waitForTimeout(1200);await shot('meeting');
    s=await bf.evaluate(()=>{const sl=anim.slides,us=t=>(sl[t].snap.players||[]).filter(p=>p.team==='blue'&&!p.meetingRole),op=t=>(sl[t].snap.players||[]).filter(p=>p.team==='red');
      const hi=sl.findIndex(x=>/하이블록/.test(x.title));
      return {n:sl.length,titles:sl.map(x=>x.title),us0:us(0).map(p=>p.name+'#'+p.num+'/'+p.pos),usHi:us(hi).map(p=>p.name+'#'+p.num).sort(),opHi:op(hi).map(p=>p.name).sort(),col:sl[hi].snap.teamColors,name:window.__vvName||'',lib:window.__curVaultId,tags:(window.__vvItem&&window.__vvItem.tags)||null};});
    assert.ok(s.n>=9);assert.equal(s.us0.length,11);
    const picked=['레드선수1','레드선수2','레드선수3','레드선수4','레드선수5','레드선수6','레드선수7','레드선수9','레드선수10','레드선수11','레드선수13'];
    assert.deepEqual(s.us0.map(x=>x.split('#')[0]).sort(),picked.slice().sort(),'첫 장 우리 팀 = 고른 11명');
    assert.ok(s.us0.find(x=>/^레드선수1#1\/GK$/.test(x)),'골키퍼는 골키퍼 자리에 · 등번호 '+s.us0);
    assert.deepEqual(s.usHi,s.us0.map(x=>x.split('/')[0]).sort(),'다른 장도 같은 이름 · 번호');
    assert.equal(s.opHi.length,11);assert.ok(s.opHi.every(n=>/^블루선수([1-9]|1[01])$/.test(n)),'상대는 그 팀의 기본 선발 '+s.opHi);
    assert.deepEqual([s.col.blue,s.col.red],['#b3122e','#1d3f8f'],'맡은 팀 색이 우리 팀 색');
    const lib=s.lib;assert.ok(lib);
    // «커뮤니티에 올리기» — 저장하고 닫은 뒤 «감독» 칸의 올리기 화면이 그 미팅을 고른 채 열린다
    await bf.click('#vCreateMgrUp');
    await c.waitForSelector('#mgTitle',{timeout:30000}).catch(async e=>{console.error('DBG up',await st(),await bf.evaluate(()=>window.__psBoardManager.state()));throw e;});
    await c.waitForFunction(()=>document.querySelectorAll('[data-mg-lib]').length>0&&document.getElementById('mgHandle'),null,{timeout:15000});
    s=await c.evaluate(()=>({pick:(document.querySelector('[data-mg-lib][aria-pressed=true]')||{dataset:{}}).dataset.mgLib,side:document.querySelector('[data-mg-upside][aria-pressed=true]').dataset.mgUpside,tab:document.getElementById('prTabManager').getAttribute('aria-pressed'),app:parent.document.body.getAttribute('data-ps-app')}));
    assert.deepEqual([s.pick,s.side,s.tab,s.app],[lib,'a','true','community']);
    await c.fill('#mgTitle','내가 레드 감독이라면');await c.fill('#mgSum','바깥으로 몰고 뒷공간으로');
    // 치는 동안 보관함 · 아이디 응답이 와도 쓰던 글이 남는다
    assert.equal(await c.inputValue('#mgTitle'),'내가 레드 감독이라면');
    await c.click('[data-mg-publish]');await c.waitForFunction(()=>/아이디/.test(document.getElementById('toast').textContent));
    await c.fill('#mgHandle','coach_red');
    await shot('upload');
    await c.click('[data-mg-publish]');
    await c.waitForFunction(()=>document.querySelectorAll('.mg-post').length===2,null,{timeout:20000}).catch(async e=>{console.error('DBG pub',await st(),await toast());throw e;});
    const post=writes.find(w=>w.t==='ps_community'&&w.m==='POST');
    assert.ok(post&&/^M/.test(post.body.id));
    assert.deepEqual([post.body.owner,post.body.owner_name,post.body.cat,post.body.title,post.body.summary,post.body.item.type],[A,'coach_red','manager','내가 레드 감독이라면','바깥으로 몰고 뒷공간으로','meeting']);
    assert.deepEqual(post.body.item.mgr,{m:'Gopen001',s:'a',t:'가상 레드',o:'가상 블루'});
    assert.ok(post.body.item.slides.length>=9);
    const names=new Set();post.body.item.slides.forEach(sl=>(sl.snap.players||[]).forEach(p=>{if(p.name)names.add(p.name);}));
    assert.ok(names.has('레드선수13')&&names.has('블루선수1'),'두 팀 명단의 이름은 올라간다');assert.ok([...names].every(n=>/^(레드|블루)선수\d+$/.test(n)));
    assert.ok(writes.some(w=>w.t==='ps_handles'&&w.body.handle==='coach_red'));
    s=await c.evaluate(()=>({sub:document.querySelector('.mg-theme span').textContent,make:document.querySelector('[data-mg-make]').textContent,up:document.querySelector('[data-mg-up]').textContent,del:!!document.querySelector('[data-mg-del]')}));
    assert.deepEqual([s.sub,s.make,s.up,s.del],['가상 블루 감독 0명 · 가상 레드 감독 2명','＋ 새로 만들기','내 미팅 고쳐 올리기',true]);
    await shot('posted');
    // 4) 고쳐 올리기 — 같은 줄을 고친다(주인 · 종류는 다시 보내지 않는다) · 명단에 없는 이름은 빠진다
    await bf.evaluate(async id=>{ const l=await libGet(),d=l.find(x=>x.libId===id); d.slides[0].snap.players[0].name='우리 반 학생'; d.editedAt=d.savedAt=Date.now(); await libWrite(l); libTouch(); },lib);
    await c.click('[data-mg-up]');await c.waitForSelector('[data-mg-lib]');
    assert.equal(await c.inputValue('#mgTitle'),'내가 레드 감독이라면');assert.equal(await c.evaluate(()=>!!document.getElementById('mgHandle')),false);
    await c.fill('#mgTitle','내가 레드 감독이라면 2');await c.click('[data-mg-publish]');
    await c.waitForFunction(()=>[...document.querySelectorAll('.mg-post strong')].some(x=>x.textContent==='내가 레드 감독이라면 2'),null,{timeout:20000});
    const patch=writes.find(w=>w.t==='ps_community'&&w.m==='PATCH');
    assert.ok(patch&&patch.id===post.body.id&&!('owner' in patch.body)&&!('cat' in patch.body));
    assert.equal(patch.body.item.slides[0].snap.players[0].name,'','명단에 없는 이름은 올라가지 않는다');assert.deepEqual(patch.body.item.mgr.m,'Gopen001');
    // 5) 내 미팅 지우기
    await c.evaluate(()=>{window.confirm=()=>true;});
    await c.click('[data-mg-del]');
    await c.waitForFunction(()=>document.querySelectorAll('.mg-post').length===1&&!document.querySelector('[data-mg-del]'),null,{timeout:15000});
    assert.ok(writes.some(w=>w.t==='ps_community'&&w.m==='DELETE'&&w.id===post.body.id));
  }

  // 6) 관리자 — 팀 명단 붙여 넣기 · 경기 걸기. 관리자가 아니면 단추가 없다(위 1)
  isAdmin=true;
  await page.reload();await page.waitForTimeout(2500);
  await page.evaluate(()=>window.__psShowApp('community'));
  const c2=await (await page.waitForSelector('#fComm')).contentFrame();
  await c2.waitForSelector('#prSeg');
  await c2.evaluate(()=>{ if(document.getElementById('prTabManager').getAttribute('aria-pressed')!=='true')document.getElementById('prTabManager').click(); });
  await c2.waitForSelector('[data-mg-admin]',{timeout:15000});
  assert.ok((await c2.evaluate(()=>[...document.querySelectorAll('.mg-match')].map(b=>b.dataset.mgMatch))).includes('Ghide001'),'관리자는 숨긴 경기도 본다');
  await c2.click('[data-mg-admin]');await c2.waitForSelector('[data-mg-tnew]');
  await c2.click('[data-mg-tnew]');
  await c2.fill('#mgTName','가상 그린');await c2.fill('#mgTRoster','1 그린선수1 GK\n그린선수2, DF, 2\n9\t그린선수9\tST\n\n그린선수2 DF 22\nKim Minsu CM 8');
  if(size==='desktop')await shot('admin-team');
  await c2.click('[data-mg-tsave]');
  await c2.waitForFunction(()=>[...document.querySelectorAll('.mg-li')].some(x=>/가상 그린/.test(x.textContent)),null,{timeout:15000});
  const tw=writes.find(w=>w.t==='ps_mgr_teams'&&w.m==='POST');
  assert.match(tw.body.id,/^T[0-9a-z]{6,24}$/);assert.equal(tw.body.name,'가상 그린');
  assert.deepEqual(tw.body.players,[{no:'1',name:'그린선수1',pos:'GK'},{no:'2',name:'그린선수2',pos:'DF'},{no:'9',name:'그린선수9',pos:'FW'},{no:'8',name:'Kim Minsu',pos:'MF'}]);
  await c2.selectOption('#mgGCat','k');await c2.selectOption('#mgGhome',tw.body.id);await c2.selectOption('#mgGaway','Tred0001');
  await c2.click('[data-mg-gsave]');
  await c2.waitForFunction(()=>[...document.querySelectorAll('.mg-li')].some(x=>/가상 그린 vs 가상 레드/.test(x.textContent)),null,{timeout:15000});
  const gw=writes.find(w=>w.t==='ps_mgr_matches'&&w.m==='POST');
  assert.match(gw.body.id,/^G[0-9a-z]{6,24}$/);assert.deepEqual([gw.body.cat,gw.body.home,gw.body.away,gw.body.hidden],['k',tw.body.id,'Tred0001',false]);assert.ok(Date.parse(gw.body.kickoff)>Date.now());
  s=await c2.evaluate(()=>({vw:innerWidth,docW:document.documentElement.scrollWidth,hit:[...document.querySelectorAll('.mg-panel .mg-btn')].map(b=>Math.round(b.getBoundingClientRect().height))}));
  assert.ok(s.docW<=s.vw+1);assert.ok(s.hit.every(h=>h>=36));
  await shot('admin');
  await c2.click('[data-mg-cancel]');await c2.waitForSelector('.mg-match');

  // 7) 코치 자료 칸에는 섞이지 않는다
  await c2.click('#prTabCoach');
  s=await c2.evaluate(()=>({mg:document.body.classList.contains('pr-manager'),cards:document.querySelectorAll('#grid .mg-post,#grid .mg-match').length,fab:getComputedStyle(document.getElementById('upBtn')).display}));
  assert.deepEqual([s.mg,s.cards],[false,0]);assert.notEqual(s.fab,'none');

  const errs=logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text));
  assert.deepEqual(errs,[],'페이지 오류 없음');
  console.log(JSON.stringify({engine,size,passed:true}));
}catch(e){console.error(e);process.exitCode=1;
}finally{
  for(const b of Object.values(browsers))await b.close().catch(()=>{});
  await fx.close();
}
