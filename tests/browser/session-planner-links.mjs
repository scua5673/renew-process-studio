import assert from 'node:assert/strict';
import {startFixture,openApp,SIZES,WT} from '../fixtures/team-app.mjs';
const fx=await startFixture(),browsers={};
SIZES.phone.engine=process.env.PS_BROWSER_ENGINE||'chromium';
const record=fx.db.get(WT+'|process_coach_v1'),schedule=JSON.parse(record.v);
const week=schedule.weeks[0];
for(const i of [1,3]){
  week[i].trainings=['오전','오후'].map((slot,j)=>({slot,time:j?'16:00':'09:00',sessionPlan:{title:week[i].d+' '+slot},blocks:[]}));
  week[i].board={sched:'훈련'};week[i].rest=false;
}
week[2].off=true;week[2].board={sched:'OFF'};
record.v=JSON.stringify(schedule);
try{
  const {page}=await openApp(fx,'phone',{browsers});
  page.setDefaultTimeout(12000);
  const today=page.frameLocator('#fScout'),planner=page.locator('#ps-drill-week');
  await page.locator('#appSeg [data-team-hub]').tap();
  await today.locator('.pos-week-toggle').tap();
  await today.locator('.pc-date').nth(2).tap();
  assert.equal(await today.locator('.pc-config').count(),0);
  await today.locator('.pc-date').nth(1).tap();
  const afternoon=today.locator('.pc-session-line').filter({hasText:'화 오후'});
  await afternoon.locator('.pc-config').tap();
  async function verify(i,title){
    await planner.locator('.pw-day[aria-pressed=true][data-day="'+i+'"]').waitFor();
    await planner.locator('[data-op=session-select][aria-pressed=true]').filter({hasText:title}).waitFor();
  }
  await verify(1,'화 오후');
  await planner.locator('[data-op=home]').tap();
  const cal=await(await page.waitForSelector('#fProcess')).contentFrame();
  async function day(i){
    await cal.locator('#psPhSeg [data-sv=day]').tap();
    const current=await cal.evaluate(()=>wk*7+dayIdx);
    for(let n=0;n<Math.abs(current-i);n++)await cal.locator('#psPhBar [data-d="'+(current>i?'-1':'1')+'"]').tap();
  }
  await day(2);
  await cal.locator('#dayView .restoff').waitFor();
  assert.equal(await cal.locator('#dayView .ps-plan-link').count(),0);
  for(const slot of ['오전','오후']){
    await day(3);
    await cal.locator('.ps-daily-session').filter({hasText:'목 '+slot}).locator('button').tap();
    await verify(3,'목 '+slot);
    await planner.locator('[data-op=home]').tap();
  }
  console.log(SIZES.phone.engine,'375x812: Today Tue PM, daily Thu AM/PM, rest day hidden on both');
}finally{for(const browser of Object.values(browsers))await browser.close();await fx.close()}
