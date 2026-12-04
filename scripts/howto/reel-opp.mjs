// 릴스 «상대 분석» — node scripts/howto/reel-opp.mjs <out.mp4>
import {runReel} from './reel.mjs';
await runReel({name:'reel-opp',title:'상대 분석',kicker:'PROCESS STUDIO · 경기 01',body:async({page,team,on,write,cap,wait,shot,clickOn,at,drag})=>{
  cap('«팀 운영» › «경기»에서 경기를 고릅니다');await wait(500);
  const f=await team('match');await f.locator('.mr-hit').first().waitFor();await wait(1200);
  await clickOn(f.locator('.mr-hit').last());await f.locator('[data-match-step="opp"]').waitFor();await wait(1000);
  cap('«01 상대 분석» — 결론부터 한 줄');
  await clickOn(f.locator('[data-match-step="opp"]'));await wait(900);
  await write(f.locator('[data-match-field="oppConclusion"]'),'좌측 뒷공간이 열린다 — 7번 침투를 반복한다');await wait(500);await shot(1);
  cap('상대가 국면마다 어떻게 하는지 한 줄씩');
  await write(f.locator('[data-match-field="oppAttack"]'),'골킥은 짧게, 6번을 거쳐 왼쪽으로 전개');
  await write(f.locator('[data-match-field="oppDefense"]'),'4-4-2 미드블록 — 측면에서 압박 시작');
  await write(f.locator('[data-match-field="oppAttackTransition"]'),'9번이 등지고 받고 양 윙이 뒷공간으로');await wait(500);await shot(2);
  cap('«장면» 보드 — «상대 배치» · «우리 11»');
  await on(f.locator('#obFillOp'));await wait(900);await on(f.locator('#obFillUs'));await wait(1200);await shot(3);
  cap('선수를 끌어 놓고 «＋ 프레임» — «▶ 재생»으로 움직임까지');
  const tok=n=>f.locator('.mlb-tok.opp:not(.gk)').nth(n);
  const mv=async(n,dx,dy)=>{const [x,y]=await at(tok(n));await drag(x,y,x+dx,y+dy,600);};
  await on(f.locator('#obAddFrame'));await wait(600);
  await mv(8,-70,-30);await mv(9,-60,30);await mv(5,-40,0);await wait(400);await shot(4);
  await on(f.locator('#obPlay'));await wait(2800);await shot(5);
}});
