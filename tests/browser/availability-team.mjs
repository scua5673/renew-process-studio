import assert from 'node:assert/strict';
export async function teamCheck({makeContext,browser,base,ready,fixture,flush,WID,TODAY}){
  let server,offline=false;
  async function coach(uid,width,wid=WID){
    const ctx=await makeContext(browser,width,uid,wid),page=await ctx.newPage();
    page.setDefaultTimeout(30000);
    await page.exposeFunction('exchange',async(reason,raw)=>{
      assert.equal(wid,WID);
      if(reason==='availability-save'&&!offline)server=raw;
      return server;
    });
    await page.goto(base+'/fixture-attendance.html');
    const f=await ready(page);
    await f.evaluate(async({fixture,uid,wid})=>{
      await PSStorage.sharedReady();data=fixture;scoutStore.set(KEY,data);await scoutStore.ready();
      await scPrepare();load();await scoutStore.ready(true);setView('avail');
      Object.assign(parent.PSSync,{displayName:()=>uid,isTeamWorkspace:()=>true,
        availabilityRoster:async()=>JSON.parse(await exchange('read')),
        syncNow:async reason=>{
          const raw=await exchange(reason,localStorage.getItem(KEY));
          if(reason==='availability-before'||reason==='availability-open'){
            scoutStore.set(KEY,JSON.parse(raw));await scoutStore.ready();
            dispatchEvent(new StorageEvent('storage',{key:KEY}));
          }
        }});
    },{fixture,uid,wid});
    await f.evaluate(()=>renderAvail());
    return f;
  }
  if(process.env.PREVIEW){
    fixture=structuredClone(fixture);
    fixture.players.forEach((p,i)=>p.name=['강민','김도윤','박시우','이준서','최유진'][i]||'선수 '+i);
  }
  const a=await coach('A',1280),b=await coach('B',393),other=await coach('C',1280,'other');
  const raw=f=>f.evaluate(()=>localStorage.getItem(KEY));
  server=await raw(a);
  const status=(f,id)=>f.evaluate(id=>data.players.find(x=>x.id===id).status,id);
  const save=async f=>{await f.locator('[data-av-team-save]').click();await f.waitForFunction(()=>!avSending);};
  const pull=f=>f.evaluate(()=>psSync().syncNow('availability-open'));
  const summary=()=>a.locator('.av-gsum').first().innerText();
  const original=await summary(),initial=server;
  async function choose(frame,pid,status){
    if(await frame.locator('[data-av-start]').count())await frame.locator('[data-av-start]').click();
    await frame.locator('[data-av-status="'+pid+'"][data-state="'+status+'"]').click();
  }
  await a.locator('[data-av-st="p2"]').first().click();
  const dateButton=a.locator('.av-pick [data-ret]').first();
  const until=await dateButton.getAttribute('data-ret');
  await dateButton.click();
  await a.locator('.av-pick [data-av-note]').fill('개별 회복 훈련');
  await a.locator('.av-pick [data-av-cancel]').last().click();
  await choose(a,'p2','injury');
  assert.equal(await a.locator('.av-pick [data-av-note]').inputValue(),'개별 회복 훈련');
  assert.equal(await a.evaluate(()=>avBatch[0].until),until);
  if(process.env.PREVIEW){
    await a.page().screenshot({path:process.env.PREVIEW+'/edit.png'});
  }
  await a.locator('.av-pick [data-k="rest"]').click();
  await a.locator('.av-pick [data-av-cancel]').last().click();
  const menu=a.locator('select.av-order:visible');
  for(const key of ['name','group','pos','status','-num']){
    await menu.selectOption(key);
    assert.equal(await menu.inputValue(),key);
  }
  assert.equal(await a.locator('.roster [data-av-st]').first().getAttribute('data-av-st'),'p5');
  await menu.blur();
  if(process.env.PREVIEW)await a.page().screenshot({path:process.env.PREVIEW+'/status.png'});
  await menu.selectOption('');
  assert.equal(await a.evaluate(()=>avBatch[0].st),'rest');
  await a.locator('[data-cancel]').click();
  assert.equal(await raw(a),initial);
  await b.locator('[data-av-start]').click();
  await b.locator('[data-multi]').click();
  for(const id of ['p2','p3'])await b.locator('[data-av-st="'+id+'"]').click();
  await b.locator('[data-bulk="0"]').click();
  assert.equal(await b.locator('[data-av-preview] b').innerText(),'5');
  assert.equal(await status(b,'p2'),'injury');
  await b.locator('[data-av-pending]').click();
  assert.equal(await b.locator('.sheet .review').count(),2);
  await b.locator('.sheet [data-undo]').first().click();
  assert.equal(await b.evaluate(()=>avTeamCount()),1);
  await b.locator('[data-filter]').last().click();
  assert.equal(await b.locator('.roster .row').count(),1);
  await b.locator('[data-cancel]').click();
  await choose(a,'p2','ok');
  assert.equal(await raw(a),initial);
  assert.equal(await status(a,'p2'),'injury');
  assert.equal(await a.locator('[data-av-pending]').count(),1);
  await a.locator('[data-av-st="p2"]').first().click();
  assert.equal(await a.locator('.av-pick [data-k="ok"]').getAttribute('aria-pressed'),'true');
  await a.locator('.av-pick [data-av-cancel]').first().click();
  await a.getByRole('button',{name:'취소',exact:true}).click();
  assert.equal(await raw(a),initial);assert.equal(server,initial);
  assert.equal(await a.locator('[data-av-pending]').count(),0);
  await choose(a,'p2','ok');await choose(a,'p3','ok');
  await a.evaluate(()=>setView('team'));
  await a.getByRole('button',{name:'계속 수정'}).click();
  assert.equal(await a.locator('[data-av-status="p2"][data-state="ok"]').getAttribute('aria-pressed'),'true');
  assert.equal(await a.evaluate(()=>avTeamCount()),2);
  assert.equal(await a.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
  assert.equal(await raw(a),initial);assert.equal(server,initial);
  assert.equal(await raw(a),server);assert.equal(await status(b,'p2'),'injury');
  await a.evaluate(()=>setView('team'));
  await a.getByRole('button',{name:'완료 후 나가기'}).click();
  await a.waitForFunction(()=>document.querySelector('#teamView.on'));
  await a.evaluate(()=>setView('avail'));
  assert.notEqual(await summary(),original);
  assert.match(await a.locator('#availRoot').innerText(),/팀 공유 완료/);
  await b.evaluate(()=>{setView('team');setView('avail');});
  await b.waitForFunction(()=>data.players.find(x=>x.id==='p2').status==='ok');
  assert.equal(await b.locator('[data-av-st="p2"]').first().evaluate(el=>el.classList.contains('ok')),true);
  assert.equal(await status(b,'p2'),'ok');assert.equal(await status(b,'p3'),'ok');
  assert.equal(await status(other,'p2'),'injury');
  assert.equal(JSON.parse(server).meta.participationDays[TODAY].p2.changes[0].by,'A');
  await choose(a,'p2','rehab');await choose(b,'p2','out');await save(b);await save(a);
  assert.match(await a.locator('#availRoot').innerText(),/기록이 바뀌었습니다/);
  assert.equal(JSON.parse(server).players.find(x=>x.id==='p2').status,'out');
  await choose(b,'p3','out');offline=true;await save(b);
  assert.match(await b.locator('#availRoot').innerText(),/공유 미확인/);
  offline=false;await save(b);
  assert.match(await b.locator('#availRoot').innerText(),/팀 공유 완료/);
  await pull(a);assert.equal(await status(a,'p3'),'out');
  await choose(b,'p2','ok');const prior=server;
  await b.evaluate(()=>setView('team'));
  await b.getByRole('button',{name:'저장하지 않고 나가기'}).click();
  assert.equal(await b.evaluate(()=>avBatch.length),0);
  assert.equal(server,prior);
  for(const f of [a,b,other])await f.page().context().close();
  console.log('PASS synthetic team sharing, conflict, isolation, retry');
}
