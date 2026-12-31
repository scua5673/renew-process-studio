import assert from 'node:assert/strict';
import {startFixture,openApp,SHOTS} from './fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},size=process.argv[2]||'desktop';
try{
 const {page,logs}=await openApp(fx,size,{browsers,dark:size==='ipad'});
 page.setDefaultTimeout(8500);
 const frame=await (await page.locator('#fBoard').elementHandle()).contentFrame();
 await page.locator('#appSeg [data-app="board"]:not([data-train])').click();
 await frame.waitForFunction(()=>window.__boardRestoreDone);
 const shot=async n=>{await page.waitForTimeout(200);await page.screenshot({path:SHOTS+'/'+size+'-'+n+'.png'})};
 const photo=frame.locator('#lk-photo'),upload=photo.locator('[data-upload]'),remove=photo.locator('[data-remove-photo]');
 const press=async el=>size==='ipad'?el.tap():el.click();
 const pick=async key=>press(frame.locator('#lk-tools [data-pick="'+key+'"]'+(key==='player'?'[data-team=blue]':'')));
 const add=async x=>{
  await pick('player');
  const el=frame.locator('svg#board'),rect=await el.boundingBox();
  const position={x:rect.width*x,y:rect.height*.5};
  if(size==='ipad')await el.tap({position});else await el.click({position});
  await pick('move');
 };
 const select=async i=>{
  const id=await frame.evaluate(i=>state.players[i].id,i);
  const el=frame.locator('#tokenLayer .token[data-id="'+id+'"]').first();
  const r=await el.boundingBox();
  if(size==='ipad')await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
  else await page.mouse.click(r.x+r.width/2,r.y+r.height/2);
  await frame.waitForFunction(i=>selectedPlayers(true).length===1&&selectedPlayers(true)[0]===state.players[i],i,{timeout:4500});
 };
 const image=async i=>frame.evaluate(i=>state.players[i]?.img||null,i);
 const crop=frame.locator('#tokenPhotoCrop');
 async function choose(color){
  // Synthetic PNG fixture, no real player photos or network access.
  const data=await page.evaluate(c=>{
   const canvas=document.createElement('canvas');canvas.width=230;canvas.height=180;
   const ctx=canvas.getContext('2d');ctx.fillStyle=c;ctx.fillRect(0,0,230,180);
   ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(115,63,32,0,Math.PI*2);ctx.fill();
   ctx.beginPath();ctx.arc(115,165,57,0,Math.PI*2);ctx.fill();
   return canvas.toDataURL().split(',')[1];
  },color);
  const photoMenu=frame.locator('.ps-sm-photo button').first();
  const [file]=await Promise.all([page.waitForEvent('filechooser'),press(await photoMenu.isVisible()?photoMenu:upload)]);
  await (await file).setFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
  await crop.waitFor();
 }
 async function apply(color,shortWindow=false){
  await choose(color);
  const viewport=page.viewportSize();
  if(shortWindow){
   await page.setViewportSize({...viewport,height:630});
   await frame.waitForFunction(()=>innerHeight<=630);
   assert.ok(await crop.locator('[data-save]').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight),'apply fits a short laptop window');
  }
  await crop.locator('input[type="range"]').first().evaluate(el=>{el.value='1.15';el.dispatchEvent(new Event('input',{bubbles:true}))});
  await press(crop.locator('[data-save]'));await crop.waitFor({state:'detached'});
  if(shortWindow)await page.setViewportSize(viewport);
 }
 await photo.waitFor();
 assert.ok(await upload.isDisabled());await shot('start');
 await add(.38);await add(.62);await select(0);
 assert.ok(await upload.isEnabled());await shot('selected');
 await apply('#225196',size==='desktop');
 const original=await image(0);assert.ok(original?.startsWith('data:image/png;base64,'));
 assert.equal(await image(1),null);
 assert.ok(await remove.isVisible());
 assert.equal(await frame.locator('#tokenLayer image[clip-path]').count(),1);
 await shot('photo');
 await choose('#108c55');await press(crop.locator('[data-cancel]'));assert.ok(await image(0)===original);
 await apply('#108c55');assert.ok((await image(0))!==original);
 const saved=await frame.evaluate(()=>captureSnap().players.map(t=>[t.id,t.img||null]));
 assert.ok(saved[0][1]);assert.equal(saved[1][1],null);
 const menuRemove=frame.locator('.ps-sm-photo button').last();
 await press(await menuRemove.isVisible()?menuRemove:remove);assert.equal(await image(0),null);assert.ok(await remove.isHidden());
 await press(frame.locator('#lk-tools [data-dock="undoBtn"]'));assert.ok(await image(0)===saved[0][1]);
 await press(frame.locator('#lk-tools [data-dock="redoBtn"]'));assert.equal(await image(0),null);
 await page.locator('#appSeg [data-app=home]').click();await page.locator('.pc-choices button[data-kind="train"]').click();
 await frame.locator('#editorModal.on').waitFor();
 await press(frame.locator('#lk-tabs [data-tab=tools]'));
 await add(.42);await select(0);await apply('#345d86');assert.ok(await image(0));await shot('training');
 assert.deepEqual(logs.filter(l=>l.type==='pageerror'),[]);
 console.log('PASS',size,'photo picker, crop, cancel, replace, remove, undo, redo, training');
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
