import assert from 'node:assert/strict';
import {startFixture,openApp,WT} from '../fixtures/team-app.mjs';
const engine=process.env.PS_BROWSER_ENGINE||'chromium',fx=await startFixture(),browsers={};
const rec=fx.db.get(WT+'|scout_tool_v1'),seed=JSON.parse(rec.v);seed.positions.push({id:'pos_old',name:'OLD',targets:{}});seed.meta.depthRows=[['pos_old','pos_CM']];rec.v=JSON.stringify(seed);
try{
 const {page}=await openApp(fx,'desktop',{browsers});
 async function open(){await page.locator('#appSeg [data-team-hub]').click();await page.evaluate(()=>document.querySelector('#teamNav [data-team-key="players"]').click());const f=await(await page.waitForSelector('#fScout')).contentFrame();await f.getByRole('button',{name:'포지션',exact:true}).click();await f.locator('#pwTeam .pw-depth-pitch').waitFor();await f.waitForFunction(()=>!scoutReadOnlyLoad&&teEditable());return f;}
 let f=await open();
 await f.evaluate(()=>{if(!data.positions.some(p=>p.id==='pos_old'))data.positions.push({id:'pos_old',name:'OLD',targets:{}});data.meta.depthRows=[['pos_old','pos_CM']];save();renderTeam();});
 await f.locator('#pwTeam [data-pw-slot="pos_old"]').waitFor();
 async function remove(id,cancel=false){if(!await f.locator('#pwTeam [data-pw-posmenu]').count()){if(await f.locator('#pwTeam [data-pw-action="tools"]').isVisible())await f.locator('#pwTeam [data-pw-action="tools"]').click();await f.locator('#pwTeam [data-pw-action="layout"]').click();}await f.locator('#pwTeam [data-pw-posmenu="'+id+'"]').click();await f.locator('.pw-position-menu button').filter({hasText:'포지션 삭제'}).click();await f.getByRole('button',{name:cancel?'취소':'확인',exact:true}).last().click();}
 const before=await f.evaluate(()=>({n:data.players.length,cm:data.players.filter(p=>p.type!=='target'&&p.posId==='pos_CM').map(p=>p.id)}));
 await remove('pos_old',true);assert.equal(await f.locator('#pwTeam [data-pw-slot="pos_old"]').count(),1,'cancel keeps the empty card');
 await remove('pos_old');await f.locator('#pwTeam [data-pw-slot="pos_old"]').waitFor({state:'detached'});
 await remove('pos_CM');await f.locator('#pwTeam [data-pw-slot="pos_CM"]').waitFor({state:'detached'});
 const after=await f.evaluate(()=>({n:data.players.length,positions:data.positions.map(p=>p.id),loose:data.players.filter(p=>!p.posId).map(p=>p.id),hidden:data.meta.depthHiddenTeam}));
 assert.equal(after.n,before.n);assert.ok(after.positions.includes('pos_CM'));assert.ok(before.cm.every(id=>after.loose.includes(id)));assert.ok(after.hidden.includes('pos_old'));
 await page.waitForTimeout(1500);await page.reload();f=await open();
 await f.waitForFunction(()=>data.meta.depthHiddenTeam?.includes('pos_CM'));assert.equal(await f.locator('#pwTeam [data-pw-slot="pos_CM"]').count(),0,'deleted card stays removed after reload');
 console.log(JSON.stringify({engine,test:'roster-depth-delete-3426',passed:true}));
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
