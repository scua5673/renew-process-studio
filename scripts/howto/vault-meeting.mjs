// «미팅 자료 만들기» 영상 — node scripts/howto/vault-meeting.mjs <out.mp4>
import {runVault} from './vault.mjs';
await runVault({name:'vault-meeting',title:'미팅 자료 만들기',pick:'미팅 자료',body:async({page,f,shot,dump,save,wait,click,drag,clickOn,cap,type})=>{
  await f.locator('#psMeetForm').waitFor();await wait(700);
  cap('종류 · 슬라이드 · 운동장을 고릅니다');
  const mf=t=>f.locator('#psMeetForm button',{hasText:new RegExp('^'+t+'$')}).first();
  await clickOn(mf('기본 자료 포함'),600);await wait(500);await shot('1b');
  await clickOn(mf('잔디'));await wait(300);
  await clickOn(mf('가로'));await wait(500);await shot(2);
  await clickOn(f.locator('#psMeetForm .mf-go'),600);await wait(2200);await shot(3);
  cap('슬라이드를 고르고 메모를 적습니다');
  await clickOn(f.locator('#ksStrip .ksc').nth(2));await wait(900);
  await clickOn(f.locator('#ksPoints'));await type('앞에서부터 압박 — 6초 안에 되찾기');await page.keyboard.press('Enter');await type('풀백은 하프라인 위에서 시작');await wait(500);await shot(4);
  cap('«운동장 편집» — 선수를 옮겨 장면을 고칩니다');
  await clickOn(f.locator('#ksEditPitch'));await wait(1500);await shot(5);
  await drag(1007,373,960,330,600);await drag(933,323,900,290,600);
  await clickOn(f.locator('#ps-command-dock [data-df-group="arrow"]'));await wait(300);
  await drag(1040,388,1010,300,700);await wait(500);await shot(6);
  cap('«페이지 보기»로 돌아와 전체를 확인합니다');
  await clickOn(f.locator('button.ksmode'));await wait(1600);await shot(7);
  cap('«저장» — «슬라이드쇼»로 바로 발표할 수 있습니다');
  await save('토요일 경기 미팅');
}});
