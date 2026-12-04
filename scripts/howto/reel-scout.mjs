// 릴스 «스카우팅 명단 만들기» — node scripts/howto/reel-scout.mjs <out.mp4>
import {runReel} from './reel.mjs';
await runReel({name:'reel-scout',title:'스카우팅 명단 만들기',body:async({page,team,on,write,cap,wait,shot,clickOn,type})=>{
  cap('«팀 운영» › «스카우팅»을 엽니다');await wait(500);
  const f=await team('scouting');await f.locator('button',{hasText:'후보 등록'}).first().waitFor();await wait(1500);
  cap('«＋ 후보 등록» — 이름 · 소속 · 포지션만');
  await clickOn(f.locator('[data-pw-action="add"]:visible').first());await f.locator('#mqName').waitFor();await wait(500);
  await write(f.locator('#mqName'),'서지훈',110);
  await write(f.locator('#mqClub'),'가상 유나이티드 U15',60);
  await clickOn(f.locator('#mqPos button',{hasText:/^LW$/}));await wait(300);await shot(1);
  await clickOn(f.locator('#mqAdd'));await wait(1600);await shot(2);
  if(await f.locator('#mqName').isVisible().catch(()=>false)){await clickOn(f.locator('#mqCancel'));await wait(600);}
  cap('«＋ 여러 명» — 후보 목록을 통째로 붙여 넣기');
  await clickOn(f.locator('button:visible',{hasText:'여러 명'}).first());
  const sheet=f.locator('.pw-bulk-overlay');await sheet.waitFor();await wait(700);
  await clickOn(sheet.locator('.pw-bulk-row [data-f="name"]').first());
  await sheet.locator('.pw-bulk-row [data-f="name"]').first().evaluate(el=>{const dt=new DataTransfer();dt.setData('text/plain','오태양\tRW\t가상 FC U15\t7\n문건우\tCM\t가상 시티 U15\t8\n배준혁\tLB\t가상 중학교\t3\n임도현\tCB\t가상 FC U15\t5');el.focus();el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
  await wait(1700);await shot(3);
  await clickOn(sheet.locator('[data-ok]'),600);await wait(2200);await shot(4);
  cap('포지션마다 후보가 쌓입니다 — 이름을 누르면 프로필');
  const nm=f.locator('#pwScout .pw-depth-name, .pw-depth-name').filter({hasText:'오태양'}).first();
  await on(nm);await wait(2000);await shot(5);
  cap('확정한 후보는 «선수단 › ＋ 선수»에서 불러옵니다');
  await clickOn(f.locator('button:visible',{hasText:/^닫기$/}).first());await wait(2600);await shot(6);
}});
