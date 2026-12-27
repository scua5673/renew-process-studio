import assert from 'node:assert/strict';
export default async function check(frame,page){
  await frame.evaluate(async()=>{
    const positions=['CM','GK','LB','GK','RCB','LB','CM','RB','LCB','CF','AM'];
    const players=Array.from({length:24},(_,i)=>({id:'fake'+i,name:'가상'+i,num:i+1,pos:i===21?'':positions[i%11],grp:i<11?'A팀':'B팀',schoolYear:i===19?0:i===20?null:i%3+1,status:i===22?'rehab':i===23?'out':'ok'}));
    localStorage.setItem('scout_tool_v1',JSON.stringify({players,meta:{level:'elem'}}));await boardStore.set('scout_tool_v1',{players,meta:{level:'elem'}});
  });
  await frame.locator('[data-tab=available]').click();
  await page.waitForTimeout(700);
  const root=frame.locator('#training-pool');
  assert.equal(await root.locator('.cards button').count(),22);
  await root.locator('[data-grids="1"]').click({timeout:2000});
  await frame.evaluate(async()=>{
    const snap=captureSnap();
    await boardStore.set('cs_drill_lib_v1',[{libId:'original',type:'train',name:'fixture 4v4+3',snap}]);
    await openTrainingWizardImport();
  });
  await frame.locator('#twImportOverlay button').filter({hasText:'fixture'}).click();
  await frame.locator('[data-tab=available]').click();
  await root.locator('[data-grids="2"]').click({timeout:2000});
  assert.equal(await frame.evaluate(()=>state.players.length),22);
  for(const [by,n] of [['pos',9],['year',5],['club',2]]){
    await root.locator('[data-by="'+by+'"]').click();
    assert.equal(await root.locator('.cards').count(),n);
    if(by==='year'){
      const years=root.locator('.pool-year');
      assert.equal(await root.locator('[data-grade]').count(),8);
      assert.equal(await root.locator('.cards button').count(),22);
      assert.equal(await years.locator('.batch').count(),5);
      assert.equal(await years.getByRole('group',{name:'학년 미지정 · CF · 1명'}).locator('b').textContent(),'21');
      await root.locator('[data-grade="0"]').click();
      assert.equal(await years.locator('.position-row').getAttribute('aria-label'),'신입생 · LCB · 1명');
      await root.locator('[data-grade="1"]').click();
      assert.equal(await years.locator('.row strong').textContent(),'1학년 · 8명');
      const rows=years.locator('.position-row');
      assert.deepEqual(await rows.evaluateAll(list=>list.map(row=>row.getAttribute('aria-label'))),[
        '1학년 · GK · 2명','1학년 · RCB · 1명','1학년 · RB · 1명',
        '1학년 · CM · 2명','1학년 · CF · 1명','1학년 · 미지정 · 1명'
      ]);
      assert.deepEqual(await rows.first().locator('b').allTextContents(),['4','13']);
      await root.locator('input[type=search]').fill('가상12');
      assert.equal(await rows.getAttribute('aria-label'),'1학년 · GK · 1명');
      await root.locator('input[type=search]').fill('');
      await years.locator('.batch').click();
      assert.deepEqual(await frame.evaluate(()=>state.players.filter(p=>p.poolId).map(p=>p.poolId)),
        Array.from({length:8},(_,i)=>'fake'+(i*3)));
      await root.locator('[type=checkbox]').check();
      assert.equal(await years.count(),0);
      await root.locator('[data-grade=""]').click();
      assert.equal(await years.locator('.cards button').count(),14);
      await root.locator('[type=checkbox]').uncheck();
      await frame.locator('#undoBtn').click();
      await years.locator('.cards button:disabled').first().waitFor({state:'hidden'});
      assert.equal(await years.locator('.cards button:enabled').count(),22);
    }
  }
  const cards=root.locator('.cards button');
  const groups=root.locator('.pool-club');
  const positions=groups.first().locator('.position-row');
  assert.deepEqual(await positions.evaluateAll(rows=>rows.map(r=>r.getAttribute('aria-label'))),[
    'A팀 · GK · 2명','A팀 · LB · 2명','A팀 · LCB · 1명','A팀 · RCB · 1명',
    'A팀 · RB · 1명','A팀 · CM · 2명','A팀 · AM · 1명','A팀 · CF · 1명'
  ]);
  assert.deepEqual(await positions.first().locator('b').allTextContents(),['2','4']);
  assert.deepEqual(await groups.last().locator('.position-row').first().locator('b').allTextContents(),['13','15']);
  assert.equal(await groups.last().locator('.position-row').last().getAttribute('aria-label'),'B팀 · 미지정 · 1명');
  assert.equal(await root.locator('.batch').count(),2);
  await root.locator('input[type=search]').fill('가상12');
  assert.equal(await groups.count(),1);
  assert.equal(await positions.first().getAttribute('aria-label'),'B팀 · GK · 1명');
  assert.equal(await root.locator('.list .row strong').textContent(),'B팀 · 1명');
  await root.locator('input[type=search]').fill('');
  await root.locator('input[type=search]').blur();
  const panel=frame.locator('#editorPanel');
  await positions.nth(3).evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
  const tabs=await frame.locator('#lk-tabs').boundingBox();
  const header=await groups.first().locator('.row').boundingBox();
  assert.ok(header.y>=tabs.y+tabs.height-1 && header.y<=tabs.y+tabs.height+14,'조 이름은 패널 탭 바로 아래에 유지');
  if(process.env.PS_POOL_CLUB_SHOT)await panel.screenshot({path:process.env.PS_POOL_CLUB_SHOT,animations:'disabled'});
  await panel.evaluate(el=>el.scrollTop=0);
  const target=frame.locator('#tokenLayer .token').first();
  const drag=async i=>{
    const a=await cards.nth(i).boundingBox(),b=await target.boundingBox();
    await page.mouse.move(a.x+12,a.y+12);await page.mouse.down();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:14});await page.mouse.up();
  };
  const pitch=await frame.locator('#tokenLayer').evaluate(el=>el.ownerSVGElement.id);
  const box=await frame.locator('#'+pitch).boundingBox();
  const from=await cards.first().boundingBox();
  await page.mouse.move(from.x+12,from.y+12);await page.mouse.down();
  await page.mouse.move(box.x+box.width*.5,box.y+box.height*.33,{steps:15});await page.mouse.up();
  assert.equal(await frame.evaluate(()=>state.players.length),23);
  await frame.locator('#undoBtn').click();
  await frame.waitForTimeout(650);
  assert.equal(await frame.evaluate(()=>state.players.length),22);
  await drag(0);
  assert.equal(await cards.first().isDisabled(),true);
  await root.locator('[type=checkbox]').check();
  assert.equal(await positions.first().getAttribute('aria-label'),'A팀 · GK · 1명');
  assert.deepEqual(await positions.first().locator('b').allTextContents(),['4']);
  await root.locator('[type=checkbox]').uncheck();
  await drag(1);
  assert.equal(await cards.first().isDisabled(),false);
  assert.equal(await cards.nth(1).isDisabled(),true);
  await root.locator('select').selectOption('2');
  await root.locator('.batch').last().click();
  assert.deepEqual(await frame.evaluate(()=>state.players.filter(p=>p.poolGrid===2).map(p=>p.poolId)),
    Array.from({length:11},(_,i)=>'fake'+(i+11)));
  await root.locator('select').selectOption('1');
  await root.locator('.batch').first().click();
  assert.equal(await frame.evaluate(()=>new Set(state.players.map(p=>p.poolId).filter(Boolean)).size),22);
  if(process.env.PS_POOL_PREVIEW){
    await frame.locator('#editorPanel').evaluate(el=>el.scrollTop=0);
    await frame.waitForTimeout(600);
    await page.screenshot({path:process.env.PS_POOL_PREVIEW});
  }
  await root.locator('[type=checkbox]').check();
  assert.equal(await cards.count(),0);
  await frame.locator('[data-tab=details]').click();
}
export async function reopen(frame){
  const lengths=await frame.evaluate(async()=>{
    const lib=await libGet(),saved=lib.find(x=>x.name==='가상 훈련 도크 검증');
    const orig=lib.find(x=>x.libId==='original');
    await openLibDrawEditor(saved.libId,false);
    switchTraining(1);
    return [orig.snap.players.length,orig.snap.players.filter(p=>p.poolId).length,new Set(state.players.map(p=>p.poolId).filter(Boolean)).size];
  });
  assert.deepEqual(lengths,[11,0,22]);
  await frame.locator('[data-tab=available]').click();
  await frame.locator('#training-pool .cards').first().waitFor({timeout:2000});
  await frame.evaluate(()=>localStorage.setItem('ps_active_ws','different'));
  await frame.waitForTimeout(850);
  assert.equal(await frame.locator('#training-pool .cards').count(),0);
}
