import assert from 'node:assert/strict';
export default async function check(frame,page){
  await frame.evaluate(async()=>{
    const players=Array.from({length:24},(_,i)=>({id:'fake'+i,name:'가상'+i,num:i+1,pos:i%2?'GK':'MF',grp:i<11?'A팀':'B팀',schoolYear:i%3+1,status:i===22?'rehab':i===23?'out':'ok'}));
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
  for(const [by,n] of [['pos',2],['year',3],['club',2]]){
    await root.locator('[data-by="'+by+'"]').click();
    assert.equal(await root.locator('.cards').count(),n);
    if(by==='year'){
      assert.equal(await root.locator('[data-grade]').count(),7);
      await root.locator('[data-grade="1"]').click();
      assert.equal(await root.locator('.cards button').count(),8);
    }
  }
  const cards=root.locator('.cards button');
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
  await drag(1);
  assert.equal(await cards.first().isDisabled(),false);
  assert.equal(await cards.nth(1).isDisabled(),true);
  await root.locator('select').selectOption('2');
  await root.locator('.batch').last().click();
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
