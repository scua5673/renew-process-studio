// 릴스 «선수 명단 만들기» — node scripts/howto/reel-roster.mjs <out.mp4>
import path from 'node:path';import fs from 'node:fs';
import {startFixture,openApp,SIZES} from '../../tests/fixtures/team-app.mjs';
import {recorder,build,W,H} from './rec.mjs';import {buildReel,RW,RH} from './reel.mjs';const TALL=!!process.env.TALL;
const out=path.resolve(process.argv[2]||'reel-roster.mp4'),tmp=out.replace(/\.mp4$/,'')+'-frames',DBG=process.env.DBG;
SIZES.desktop.ctx={viewport:TALL?{width:RW,height:RH}:{width:W,height:H},deviceScaleFactor:1};
const fx=await startFixture(),browsers={};let code=0;
try{const {page}=await openApp(fx,'desktop',{browsers}),origin=new URL(page.url()).origin;
  await page.waitForTimeout(3000);
  const shot=n=>DBG?page.screenshot({path:path.join(path.dirname(out),'dbr-'+n+'.png')}):0;
  await page.addStyleTag({content:'#psSyncStrip{visibility:hidden}'});
  const R=await recorder(page,tmp),{wait,clickOn,cap,type,at,drag}=R;
  cap('«팀 운영» › «선수단»을 엽니다');await wait(500);
  await clickOn(page.locator('#appSeg [data-team-hub]'),600);await wait(600);
  await clickOn(page.locator('#teamNav [data-team-key="players"]'),600);
  const f=await (await page.waitForSelector('#fScout',{state:'attached'})).contentFrame();
  await f.locator('#pwTeam .pw-depth-pitch').waitFor();await wait(1600);await shot(1);
  cap('«＋ 선수 › 바로 넣기» — 번호 · 이름 치고 Enter');
  await clickOn(f.locator('#pwAddMenu'));await f.locator('#psPickPop').waitFor();await wait(500);
  await clickOn(f.locator('#psPickPop button',{hasText:'바로 넣기'}));
  const qa=f.locator('#pwTeam [data-pw-qa]');await qa.waitFor();await wait(700);
  const num=qa.getByRole('textbox',{name:'새 선수 등번호'}),name=qa.getByRole('textbox',{name:'새 선수 이름'});
  for(const [n,s] of [['30','강민재'],['31','이서준']]){await clickOn(num);await type(n);await clickOn(name,300);await type(s,110);await page.keyboard.press('Enter');await wait(1100);}
  await shot(2);
  cap('«여러 명 붙여 넣기» — 명단을 통째로');
  await clickOn(f.locator('#pwAddMenu'));await f.locator('#psPickPop').waitFor();await wait(500);
  await clickOn(f.locator('#psPickPop button',{hasText:'여러 명 붙여 넣기'}));
  const sheet=f.locator('.pw-bulk-overlay');await sheet.waitFor();await wait(700);
  await clickOn(sheet.locator('.pw-bulk-row [data-f="name"]').first());
  await sheet.locator('.pw-bulk-row [data-f="name"]').first().evaluate(el=>{const dt=new DataTransfer();dt.setData('text/plain','박도윤\tCB\tA팀\t24\n최하준\tCM\tA팀\t26\n정시우\tRW\tB팀\t27\n한지호\tGK\tB팀\t21');el.focus();el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
  await wait(1700);await shot(3);
  await clickOn(sheet.locator('[data-ok]'),600);await wait(1800);await shot(4);
  cap('조 · 학년은 줄에서 바로 바꿉니다');
  const row=f.locator('#pwTeam .pw-table tbody tr:not(.pw-grouphead)').first();
  const cg=row.locator('[data-pw-cellgrp]');
  if(await cg.count()){await clickOn(cg.first());await f.locator('#psPickPop').waitFor();await wait(600);await shot('5a');
    await clickOn(f.locator('#psPickPop button',{hasText:'B팀'}).first());await wait(1500);}
  await shot(5);
  cap('«포지션» — 이름을 끌어 자리와 순서를 정합니다');
  await clickOn(f.locator('#pwTeam [data-pw-view="depth"]'));await f.locator('#pwTeam .pw-depth-pitch').waitFor();await wait(1400);
  const src=f.locator('#pwTeam .pw-depth-slot[data-pw-slot="pos_CM"] .pw-depth-name').last(),dst=f.locator('#pwTeam .pw-depth-slot[data-pw-slot="pos_AM"]');
  const [x1,y1]=await at(src),[x2,y2]=await at(dst,0,30);await drag(x1,y1,x2,y2,900);await wait(2400);await shot(6);
  const rec=await R.stop();
  const o={out,title:'선수 명단 만들기',target:27,origin},r=TALL?await buildReel(page,rec,{...o,kicker:'PROCESS STUDIO · 팀 운영',poster:out.replace(/\.mp4$/,'.jpg')}):await build(page,rec,o);
  console.log(JSON.stringify({out,...r,real:rec.end/1000,size:fs.statSync(out).size}));
  if(!DBG)fs.rmSync(tmp,{recursive:true,force:true});
}catch(e){console.error(e);code=1;}finally{for(const b of Object.values(browsers))await b.close();process.exit(code);}
