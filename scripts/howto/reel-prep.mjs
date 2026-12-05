// 릴스 «경기 준비» — node scripts/howto/reel-prep.mjs <out.mp4>
import {runReel} from './reel.mjs';
const OPP={oppConclusion:'좌측 뒷공간이 열린다 — 7번 침투를 반복한다',oppAttack:'골킥은 짧게, 6번을 거쳐 왼쪽으로 전개',oppDefense:'4-4-2 미드블록 — 측면에서 압박 시작',oppAttackTransition:'9번이 등지고 받고 양 윙이 뒷공간으로',oppDefenseTransition:'잃으면 바로 5초 압박'};
await runReel({name:'reel-prep',title:'경기 준비',kicker:'PROCESS STUDIO · 경기 02',
 pre:async({page})=>{   // 상대 분석을 미리 적어 둔다 — 게임플랜 옆에 비치는 모습을 보이려고
  await page.locator('#appSeg [data-team-hub]').click();await page.locator('#teamNav [data-team-key="match"]').click();
  const f=await (await page.waitForSelector('#fScout',{state:'attached'})).contentFrame();
  await f.locator('.mr-hit').last().click();await f.locator('[data-match-step="opp"]').click();
  for(const [k,v] of Object.entries(OPP)){const t=f.locator('[data-match-field="'+k+'"]');await t.click();await page.keyboard.type(v);}
  await page.waitForTimeout(1200);await f.locator('#matchSaveBtn').click();await page.waitForTimeout(1500);
  await page.locator('#teamNav [data-team-key="today"]').click();await page.waitForTimeout(1200);},
 body:async({page,team,on,write,cap,wait,shot,clickOn})=>{
  cap('«팀 운영» › «경기» › «02 경기 준비»');await wait(500);
  const f=await team('match');await f.locator('.mr-hit').first().waitFor();await wait(1200);
  await clickOn(f.locator('.mr-hit').last());await f.locator('[data-match-step="prep"]').waitFor();await wait(900);
  await clickOn(f.locator('[data-match-step="prep"]'));await wait(1200);await shot(1);
  cap('«게임플랜» — 상대 분석이 옆에 비칩니다');
  await write(f.locator('[data-match-field="attack"]'),'왼쪽에서 시작 — 7번 뒷공간으로 바로');
  await write(f.locator('[data-match-field="defense"]'),'중앙을 닫고 측면으로 몰아 압박');
  await write(f.locator('[data-match-field="attackTransition"]'),'되찾으면 첫 패스는 전방으로');await wait(500);await shot(2);
  cap('«선수별 경기 준비» — 선수마다 역할 한 줄');
  await on(f.locator('[data-match-person="vp07"]:visible').first());await wait(500);
  await write(f.locator('#matchPrepIndividualMessage'),'상대 11번을 맡는다 — 안쪽을 먼저 닫고 바깥으로');await wait(600);await shot(3);
  cap('«＋ 새 미팅» — 포메이션을 고르면 미팅 자료가 만들어집니다');
  await on(f.locator('[data-mm-new]').first());await wait(2500);await shot(4);
  const b=await (await page.waitForSelector('#fBoard',{state:'attached'})).contentFrame();
  const go=b.locator('#psMeetForm button',{hasText:'이대로 만들기'});
  if(await go.count()){await clickOn(go);await wait(3200);await shot(5);}
}});
