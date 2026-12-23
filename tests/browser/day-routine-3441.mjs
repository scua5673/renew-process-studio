import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {startFixture,openApp,ready,OUT,WT} from '../fixtures/team-app.mjs';

// 3.441 — 하루 일과: 팀 운영 › 오늘 맨 위 카드(적은 줄 + 팀 일정에서 온 줄) · 고치는 창 · 주 전체 · 공지 문서의 routine 칸.
// 합성 팀만 쓴다(가상 테스트 FC). 실제 팀 자료 없음.
const engine=process.env.PS_BROWSER_ENGINE||'chromium',KEY='cs_team_notice_v1';
const browsers={},report={engine,stage:'init',passed:false};
const write=()=>fs.writeFileSync(path.join(OUT,'day-routine-3441.json'),JSON.stringify(report,null,2)+'\n');
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
let fx,context;
try{
  fx=await startFixture();
  fx.db.set(WT+'|'+KEY,{workspace_id:WT,k:KEY,cupd:1000,updated_by:'11111111-1111-4111-8111-111111111111',
    v:JSON.stringify({items:[{id:'n1',text:'가상 공지 한 줄',at:Date.now()-1000,by:'가상 코치',pin:false}],routine:{v:1,days:{[today]:[{t:'22:30',w:'소등 <img src=x onerror="window.rtXss=1">'},{t:'06:40',w:'가상 기상',n:'가상 숙소'}]},tpls:[]}})});
  let page;({page,context}=await openApp(fx,engine==='webkit'?'ipad':'desktop',{browsers}));
  await ready(page);
  report.stage='open-team';
  await page.locator('#appSeg [data-team-hub]:visible').first().click();
  const frame=await(await page.waitForSelector('#fScout')).contentFrame();
  await frame.waitForSelector('#ckHome .psrt',{timeout:30000});
  report.stage='card';
  const card=await frame.evaluate(()=>{const c=document.querySelector('#ckHome .psrt'),home=document.getElementById('ckHome');
    return {first:home.firstElementChild===c||home.querySelector('.psrt,.ck-top')===c,rows:[...c.querySelectorAll('.psrt-rows li')].map(li=>({t:li.querySelector('.psrt-t').textContent,w:li.querySelector('.psrt-w').textContent,main:li.classList.contains('psrt-main')})),
      xss:!!window.rtXss,img:c.querySelectorAll('img').length,edit:!!c.querySelector('[data-psrt="edit"]'),over:document.documentElement.scrollWidth-innerWidth};});
  report.card=card;
  assert.ok(card.first,'the routine card comes before the session card');
  assert.equal(card.xss,false);assert.equal(card.img,0,'row text is escaped');
  assert.ok(card.rows.length>=3,'two written rows plus the schedule row');
  assert.equal(card.rows[0].t,'06:40','rows are in time order');
  assert.ok(card.rows.some(r=>r.main),'the team schedule row is the highlighted one');
  assert.ok(card.over<=1,'no horizontal overflow');
  report.stage='editor';
  await frame.locator('.psrt [data-psrt="edit"]').click();
  await frame.waitForSelector('#psrtEditor');
  assert.ok(await frame.locator('#psrtEditor .psrt-er.psrt-lock').count()>=1,'the schedule row is shown locked');
  await frame.locator('#psrtEditor [data-psrt-e="paste"]').click();
  await frame.locator('#psrtPaste textarea').fill('시간\t일정\t비고\n18:30\t가상 저녁식사\t\n21:30\t각 방 점호 / 청소 시작\t폰 제출\n');
  await frame.locator('#psrtEditor [data-psrt-e="pasteok"]').click();
  assert.equal(await frame.locator('#psrtRows .psrt-er').count(),4,'pasted rows join the written rows, header dropped');
  assert.deepEqual(await frame.locator('#psrtRows .psrt-er').first().locator('select.psrt-in-g option').allTextContents(),['전체','A팀','B팀'],'the audience choices are the team groups');
  await frame.locator('#psrtRows .psrt-er').nth(2).locator('select.psrt-in-g').selectOption('B팀');
  await frame.locator('#psrtEditor [data-psrt-e="save"]').click();
  await frame.waitForSelector('#psrtEditor',{state:'detached'});
  report.stage='saved';
  const saved=await frame.evaluate(k=>JSON.parse(localStorage.getItem(k)),KEY);
  assert.equal(saved.items.length,1,'the notice list is untouched');
  assert.deepEqual(saved.routine.days[today].map(r=>r.t),['06:40','18:30','21:30','22:30']);
  assert.equal(saved.routine.days[today][2].n,'폰 제출');
  assert.equal(saved.routine.days[today][2].g,'B팀');assert.equal(saved.routine.days[today][2].gk,'B팀');
  assert.equal(await frame.locator('#ckHome .psrt-rows .psrt-g').innerText(),'B팀','the chip shows on the card');
  assert.equal(await frame.locator('#ckHome .psrt-rows li').count(),card.rows.length+2,'the card redraws with the new rows');
  assert.equal(await frame.locator('#ckNotice .ntc-ls li').count(),1,'the notice strip still shows its item');
  await page.waitForFunction(()=>window.PSSync&&!PSSync.pending().count,null,{timeout:30000});
  // pending() may still be empty between the frame write and the debounced push.
  // Require the receiving team's document as well as the original write assertion.
  const received=()=>JSON.parse(fx.db.get(WT+'|'+KEY).v).routine.days[today];
  const deadline=Date.now()+10000;
  while(received().length!==4&&Date.now()<deadline)await page.waitForTimeout(100);
  assert.deepEqual(received(),saved.routine.days[today]);
  const sent=fx.writes.filter(w=>w.k===KEY).pop();
  assert.ok(sent&&JSON.parse(sent.v).routine.days[today].length===4,'the routine reaches the server inside the notice document');
  report.stage='week';
  await frame.locator('.psrt [data-psrt="week"]').click();
  assert.equal(await frame.locator('#ckHome .psrt-week .psrt-col').count(),7);
  assert.equal(await frame.locator('#ckHome .psrt-week .psrt-today').count(),1);
  await frame.locator('#ckHome .psrt-week .psrt-col').nth(5).click();   // 토 — 가상 상대 FC 경기
  await frame.waitForFunction(()=>/토/.test(document.querySelector('#ckHome .psrt-hd b').textContent));
  if(new Date(today+'T00:00:00Z').getUTCDay()!==6)assert.ok(await frame.locator('#ckHome .psrt-rows li.psrt-m').count()>=1,'the match day shows its match row');
  report.passed=true;
}finally{write();if(context)await context.close();if(fx)await fx.close();for(const b of Object.values(browsers))await b.close().catch(()=>{});}
