// 릴스 «경기 리뷰» — node scripts/howto/reel-review.mjs <out.mp4>
import {runReel} from './reel.mjs';
await runReel({name:'reel-review',title:'경기 리뷰',kicker:'PROCESS STUDIO · 경기 03',body:async({page,team,on,write,cap,wait,shot,clickOn})=>{
  cap('«팀 운영» › «경기» › «03 경기 리뷰»');await wait(500);
  const f=await team('match');await f.locator('.mr-hit').first().waitFor();await wait(1200);
  await clickOn(f.locator('.mr-hit').last());await f.locator('[data-match-step="review"]').waitFor();await wait(900);
  await clickOn(f.locator('[data-match-step="review"]'));await wait(1000);
  cap('«＋ 득점» · «＋ 실점» — 누르면 점수가 올라갑니다');
  await clickOn(f.locator('[data-mgq="us"]'));await wait(700);await clickOn(f.locator('[data-mgq="them"]'));await wait(700);await clickOn(f.locator('[data-mgq="us"]'));await wait(900);await shot(1);
  cap('득점자와 전 · 후반은 칩으로 고릅니다');
  await on(f.locator('.mgq-chip:visible',{hasText:'가상 선수 16'}).last());await wait(500);
  await on(f.locator('[data-half="2"]:visible').last());await wait(900);await shot(2);
  cap('한 줄 요약 · 잘된 점 · 개선할 점');
  await write(f.locator('[data-match-field="resultSummary"]'),'후반 압박이 살아나며 2:1 역전');
  await write(f.locator('[data-match-field="reviewGood"]'),'되찾은 뒤 첫 패스가 전방으로 나갔다');
  await write(f.locator('[data-match-field="reviewImprove"]'),'세트피스 수비에서 2선 마크를 놓쳤다');await wait(500);await shot(3);
  cap('국면마다 점수를 매깁니다');
  for(const [i,n] of [[0,8],[1,6],[2,7]]){const b=f.locator('button[aria-label="'+n+'점"]').nth(i);if(await b.count()){await on(b);await wait(350);}}
  await wait(600);await shot(4);
  cap('«훈련 과제 추가» — 리뷰가 다음 훈련으로 이어집니다');
  await on(f.locator('#matchTrainingOpen'));await wait(2600);await shot(5);
}});
