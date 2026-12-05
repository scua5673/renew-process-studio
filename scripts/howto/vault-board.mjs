// «작전판 만들기» 영상 — node scripts/howto/vault-board.mjs <out.mp4>
import {runVault} from './vault.mjs';
await runVault({name:'vault-board',title:'작전판 만들기',pick:'작전판',body:async({page,f,shot,dump,save,wait,click,drag,clickOn,cap,type,at})=>{
  cap('«포메이션으로 시작» — 두 팀을 한 번에 놓습니다');
  await clickOn(f.locator('#ehDoor'));await wait(900);
  await clickOn(f.locator('button.eh-f',{hasText:'4-3-3'}).nth(0));await wait(300);
  await clickOn(f.locator('button.eh-f',{hasText:'4-4-2'}).nth(1));await wait(400);
  await clickOn(f.locator('#ehGo'));await wait(1200);await shot(2);
  const tok=async(team,num)=>{const b=await f.evaluate(([team,num])=>{const p=state.players.find(p=>p.team===team&&String(p.num)===String(num));const el=p&&document.querySelector('#tokenLayer [data-id="'+p.id+'"]');if(!el)return null;const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];},[team,num]);
    if(!b)throw new Error('no token '+team+num);const fb=await(await page.$('#fBoard')).boundingBox();return [b[0]+fb.x,b[1]+fb.y];};
  if(process.env.DBG)console.log(await f.evaluate(()=>({n:state.players.length,sample:state.players.slice(0,3),tok:document.querySelector('#tokenLayer').firstElementChild.outerHTML.slice(0,200)})));
  cap('화살표로 패스와 움직임을 그립니다');
  await clickOn(f.locator('#ps-command-dock [data-df-group="arrow"]'));await wait(400);
  const a=await tok('blue',8),b=await tok('blue',7);
  await drag(a[0]+14,a[1]-8,b[0]-16,b[1]+10,800);await wait(300);
  await drag(b[0]+16,b[1],b[0]+120,b[1]+30,700);await wait(500);await shot(3);
  await clickOn(f.locator('#ps-command-dock button.on').first()).catch(()=>{});
  cap('애니메이션 — 장면을 더하고 선수를 옮깁니다');
  await clickOn(f.locator('#ps-df-anim'));await wait(600);
  await clickOn(f.locator('#ps-command-dock button[data-tool="move"]'));await wait(300);
  await clickOn(f.locator('#animAdd'));await wait(700);
  for(const [n,dx,dy] of [[7,120,30],[9,90,-40],[11,110,-20],[8,70,-30]]){const p=await tok('blue',n);await drag(p[0],p[1],p[0]+dx,p[1]+dy,600);}
  await wait(400);await shot(4);
  cap('▶ 재생 — 장면 사이를 이어 줍니다');
  await clickOn(f.locator('#animPlay'));await wait(2600);await shot(5);
  cap('«＋ 페이지»로 다른 상황을 이어 담습니다');
  await clickOn(f.locator('#bpAddPage'));await wait(1100);await shot(6);
  await clickOn(f.locator('button.bp-tab').first());await wait(900);
  cap('«저장» — 이름을 적으면 보관함에 담깁니다');
  await save('4-3-3 오른쪽 전개');
}});
