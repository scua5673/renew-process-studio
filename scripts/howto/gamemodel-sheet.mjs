// «게임모델 한 장» 영상(3.411) — node scripts/howto/gamemodel-sheet.mjs <out.mp4>
import {runReel} from './reel.mjs';
await runReel({name:'gamemodel-sheet',title:'게임모델 한 장',target:28,body:async({page,R,shot,on,cap,wait})=>{
  cap('«보관함» › «게임모델» — 한 장에서 답만 고릅니다');await wait(600);
  await page.evaluate(()=>document.querySelector('#appSeg [data-app="design"]').click());await wait(1500);await shot(0);
  let tab=null;for(const f of page.frames()){const l=f.getByText('게임모델',{exact:true});for(let i=0;i<await l.count();i++)if(await l.nth(i).isVisible()){tab=l.nth(i);break;}if(tab)break;}
  await R.clickOn(tab,700);
  const g=await (await page.waitForSelector('#fGameModel',{state:'attached'})).contentFrame();
  await g.locator('#gmSheet .gsh-cell').first().waitFor();await wait(1800);await shot(1);
  cap('공을 가졌을 때 — 그림 답 하나를 누릅니다');
  await on(g.locator('[data-gs-pick="ao:short"]'),700);await wait(1600);await shot(2);
  cap('원칙 · 작전판 · 언제 · 성공 기준이 같이 채워집니다');
  await page.mouse.move(640,420);await page.mouse.wheel(0,160);await wait(2600);await shot(3);
  cap('잃은 순간 · 상대 공 · 되찾은 순간도 하나씩');
  for(const k of ['dt','do','at']){const b=g.locator('[data-gs-cell="'+k+'"] .gsh-opt').first();await on(b,600);await wait(1300);}
  await shot(4);
  cap('«＋ 덧붙일 문장»이나 «직접 쓰기»로 우리 팀 말로');
  const chip=g.locator('#gmSheet [data-gs-add]').first();if(await chip.count()){await on(chip,600);await wait(1400);}
  await shot(5);
  cap('«내보내기» — 선수에게 보여 줄 자료로');
  await on(g.locator('#gmSheet [data-gs-export]'),700);await wait(2600);await shot(6);
}});
