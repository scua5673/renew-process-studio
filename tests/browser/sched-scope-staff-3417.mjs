import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES,A,WT} from '../fixtures/team-app.mjs';
// 3.417 — 제보 d78d27f4: 권한 창에서 «일정»을 지정받은 코칭스태프는 일정 잠금(schedEdit — 기본 «운영진만»)과 상관없이 일정을 고친다.
// 합성 팀(주인 아님 · 코치). ① scopes 에 schedule → 안 막힘 · 띠 없음 · 고친 일정이 서버에 올라감 ② schedule 없는 코치 → 예전처럼 막힘 · 서버 그대로.
const engine=process.env.PS_BROWSER_ENGINE||'chromium',size=process.env.PS_SIZE||(engine==='webkit'?'ipad':'desktop');
if(engine==='chromium'){SIZES.ipad.engine='chromium';SIZES.phone.engine='chromium';}
const out={engine,size,passed:false,steps:[]},browsers={};
async function run(scopes){
  const fx=await startFixture({teamRole:'member'});
  try{
    const row=fx.db.get(WT+'|cs_perms_v1');
    row.v=JSON.stringify({v:1,defaultRole:'player',staffEdit:'view',members:{[A]:scopes?{role:'staff',scopes}:{role:'staff'}}});
    const {page}=await openApp(fx,size,{browsers}),phone=size==='phone';
    await page.waitForTimeout(2500);
    await page.evaluate(ph=>{document.querySelector('#appSeg [data-team-hub]').click();const b=document.querySelector(ph?'#teamBottom [data-tb="training"]':'#teamNav [data-team-key="training"]');if(b)b.click();},phone);
    const pf=await (await page.waitForSelector('#fProcess',{state:'attached'})).contentFrame();
    await pf.waitForFunction(()=>typeof week!=='undefined'&&week&&week.length===7&&typeof schedEditBlocked==='function'&&window.PSPerms&&!!localStorage.getItem('cs_perms_v1'),null,{timeout:30000});
    await page.waitForTimeout(1500);
    const st=await pf.evaluate(()=>({role:PSPerms.role(),can:PSPerms.canEdit('schedule'),sched:PSPerms.sched(),blocked:schedEditBlocked(),ro:document.body.classList.contains('ps-player-schedule'),
      bar:/일정은 운영진만 편집할 수 있어요/.test(document.body.innerText),lock:(JSON.parse(localStorage.getItem('cs_perms_v1'))||{}).schedEdit||null}));
    const mark='SCOPE-'+Date.now();
    const di=await pf.evaluate(m=>{const i=week.findIndex(d=>(d.trainings||[]).length);week[i].trainings[0].note=m;try{save();}catch(e){return 'ERR '+e.message;}return i;},mark);
    let up=false;
    for(let i=0;i<24&&!up;i++){await page.waitForTimeout(500);up=String((fx.db.get(WT+'|process_coach_v1')||{}).v||'').includes(mark);
      if(i===4)await page.evaluate(()=>{try{PSSync.syncNow('test');}catch(_){}});}
    return {st,di,up};
  }finally{await fx.close();}
}
try{
  const a=await run(['board','schedule']);out.steps.push({scoped:a});
  assert.deepEqual(a.st,{role:'staff',can:true,sched:true,blocked:false,ro:false,bar:false,lock:null},'«일정» 지정 코치 '+JSON.stringify(a));
  assert.equal(a.up,true,'고친 일정이 서버에 올라간다 '+JSON.stringify(a));
  const b=await run(null);out.steps.push({plain:b});
  assert.equal(b.st.blocked,true,'지정 없는 코치는 잠금 그대로 '+JSON.stringify(b));
  assert.equal(b.st.ro,true);assert.equal(b.st.bar,true);
  assert.equal(b.up,false,'막힌 코치의 편집은 서버에 안 올라간다');
  out.passed=true;
}catch(e){console.error(e);out.error=String(e&&e.message||e);process.exitCode=1;}
finally{for(const b of Object.values(browsers))await b.close().catch(()=>{});console.log(JSON.stringify(out));}
