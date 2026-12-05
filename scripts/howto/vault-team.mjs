// «팀 등록» 영상 — node scripts/howto/vault-team.mjs <out.mp4>
import {runVault} from './vault.mjs';
await runVault({name:'vault-team',title:'팀 등록',pick:'팀 등록',body:async({page,f,shot,dump,wait,click,drag,clickOn,cap,type})=>{
  await wait(1200);
  const a=page.frames().find(x=>/analysis\.html/.test(x.url()));
  cap('«＋ 팀 등록» — 팀 이름을 적습니다');
  await clickOn(a.locator('#addTeam'));await wait(800);
  await clickOn(a.locator('#teamName'));await type('한빛 FC');await wait(300);
  cap('유니폼 색과 무늬를 고릅니다');
  const sel=a.locator('#kitFields select').first();
  await clickOn(sel);await wait(300);await page.keyboard.press('Escape');
  const opts=await sel.evaluate(s=>[...s.options].map(o=>o.value+':'+o.textContent));if(process.env.DBG)console.log(opts);
  await sel.selectOption({index:1});await wait(700);await shot(2);
  cap('«명단 한 번에 붙여넣기» — 번호, 이름, 포지션');
  await a.locator('#rosterImport').scrollIntoViewIfNeeded();await wait(400);
  await clickOn(a.locator('#rosterImport summary'));await wait(500);
  await a.locator('#rosterText').scrollIntoViewIfNeeded();await wait(300);
  await clickOn(a.locator('#rosterText'));
  await a.locator('#rosterText').evaluate(el=>{el.value='1, 김도윤, GK\n2, 박서준, RB\n4, 이하준, CB\n5, 최시우, CB\n3, 정지호, LB\n6, 강민재, DM\n8, 윤건우, CM\n10, 조유찬, AM\n7, 임선우, RW\n9, 한지후, ST\n11, 오태윤, LW';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await wait(900);await shot(3);
  await a.locator('#previewRoster').scrollIntoViewIfNeeded();await clickOn(a.locator('#previewRoster'));await wait(900);
  await a.locator('#appendRoster').scrollIntoViewIfNeeded();await clickOn(a.locator('#appendRoster'));await wait(1000);await shot(4);
  cap('선수 줄에서 사진 · 번호 · 포지션을 고칠 수 있습니다');
  await a.locator('#playerRows').scrollIntoViewIfNeeded();await wait(600);
  await page.mouse.wheel(0,260);await wait(1400);await shot(5);
  cap('«저장» — 작전판 «저장 팀 불러오기»에서 바로 씁니다');
  const sv=a.locator('#teamForm button.primary');await sv.scrollIntoViewIfNeeded();await wait(500);
  await clickOn(sv,600);await wait(2600);await shot(6);
}});
