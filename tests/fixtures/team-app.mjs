import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {trackNavigationAborts,pageErrorEntry} from './navigation-abort.mjs';
import {seoulWeek} from './seoul-week.mjs';
import {readRequestBody} from './request-body.mjs';

// Synthetic team app fixture for browser regressions (ported from the 2026-09-27 walkthrough). Synthetic team workspace, loopback
// Supabase-shaped API, every external request and websocket blocked. Never touches production.
const require=createRequire(import.meta.url);
export const pw=require(process.env.PS_PLAYWRIGHT_MODULE||'playwright');
export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
export const OUT=process.env.PS_TEST_OUTPUT||path.join(root,'test-results/team-app');
export const SHOTS=path.join(OUT,'shots');fs.mkdirSync(SHOTS,{recursive:true});
const appHtml=fs.readFileSync(path.join(root,'studio/app.html'),'utf8');
export const build=appHtml.match(/window\.PS_BUILD='([^']+)'/)[1];
export const A='11111111-1111-4111-8111-111111111111';
export const COACH='22222222-2222-4222-8222-222222222222';
export const WT='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',WP='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const teams=[{id:WT,kind:'team',name:'가상 테스트 FC',role:'owner',owner_id:A},{id:WP,kind:'personal',name:'가상 개인 공간',role:'owner',owner_id:A}];
/* 3.272 — startFixture({teamRole:'member',teamName}) : 로그인한 A 가 팀 주인이 아닌 팀원(선수 · 코치)인 팀. 역할은 cs_perms_v1 이 정한다 */
const teamsFor=o=>teams.map(t=>t.id===WT&&o&&(o.teamRole||o.teamName)?{...t,role:o.teamRole||t.role,name:o.teamName||t.name,owner_id:o.teamRole&&o.teamRole!=='owner'?'99999999-9999-4999-8999-999999999999':t.owner_id}:t);
const coachTeams=o=>teamsFor(o).filter(t=>t.id===WT).map(t=>({...t,role:'member'}));

const POS=['GK','CB','LCB','RCB','LB','RB','DM','CM','AM','LW','RW','CF'];
function players(){
  const plan=['GK','GK','LCB','RCB','CB','LB','RB','DM','DM','CM','CM','AM','LW','RW','LW','CF','CF','CM'];
  return plan.map((p,i)=>({id:'vp'+String(i+1).padStart(2,'0'),name:'가상 선수 '+(i+1),num:String(i+1),grp:i%2?'B팀':'A팀',type:'ours',posId:'pos_'+p,levels:{},profile:{}}));
}
function schedule(){
  const {anchorMonday,dayIndex:today}=seoulWeek();
  const mk=()=>['월','화','수','목','금','토','일'].map((d,i)=>({d,n:i+1,rest:true,trainings:[]}));
  const tr=(time,grp,note)=>({slot:'S'+Math.random().toString(36).slice(2,8),time,grp,note,blocks:[]});
  const w0=mk(),w1=mk();
  for(const [w,di,time,grp,note] of [[w0,1,'17:00',['A팀'],'가상 훈련 화'],[w0,3,'17:00',['A팀','B팀'],'가상 훈련 목'],[w1,1,'17:00',['A팀'],'가상 훈련 다음주 화'],[w1,3,'10:00',['B팀'],'가상 훈련 다음주 목']]){w[di].rest=false;w[di].trainings.push(tr(time,grp,note));w[di].board={sched:'훈련',theme:''};}
  w0[5].rest=false;w0[5].board={sched:'경기',theme:'',opp:'가상 상대 FC',time:'15:00'};
  w1[5].rest=false;w1[5].board={sched:'경기',theme:'',opp:'가상 원정 유나이티드',time:'11:00'};
  // Today always has one session so 오늘 is not empty.
  if(!w0[today].trainings.length&&w0[today].board?.sched!=='경기'){w0[today].rest=false;w0[today].trainings.push(tr('18:00',['A팀'],'가상 오늘 훈련'));w0[today].board={sched:'훈련',theme:''};}
  return {version:1,anchorMonday,scheduleRev:1,weeks:{0:w0,1:w1}};
}

let fx_opts={};
export async function startFixture(opts={}){
  fx_opts=opts;
  const db=new Map(),lib=new Map(),blobs=new Map(),writes=[],calls=[];let step='init',kvGate=null;
  const ps=players().slice(0,opts.playerCount);
  const seed=[
    ['scout_tool_v1',{attrs:[],positions:POS.map(n=>({id:'pos_'+n,name:n,targets:{}})),players:ps,meta:{evalMode:'fifa',grpBase:['A팀','B팀']},_items:{build}}],
    ['cs_perms_v1',{members:{[A]:{role:'executive'}},defaultRole:'player'}],
    ['process_coach_v1',schedule()],
    ...ps.map(p=>['sq:'+p.id,p])
  ];
  for(const [k,v] of seed)db.set(WT+'|'+k,{workspace_id:WT,k,v:JSON.stringify(v),cupd:1000,updated_by:A});
  let base;
  async function api(req){
    const url=new URL(req.url),headers={'Content-Type':'application/json','Access-Control-Allow-Origin':base,'Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, OPTIONS','Access-Control-Allow-Headers':req.headers['access-control-request-headers']||'authorization, apikey, content-type, prefer, x-client-info','Vary':'Origin, Access-Control-Request-Headers'};
    if(req.method==='OPTIONS')return {status:204,headers,body:''};
    const auth=req.headers.authorization,uid=auth==='Bearer fixture-access-A'?A:
      opts.secondCoach&&auth==='Bearer fixture-access-coach'?COACH:null;
    if(!uid&&req.method==='GET'&&url.pathname==='/rest/v1/ps_community')return {status:200,headers,body:'[]'};
    if(!uid&&url.pathname==='/rest/v1/ps_err'){calls.push({step,m:req.method,p:url.pathname,body:JSON.stringify(req.body).slice(0,300)});return {status:201,headers,body:''};}
    if(!uid){calls.push({step,m:req.method,p:url.pathname,unauth:1});return {status:401,headers,body:'{}'};}
    calls.push({step,t:Date.now(),m:req.method,p:url.pathname,q:url.search.slice(0,200),...(url.pathname==='/rest/v1/ps_events'?{body:req.body}:{})});   /* 3.036 — 이벤트 행은 본문도(boot_after_crash 시험) */
    let body=[];
    if(url.pathname==='/auth/v1/user')body={id:uid,email:uid===COACH?'coach@example.invalid':'a@example.invalid'};
    else if(url.pathname.endsWith('/rpc/ps_channels')&&opts.channels)body=await opts.channels(uid,req.body);
    else if(url.pathname.endsWith('/ps_bootstrap'))body=uid===COACH?coachTeams(opts):teamsFor(opts);
    else if(url.pathname.endsWith('/ps_members_of_v2')||url.pathname.endsWith('/ps_members_of'))body=opts.members||[{user_id:uid,name:'가상 코치',email:'a@example.invalid',role:'owner'}];   /* 3.272 — members: 팀원 목록을 시험이 정한다(이름 · 이메일 탐침) */
    else if(url.pathname.endsWith('/ps_key_scope'))body='team';
    else if(url.pathname==='/rest/v1/ps_kv'){
      if(kvGate&&req.method==='GET'&&(!kvGate.wid||url.searchParams.get('workspace_id')==='eq.'+kvGate.wid)&&(!kvGate.key||url.searchParams.get('k')==='eq.'+kvGate.key))await kvGate.promise;   /* 3.104 — holdKvPull(): 팀 자료 받기를 붙잡아 «받기 전» 틈을 만든다 */
      const wid=(url.searchParams.get('workspace_id')||'eq.'+WT).slice(3),filter=url.searchParams.get('k');
      const matches=row=>row.workspace_id===wid&&(!filter||filter==='eq.'+row.k||(filter.startsWith('in.(')&&filter.slice(4,-1).split(',').map(k=>k.replace(/^"|"$/g,'')).includes(row.k))||(filter.startsWith('like.')&&row.k.startsWith(filter.slice(5).replace(/\*$/,''))));
      if(req.method==='GET'){const cols=(url.searchParams.get('select')||'').split(',').filter(Boolean);body=[...db.values()].filter(matches).map(row=>cols.length?Object.fromEntries(cols.map(k=>[k,row[k]])):{...row});}
      else if(req.method==='POST'){const posted=req.body,ignore=(req.headers.prefer||'').includes('resolution=ignore-duplicates');
        body=(Array.isArray(posted)?posted:[posted]).filter(row=>!(ignore&&db.has(row.workspace_id+'|'+row.k))).map(row=>{writes.push({step,t:Date.now(),m:'POST',wid:row.workspace_id,k:row.k,v:row.v});db.set(row.workspace_id+'|'+row.k,{...row});return row;});}
      else if(req.method==='PATCH'){const patch=req.body,expected=url.searchParams.get('cupd');body=[];
        for(const row of db.values())if(matches(row)&&(!expected||expected==='eq.'+row.cupd)){writes.push({step,t:Date.now(),m:'PATCH',wid,k:row.k,v:patch.v});Object.assign(row,patch);body.push(row);}
        if(!body.length)writes.push({step,t:Date.now(),m:'PATCH-NOMATCH',wid,k:filter,expected});}
      else if(req.method==='DELETE'){writes.push({step,t:Date.now(),m:'DELETE',wid,k:filter});}
    }else if(url.pathname==='/rest/v1/ps_blob'){
      if(opts.blobStatus)return {status:opts.blobStatus,headers,body:'[]'};
      const wid=(url.searchParams.get('workspace_id')||'').slice(3),filter=url.searchParams.get('h');
      if(req.method==='GET'){
        const ids=filter?.startsWith('in.(')?filter.slice(4,-1).split(',').map(x=>x.replace(/^"|"$/g,'')):null;
        const cols=(url.searchParams.get('select')||'h,v').split(',');
        body=[...blobs.values()].filter(r=>r.workspace_id===wid&&(!ids||ids.includes(r.h))).map(r=>Object.fromEntries(cols.map(k=>[k,r[k]])));
      }else if(req.method==='POST'){
        for(const r of req.body){if(!blobs.has(r.workspace_id+'|'+r.h))blobs.set(r.workspace_id+'|'+r.h,{...r});}
        body=[];
      }
    }else if(url.pathname==='/rest/v1/ps_library'){
      // Minimal PostgREST-shaped library table (item rows), so vault saves behave like the real server.
      const wid=(url.searchParams.get('workspace_id')||'').slice(3),ids=url.searchParams.get('lib_id'),prefer=req.headers.prefer||'';
      if(req.method==='GET'){const cols=(url.searchParams.get('select')||'').split(',').filter(Boolean);let rows=[...lib.values()].filter(r=>r.workspace_id===wid);
        if(ids&&ids.startsWith('eq.'))rows=rows.filter(r=>r.lib_id===ids.slice(3));
        if(ids&&ids.startsWith('in.(')){const set=ids.slice(4,-1).split(',').map(x=>x.replace(/^"|"$/g,''));rows=rows.filter(r=>set.includes(r.lib_id));}
        /* 3.124 — 보관함 확인(library_probe)은 updated_at 내림차순 한 줄을 본다 — 서버처럼 정렬한다(값 없는 줄은 뒤로) */
        const ord=/^(\w+)\.desc/.exec(url.searchParams.get('order')||'');if(ord)rows.sort((a,b)=>{const x=a[ord[1]],y=b[ord[1]];return x==null?(y==null?0:1):y==null?-1:(x<y?1:x>y?-1:0);});
        if(url.searchParams.get('limit'))rows=rows.slice(0,+url.searchParams.get('limit'));
        body=rows.map(r=>cols.length?Object.fromEntries(cols.map(k=>[k,r[k]??null])):r);
        if(prefer.includes('count=exact'))headers['Content-Range']='0-'+Math.max(0,body.length-1)+'/'+[...lib.values()].filter(r=>r.workspace_id===wid).length;}
      else if(req.method==='POST'){const rows=Array.isArray(req.body)?req.body:[req.body],ignore=prefer.includes('ignore-duplicates');body=[];
        for(const r of rows){const k=r.workspace_id+'|'+r.lib_id;if(ignore&&lib.has(k))continue;lib.set(k,{...(lib.get(k)||{}),...r,owner_id:r.owner_id||uid,updated_at:new Date().toISOString()});writes.push({step,t:Date.now(),m:'POST',wid:r.workspace_id,k:'ps_library:'+r.lib_id,v:JSON.stringify(r.item||null)});body.push(lib.get(k));}
        if(!prefer.includes('return=representation'))body=[];
        if(fx_opts.emptyLibraryInsert&&ignore)body=[];   // 저장은 됐지만 응답 본문이 빈 경우(응답 유실·프록시)
      }
      else if(req.method==='PATCH'){body=[];for(const r of lib.values())if(r.workspace_id===wid&&(!ids||ids==='eq.'+r.lib_id)){Object.assign(r,req.body,{updated_at:new Date().toISOString()});writes.push({step,t:Date.now(),m:'PATCH',wid,k:'ps_library:'+r.lib_id});body.push(r);}}
    }else if(url.pathname.endsWith('/rpc/ps_get_or_create_role_invite')){body='FIXJOIN1';   /* 3.052 — 선수별 초대 링크 시험(coach-idp-entry) */
    }else if(url.pathname.endsWith('/rpc/ps_join')){body=req.body&&req.body.p_code==='FIXJOIN1'?WT:null;
    }else if(url.pathname.startsWith('/rest/v1/rpc/')){body=url.pathname.includes('report')?{}:[];}
    return {status:200,headers,body:JSON.stringify(body)};
  }
  const server=http.createServer(async(req,res)=>{let raw='';try{raw=await readRequestBody(req);}catch(_){ /* 3.086 CI — 브라우저가 보내던 요청을 끊으면(페이지 닫기 · 이동 중 POST) 여기서 거부된 promise 가 서버 프로세스를 죽였다(invite-link-export ECONNRESET) */ try{res.destroy();}catch(__){} return; }
    try{const r=await api({url:base+req.url,method:req.method,headers:req.headers,body:raw?JSON.parse(raw):null});res.writeHead(r.status,r.headers);res.end(r.body);}catch(e){res.writeHead(500);res.end('{}');}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
  /* holdKvPull(wid?,key?) — 지정한 키만 또는 이후 ps_kv GET(wid 를 주면 그 공간 것만)은 돌려준 함수를 부를 때까지 기다린다(쓰기는 그대로) */
  function holdKvPull(wid,key){let release;const promise=new Promise(r=>{release=r;});kvGate={promise,wid,key};return ()=>{kvGate=null;release();};}
  return {db,lib,blobs,writes,calls,holdKvPull,get base(){return base;},setStep(s){step=s;},close:()=>new Promise(r=>server.close(r))};
}

const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.json':'application/json','.webmanifest':'application/manifest+json'};
export const SIZES={
  phone:{engine:'webkit',ctx:{viewport:{width:375,height:812},deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'}},
  ipad:{engine:'webkit',ctx:{viewport:{width:1100,height:820},deviceScaleFactor:1,hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'}},
  desktop:{engine:'chromium',ctx:{viewport:{width:1280,height:800},deviceScaleFactor:1}}
};

export async function openApp(fx,sizeName,{dark=false,browsers={},examples=false,tilt3d=false,csp=false,phoneStart=false,classicMobile=false,homeStart=false,guest=false,init=null,learning=false,secondCoach=false,oneWindow=false}={}){
  /* 3.276 — 한 기기 한 창(studio/one-window.js)은 시험에서 기본으로 끈다(되돌리기 스위치 localStorage ps_one_window='0' — 운영 기본은 켬, tests/one-window-3276 가 지킨다).
     같은 문맥에 앱 창을 둘 띄우는 시험이 많아(먼저 연 창이 안내 화면으로 물러난다) 켠 채 보는 시험만 oneWindow:true(tests/browser/one-window-3276).
     PS_ONE_WINDOW=1 이면 어느 시험이든 켠 채로 돈다(로그인 · 로그아웃 · 새 판 적용이 창 잠금과 함께 도는지 손으로 볼 때). */
  if(process.env.PS_ONE_WINDOW==='1')oneWindow=true;
  /* learning:true 면 «학습»을 켠 판(learning-off.js 의 PS_LEARNING_ENABLED=true)으로 연다 — 꺼 둔 학습 코드가 한 줄로 되살아나는지 보는 시험용 */
  /* 3.131 — init:{fn,arg} 는 앱보다 먼저, 모든 프레임에서 도는 시험용 스크립트(예: 기기 저장 한도 흉내) */
  /* 3.112 — guest:true 면 로그인하지 않은 기기(세션 · 공간 · 계정 흔적 없음)로 연다. 로그인은 시험이 signIn(page) 으로 */
  /* 3.039 — csp:true 면 HTML 응답에 _headers 의 Content-Security-Policy-Report-Only 를 그대로 붙인다(tests/browser/csp-report-only) */
  /* 3.272 — 막는 정책(Content-Security-Policy)도 같이 붙인다: connect-src · frame-src · worker-src · media-src · manifest-src · form-action 은 이제 막는다.
     PS_FIXTURE_CSP=1 이면 어느 시험이든 두 정책을 붙여 돈다 — 막힌 것은 «[csp-enforce] …» 로 stderr 에 적힌다(정책을 조일 때 묶음을 이렇게 돌려 본다) */
  if(process.env.PS_FIXTURE_CSP==='1')csp=true;
  const headerText=csp?fs.readFileSync(path.join(root,'_headers'),'utf8'):'';
  const cspValue=csp?(/\n  Content-Security-Policy-Report-Only: (.+)\n/.exec(headerText)||[])[1]:null;
  const cspEnforce=csp?(/\n  Content-Security-Policy: (.+)\n/.exec(headerText)||[])[1]:null;
  if(csp&&(!cspValue||!cspEnforce))throw new Error('_headers 에 Content-Security-Policy(-Report-Only) 가 없다');
  const S=SIZES[sizeName];
  const browser=browsers[S.engine]||(browsers[S.engine]=await pw[S.engine].launch({headless:true,...(S.engine==='chromium'?{executablePath:process.env.PS_CHROME_PATH||pw.chromium.executablePath()}:{})}));
  const context=await browser.newContext({...S.ctx,serviceWorkers:'block',timezoneId:'Asia/Seoul',locale:'ko-KR',colorScheme:dark?'dark':'light'});
  const base=fx.base;
  const uid=secondCoach?COACH:A;
  await context.addInitScript(({A,WT,teams,base,dark,examples,tilt3d,guest,oneWindow,secondCoach,homeStart})=>{
    if(location.origin!==base||window.top!==window)return;
    if(!oneWindow){try{localStorage.setItem('ps_one_window','0');}catch(_){}}   /* 문서마다 — 로그아웃 · 계정 전환이 저장소를 비워도 꺼진 채로 */
    if(localStorage.getItem('wt_seeded'))return;localStorage.setItem('wt_seeded','1');
    // Home is now an explicit opt-in. Board scenarios exercise default startup.
    if(homeStart)localStorage.setItem('ps_coach_start_v1:'+A+'|'+WT,'1');
    if(guest){if(dark)localStorage.setItem('cs_theme','dark');if(tilt3d!==null)localStorage.setItem('ps_board_tilt3d',tilt3d?'1':'0');return;}
    const who=secondCoach?'coach':'A';
    localStorage.setItem('ps_sync_session',JSON.stringify({uid:A,at:'fixture-access-'+who,rt:'fixture-refresh-'+who,exp:Date.now()+36000000,email:who.toLowerCase()+'@example.invalid'}));
    localStorage.setItem('ps_active_ws',WT);localStorage.setItem('ps_cache_owner_v1',JSON.stringify({uid:A,wid:WT}));
    localStorage.setItem('ps_ws_list',JSON.stringify(teams));
    if(dark)localStorage.setItem('cs_theme','dark');
    if(tilt3d!==null)localStorage.setItem('ps_board_tilt3d',tilt3d?'1':'0');   /* 3.027 — 앱은 처음 들어온 기기를 3D 로 연다. 시험은 평면이 기본(null = 처음 들어온 기기 그대로) */
    if(!examples)localStorage.setItem('ps_vault_px_v1',JSON.stringify({[A+'|'+WT]:1}));   /* 3.001 — 보관함 «프로세스» 예시를 이미 받은 사용자(이 판 전과 같은 보관함). 예시 넣기를 보는 시험만 examples:true */
  },{A:uid,WT,teams:secondCoach?coachTeams(fx_opts):teamsFor(fx_opts),base,dark,examples,tilt3d,guest,oneWindow,secondCoach,homeStart});
  // Viewer and quick-board compatibility scenarios opt into the user-facing
  // classic layout. All other scenarios use the normal mobile editor.
  if(classicMobile)await context.addInitScript(()=>{if(window===top)localStorage.setItem('ps_mobile_layout_v1','classic');});
  if(init)await context.addInitScript(init.fn,init.arg);
  await context.routeWebSocket('**/*',s=>s.close());
  const blocked=[];
  await context.route(u=>!(u.origin===base&&(u.pathname.startsWith('/rest/v1/')||u.pathname.startsWith('/auth/v1/'))),async route=>{
    const url=new URL(route.request().url());if(url.origin!==base){blocked.push(url.origin+url.pathname);return route.abort('blockedbyclient');}
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory())return route.fulfill({status:404,body:''});
    let content=fs.readFileSync(file);
    if(learning&&url.pathname==='/studio/learning-off.js'){const on=content.toString().replace('var PS_LEARNING_ENABLED=false;','var PS_LEARNING_ENABLED=true;');if(on===content.toString())throw new Error('learning-off.js 의 깃발 줄을 찾지 못했다');content=Buffer.from(on);}
    if(url.pathname==='/studio/app.html')content=Buffer.from(content.toString().replace(/(window\.PS_SYNC=\{url:")[^"]+("[,}])/,(_,a,b)=>a+base+b));
    return route.fulfill({body:content,contentType:mime[path.extname(file)]||'application/octet-stream',...(cspValue&&path.extname(file)==='.html'?{headers:{'content-security-policy-report-only':cspValue,'content-security-policy':cspEnforce}}:{})});
  });
  const page=await context.newPage();page.setDefaultTimeout(45000);
  const logs=[];
  if(csp)context.on('console',m=>{const t=m.text();if(/Content Security Policy/i.test(t)&&!/report-only/i.test(t))console.error('[csp-enforce] '+t.slice(0,300));});
  const tag=()=>fx.curStep||'';
  page.on('console',m=>{const t=m.type();if(t==='error'||t==='warning'||/PSSync|\[ps/i.test(m.text()))logs.push({step:tag(),type:t,text:m.text().slice(0,500),url:(m.location()||{}).url?.replace(base,'')});});
  /* 3.012 — 기록은 500자로 자르되 원문은 raw(JSON 에 안 나오는 속성)로 남겨 이동 흔적 판정에 쓴다. 선수단 키 16개를 묶은 ps_kv 주소는
     500자를 넘어 «… due to access control checks.» 꼬리가 잘렸고, 판정이 그 문장을 못 알아봐 WebKit board-settings-manual 이 멈췄다(PR #374). */
  page.on('pageerror',e=>{const entry=pageErrorEntry(e.message,{step:tag()});entry.stack=String(e.stack||'').slice(0,400);logs.push(entry);navAborts.reclassify();});
  const navAborts=trackNavigationAborts(page,logs);   /* 2.912 — 이동이 끊은 fetch 의 WebKit 흔적은 'pageerror-navabort' 로 */
  page.on('dialog',d=>{logs.push({step:tag(),type:'dialog',text:d.type()+': '+d.message().slice(0,300)});(d.type()==='beforeunload'?d.accept():d.dismiss()).catch(()=>{});});
  await page.goto(base+'/studio/app.html',{waitUntil:'domcontentloaded'});
  if(guest)await guestReady(page);else await ready(page,uid);
  /* 3.077 — 폰은 로그인한 팀 공간이면 팀운영 › 오늘로 열린다(app.html psPhoneStart). 대부분의 시험은 작전판 + 앱 하단 바에서 시작하므로
     사용자가 가는 길(팀 더보기 › 앱 › 보드)로 돌아온다. 폰 첫 화면 자체를 보는 시험만 phoneStart:true. */
  if(!phoneStart&&sizeName==='phone'){
    const opened=await page.waitForFunction(()=>document.body.classList.contains('ps-team-open'),null,{timeout:4000}).then(()=>true,()=>false);
    if(opened){
      await page.locator('#teamBottom [data-tb="more"]').click();
      await page.locator('#teamMoreSheet [data-tb-app="board"]').click();
      await page.waitForFunction(()=>document.body.dataset.psApp==='board'&&!document.body.classList.contains('ps-team-open'));
      await page.waitForTimeout(400);
    }
  }
  return {browser,context,page,logs,blocked};
}

export async function ready(page,uid=A){
  await page.waitForFunction(({WT,A})=>window.PSSync&&PSSync.dataUnlocked()&&PSSync.activeWs()===WT&&PSSync.session()?.uid===A,{WT,A:uid},{timeout:45000});
  await page.waitForFunction(()=>document.body&&!document.body.classList.contains('ps-booting'),null,{timeout:45000}).catch(()=>{});
  await page.waitForFunction(()=>window.PSSync&&PSSync.state().kind==='ok'&&!PSSync.pending().count,null,{timeout:30000}).catch(()=>{});
  await page.waitForTimeout(1500);
}

/* 3.112 — 로그인하지 않은 셸: 동기화는 있지만 세션이 없다 */
export async function guestReady(page){
  await page.waitForFunction(()=>window.PSSync&&!PSSync.session()&&document.body&&!document.body.classList.contains('ps-booting'),null,{timeout:45000});
  await page.waitForTimeout(1500);
}
/* 3.112 — guest 로 연 기기에서 로그인한다: OAuth 로 떠났다 돌아오는 것처럼 앱을 떠나(같은 출처의 다른 문서) openApp 의 기본 씨앗과 같은 값을 넣고 다시 연다.
   열린 앱에서 바로 쓰면 셸 · 작전판이 저장소 신호로 제자리에서 로그인을 겪는다(다른 탭에서 로그인한 경우) — 그 길을 보려면 직접 쓴다. */
export async function signIn(page,{examples=false}={}){
  const base=new URL(page.url()).origin;
  await page.goto(base+'/manifest.json',{waitUntil:'domcontentloaded'});   // 앱 밖의 같은 출처 문서
  await page.evaluate(({A,WT,teams,examples})=>{
    localStorage.setItem('ps_sync_session',JSON.stringify({uid:A,at:'fixture-access-A',rt:'fixture-refresh-A',exp:Date.now()+36000000,email:'a@example.invalid'}));
    localStorage.setItem('ps_active_ws',WT);localStorage.setItem('ps_cache_owner_v1',JSON.stringify({uid:A,wid:WT}));
    localStorage.setItem('ps_ws_list',JSON.stringify(teams));
    if(!examples)localStorage.setItem('ps_vault_px_v1',JSON.stringify({[A+'|'+WT]:1}));
  },{A,WT,teams,examples});
  await page.goto(base+'/studio/app.html',{waitUntil:'domcontentloaded'});
  await ready(page);
}

// ---------- measurement ----------
export async function measure(page,{phone}){
  return page.evaluate(({phone})=>{
    const vw=innerWidth,vh=innerHeight,res={top:null,frames:[]};
    function vis(el,w){const cs=w.getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0)return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0;}
    function label(el){const t=(el.innerText||el.value||el.getAttribute('aria-label')||el.title||'').replace(/\s+/g,' ').trim().slice(0,30);let id=el.tagName.toLowerCase()+(el.id?'#'+el.id:'')+(el.className&&typeof el.className==='string'?'.'+el.className.trim().split(/\s+/).slice(0,2).join('.'):'');return id+(t?' «'+t+'»':'');}
    function scan(doc,w,off){
      const out={docOverflow:null,offscreen:[],small:[],smallCount:0,tinyCount:0,clipped:[],fixed:[],text:''};
      const de=doc.documentElement;out.docOverflow={sw:de.scrollWidth,cw:de.clientWidth,bodySw:doc.body?doc.body.scrollWidth:0};
      const W=w.innerWidth;
      const all=doc.body?doc.body.querySelectorAll('*'):[];
      for(const el of all){
        if(!vis(el,w))continue;
        const r=el.getBoundingClientRect(),cs=w.getComputedStyle(el);
        // offscreen horizontally, not clipped by a scrolling/hidden ancestor
        if((r.right>W+2||r.left<-2)&&r.width<W*3&&el.children.length===0){
          let clipped=false;for(let a=el.parentElement;a&&a!==doc.body;a=a.parentElement){const ox=w.getComputedStyle(a).overflowX;if(ox!=='visible'){const ar=a.getBoundingClientRect();if(ar.right<=W+2&&ar.left>=-2){clipped=true;break;}}}
          // skip hidden off-canvas (translated drawers) that are fully outside
          if(!clipped&&!(r.left>=W||r.right<=0))out.offscreen.push(label(el)+' ['+Math.round(r.left)+'..'+Math.round(r.right)+']');
        }
        const tag=el.tagName;
        if(phone&&(tag==='BUTTON'||(tag==='A'&&el.href)||el.getAttribute('role')==='button'||(tag==='INPUT'&&/checkbox|radio/.test(el.type))||(tag==='SELECT'))&&r.right>0&&r.left<W&&r.bottom>0&&r.top<w.innerHeight){
          const m=Math.min(r.width,r.height);if(m<40){out.smallCount++;if(m<28)out.tinyCount++;if(out.small.length<25)out.small.push(label(el)+' '+Math.round(r.width)+'x'+Math.round(r.height));}
        }
        if((cs.overflow==='hidden'||cs.overflowX==='hidden'||cs.textOverflow==='ellipsis')&&el.scrollWidth>el.clientWidth+1&&el.clientWidth>0&&(el.innerText||'').trim()&&el.children.length<=2&&r.top<w.innerHeight&&r.bottom>0){
          if(out.clipped.length<25)out.clipped.push(label(el)+' sw'+el.scrollWidth+'>cw'+el.clientWidth);
        }
        if((cs.position==='fixed'||cs.position==='sticky')&&r.width>40&&r.height>10&&r.top<w.innerHeight&&r.bottom>0)out.fixed.push({l:label(el),pos:cs.position,z:cs.zIndex,r:[Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]});
      }
      out.offscreenCount=out.offscreen.length;out.offscreen=out.offscreen.slice(0,15);
      out.fixed=out.fixed.slice(0,20);
      out.text=(doc.body?doc.body.innerText:'').replace(/\s+/g,' ').slice(0,600);
      return out;
    }
    res.top=scan(document,window,0);res.top.text=res.top.text.slice(0,200);
    res.syncText=[...document.querySelectorAll('#syncStatus,#psSyncChip,.ps-sync-chip,[id*="SyncChip"],[class*="sync-state"]')].map(e=>(e.id||e.className)+':'+(e.innerText||'').replace(/\s+/g,' ').trim()).filter(Boolean).slice(0,5);
    res.sync=window.PSSync?{state:PSSync.state(),pending:PSSync.pending()}:null;
    for(const f of document.querySelectorAll('iframe')){
      if(!vis(f,window))continue;const r=f.getBoundingClientRect();
      try{const d=f.contentDocument;if(!d||!d.body)continue;const s=scan(d,f.contentWindow,r.left);s.id=f.id;s.src=(f.getAttribute('src')||'').slice(0,80);s.rect=[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];
        s.bodyScroll={sh:d.documentElement.scrollHeight,ch:d.documentElement.clientHeight};res.frames.push(s);}catch(e){res.frames.push({id:f.id,err:String(e)});}
    }
    return res;
  },{phone});
}

export function visibleFrameId(page){return page.evaluate(()=>{const f=[...document.querySelectorAll('iframe')].find(f=>{const r=f.getBoundingClientRect();return r.width>50&&r.height>50&&getComputedStyle(f).display!=='none'&&getComputedStyle(f).visibility!=='hidden';});return f?f.id:null;});}
