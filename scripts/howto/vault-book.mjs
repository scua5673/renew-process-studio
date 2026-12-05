// «패턴북 만들기» 영상 — node scripts/howto/vault-book.mjs <out.mp4>
import {runVault} from './vault.mjs';
await runVault({name:'vault-book',title:'패턴북 만들기',pick:'패턴북',body:async({page,f,shot,dump,save,wait,click,drag,clickOn,cap,type})=>{
  const tok=async(team,num)=>{const b=await f.evaluate(([team,num])=>{const p=state.players.find(p=>p.team===team&&String(p.num)===String(num));const el=p&&document.querySelector('#tokenLayer [data-id="'+p.id+'"]');if(!el)return null;const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];},[team,num]);
    if(!b)throw new Error('no token '+team+num);const fb=await(await page.$('#fBoard')).boundingBox();return [b[0]+fb.x,b[1]+fb.y];};
  cap('국면 지도에서 «＋ 첫 시퀀스» — 빌드업 칸에 만듭니다');await wait(900);
  await clickOn(f.locator('button.bkm-add').first(),700);await wait(1500);
  cap('시퀀스 이름과 팀이 외치는 신호를 적습니다');
  await clickOn(f.locator('#bkName'));await page.keyboard.press('Control+A');await type('오른쪽 3자 빌드업');
  await clickOn(f.locator('#bkCall'));await type('오른쪽!');await wait(400);await shot(2);
  cap('보드 설정 › 배치 — 포메이션으로 선수를 놓습니다');
  await clickOn(f.locator('#viewBtn'));await wait(700);
  await clickOn(f.locator('#cmd-board-settings-form-tab'));await wait(500);
  await clickOn(f.locator('button.eh-f',{hasText:'4-3-3'}).nth(0));await wait(300);
  await clickOn(f.locator('#ehGo'));await wait(900);
  await clickOn(f.locator('#cmd-board-settings-close')).catch(()=>{});await wait(600);await shot(3);
  cap('장면 줄 «＋» — 장면마다 선수를 옮깁니다');
  await clickOn(f.locator('#ps-df-anim'));await wait(600);
  await clickOn(f.locator('#animAdd'));await wait(700);
  for(const [n,dx,dy] of [[2,70,-30],[8,60,40],[7,90,20]]){const p=await tok('blue',n);await drag(p[0],p[1],p[0]+dx,p[1]+dy,600);}
  await clickOn(f.locator('#animAdd'));await wait(700);
  for(const [n,dx,dy] of [[7,80,-40],[9,70,30],[2,60,0]]){const p=await tok('blue',n);await drag(p[0],p[1],p[0]+dx,p[1]+dy,600);}
  await wait(400);await shot(4);await dump('#bkPane button, .bk-side button, [id^=bk]');
  cap('▶ 재생 — 단계대로 차례로 보여 줍니다');
  await clickOn(f.locator('#animPlay'));await wait(3600);await shot(5);
  cap('«저장» — 보관함에 패턴북으로 담깁니다');
  await save('우리 팀 패턴북');
}});
