import assert from 'node:assert/strict';
import {depthCandidates} from '../fixtures/player-depth.mjs';
import {startFixture,openApp,A,WT,SIZES} from '../fixtures/team-app.mjs';
import {etc} from '../fixtures/roster-ui.mjs';
const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.phone.engine=engine;
const target=depthCandidates();
fx.db.set(WT+'|cs_scout_targets_v1',{workspace_id:WT,k:'cs_scout_targets_v1',v:JSON.stringify(target),cupd:1000,updated_by:A});
try{
  const phone=true,app=await openApp(fx,'phone',{browsers}),{page,logs}=app;
  await page.locator('#appSeg [data-team-hub]').click();
  await page.locator(phone?'#teamBottom [data-tb="players"]':'#teamNav [data-team-key="players"]').click();
  const frame=await (await page.waitForSelector('#fScout')).contentFrame();
  await frame.getByRole('button',{name:'포지션',exact:true}).click();
  await frame.locator('#pwTeam .pw-depth-pitch').waitFor();
  assert.equal(await frame.locator('#pwTeam .pw-depth-name').count(),18);
  async function checkPriority(id,pos){
    const slot=frame.locator('#'+id+' [data-pw-slot="pos_'+pos+'"]');
    const first=slot.locator('.pw-depth-name[data-pw-rank="1"]');
    assert.equal(await first.count(),1);
    assert.ok(await first.evaluate(el=>{
      const next=el.nextElementSibling;
      return next.dataset.pwRank==='2'&&getComputedStyle(el).backgroundColor!==getComputedStyle(next).backgroundColor
        &&Number(getComputedStyle(el.querySelector('strong')).fontWeight)>Number(getComputedStyle(next.querySelector('strong')).fontWeight)
        &&el.querySelector('.pw-depth-dot').getBoundingClientRect().width>0;
    }),id+' · 첫 순위와 상태 표시');
  }
  await checkPriority('pwTeam','GK');
  await frame.getByRole('searchbox',{name:'선수 검색'}).fill('가상 선수 2');
  assert.equal(await frame.locator('#pwTeam [data-pw-slot="pos_GK"] .pw-depth-name').getAttribute('data-pw-rank'),'2');
  await frame.getByRole('searchbox',{name:'선수 검색'}).fill('');
  await frame.getByRole('button',{name:'명단',exact:true}).click();
  await frame.locator('#pwTeam .pw-table tbody tr:not(.pw-grouphead)').first().waitFor();
  assert.equal(await frame.locator('#pwTeam .pw-table tbody tr:not(.pw-grouphead)').count(),18);
  assert.equal(await frame.locator('.tb-board').isVisible(),false,'legacy board stays hidden outside editing');
  await frame.getByRole('searchbox',{name:'선수 검색'}).fill('가상 선수 18');
  assert.equal(await frame.locator('#pwTeam .pw-table tbody tr:not(.pw-grouphead)').count(),1);
  await frame.getByRole('searchbox',{name:'선수 검색'}).fill('');
  await frame.getByRole('checkbox',{name:'가상 선수 1 선택',exact:true}).check();
  await frame.getByRole('checkbox',{name:'가상 선수 2 선택',exact:true}).check();
  await frame.getByRole('button',{name:'선수 비교',exact:true}).click();
  assert.equal(await frame.getByRole('heading',{name:'선수 비교 · 2명'}).isVisible(),true);
  await frame.getByRole('button',{name:'닫기',exact:true}).click();
  /* 3.273 — 이름을 누르면 «선수 상세» 요약을 거치지 않고 프로필이 바로 열린다 */
  await frame.getByRole('button',{name:'가상 선수 1 GK',exact:true}).click();
  await frame.locator('#plEditModal').waitFor({state:'visible'});assert.equal(await frame.locator('#pwDrawer[open]').count(),0);
  assert.equal(await frame.locator('#plName').inputValue().catch(()=>frame.evaluate(()=>player(editingPlayer).name)),'가상 선수 1');
  assert.equal(await frame.locator('#plPosChips button[aria-pressed=true]').count(),1);
  const subChoices=frame.locator('.pl-position-choice').filter({has:frame.locator('#plSubs')});
  await subChoices.locator('summary').click();
  await subChoices.locator('summary').click();
  await frame.locator('.pl-exports summary').click();
  for(const id of ['plPdf','plCard','plProfilePdf'])assert.ok(await frame.locator('#'+id).isVisible());
  await frame.locator('.pl-exports summary').click();
  assert.ok(await frame.locator('#plEditCard').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await frame.locator('#plClose').click();await frame.locator('#plEditModal').waitFor({state:'hidden'});
  await etc(frame,'edit');   /* «배치 · 명단 편집»은 «⋯» 안(선수단 화면 줄이기 A안) */
  assert.equal(await frame.locator('#teamList').isVisible(),true,'existing edit controls remain reachable');
  const grips = await frame.locator('#tbPitch .tb-h').evaluateAll(nodes => {
    const pitch = document.getElementById('tbPitch').getBoundingClientRect();
    return nodes.map(n => {
      const r = n.getBoundingClientRect();
      return r.width > 0 && r.left >= pitch.left && r.right <= pitch.right;
    });
  });
  assert.ok(grips.length > 0 && grips.every(Boolean), 'all formation drag handles stay inside the pitch');
  if(phone)await page.locator('#teamBottom [data-tb="scouting"]').click();
  else await page.locator('#teamNav [data-team-key="scouting"]').click();
  await frame.locator('#pwScout .pw-depth-pitch').waitFor();
  await checkPriority('pwScout','LCB');
  const original=fx.db.get(WT+'|cs_scout_targets_v1').v;
  const viewport=page.viewportSize();
  for(const width of [320,390,1100]){
    await page.setViewportSize({width,height:viewport.height});
    await frame.waitForFunction(w=>innerWidth<=w+1,width);
    const layout=await frame.locator('#pwScout').evaluate(host=>{
      const lines=[...host.querySelectorAll('.pw-depth-line')],slots=lines.flatMap(l=>[...l.querySelectorAll('.pw-depth-slot')]);
      const gk=host.querySelector('.pw-depth-keeper .pw-depth-slot').getBoundingClientRect(),row=host.querySelector('.pw-depth-keeper .pw-depth-slots').getBoundingClientRect();
      return {overflow:document.documentElement.scrollWidth>innerWidth+1,wrapped:lines.some(l=>new Set([...l.querySelectorAll('.pw-depth-slot')].map(e=>Math.round(e.getBoundingClientRect().top))).size>1),columns:getComputedStyle(host.querySelector('.pw-depth-pitch')).getPropertyValue('--pw-max').trim(),keeperCentered:Math.abs(gk.x+gk.width/2-row.x-row.width/2)<1,minWidth:Math.min(...slots.map(e=>e.getBoundingClientRect().width))};
    });
    assert.equal(layout.overflow,false,JSON.stringify({width,layout}));assert.equal(layout.wrapped,false);assert.equal(layout.columns,'4');assert.equal(layout.keeperCentered,true);assert.ok(layout.minWidth>=44,JSON.stringify({width,layout}));
    const meta=frame.locator('#pwScout [data-pw-slot="pos_GK"] .pw-depth-name').first();
    assert.match(await meta.innerText(),/가상 GK 후보[\s\S]*가상 유나이티드[\s\S]*#1/);
    assert.ok(await meta.evaluate(el=>{const name=el.querySelector('strong').getBoundingClientRect(),club=el.querySelector('small').getBoundingClientRect();return club.top>=name.bottom-1&&el.scrollWidth<=el.clientWidth;}));
  }
  await page.setViewportSize(viewport);
  await frame.getByRole('button',{name:'LCB 24명 전체 보기',exact:true}).click();
  /* 3.273 — 후보도 선수단처럼 전원(여섯 명씩 끊지 않는다) */
  assert.equal(await frame.locator('#pwScout .pw-depth-candidate').count(),24);
  assert.equal(await frame.locator('#pwScout .pw-depth-candidate[data-pw-rank="1"]').count(),1);
  assert.equal(await frame.locator('#pwScout [data-pw-action="more"]').count(),0);
  assert.equal(await frame.locator('#pwScout [data-pw-slot="pos_LCB"] .pw-depth-name').count(),24,'카드에도 전원');
  await frame.getByRole('button',{name:'영입대상 8',exact:true}).click();
  assert.equal(await frame.locator('#pwScout .pw-depth-candidate').count(),8);
  await frame.getByRole('button',{name:'전체 24',exact:true}).click();
  await frame.getByRole('searchbox',{name:'후보 검색'}).fill('가상 LCB 후보 24');
  assert.equal(await frame.locator('#pwScout .pw-depth-candidate').count(),1);
  assert.equal(await frame.locator('#pwScout .pw-depth-candidate').getAttribute('data-pw-rank'),'24');
  assert.equal(await frame.locator('#pwScout [data-pw-slot="pos_LCB"] [data-pw-rank="1"]').count(),0);
  await frame.getByRole('searchbox',{name:'후보 검색'}).fill('');
  await frame.locator('#pwScout .pw-depth-unplaced').click();
  assert.equal(await frame.locator('#pwScout .pw-depth-candidate').count(),1);
  assert.equal(await frame.locator('#pwScout .pw-depth-candidate[data-pw-rank]').count(),0);
  if(phone){await frame.getByRole('button',{name:'↑ 작전판',exact:true}).click();}
  await frame.getByRole('button',{name:'RCB 19명 전체 보기',exact:true}).click();
  assert.equal(await frame.locator('#pwScout .pw-depth-candidate').count(),19,'전원 — 더 보기 없이');
  await frame.locator('#pwScout .pw-depth-panel .pw-depth-candidate').filter({hasText:'가상 GK 후보'}).locator('.pw-depth-detail').click();
  await frame.getByRole('tab',{name:'평가',exact:true}).click();
  await frame.frameLocator('#pwDetailBody iframe').getByRole('combobox',{name:'포지션 그룹'}).waitFor();
  assert.equal(await frame.frameLocator('#pwDetailBody iframe').getByRole('combobox',{name:'포지션 그룹'}).inputValue(),'2','selected RCB placement opens defender questions');
  await frame.getByRole('button',{name:'선수 상세 닫기'}).click();
  assert.equal(fx.db.get(WT+'|cs_scout_targets_v1').v,original,'viewing depths must not save candidate data');
  await frame.getByRole('button',{name:'GK 8명 전체 보기',exact:true}).click();
  await frame.getByRole('button',{name:'가상 GK 후보 평가 · 기록 보기',exact:true}).click();
  await frame.getByRole('tab',{name:'평가',exact:true}).click();
  const points=frame.frameLocator('#pwDetailBody iframe');
  await points.getByRole('combobox',{name:'포지션 그룹'}).waitFor();
  assert.equal(await points.getByRole('combobox',{name:'포지션 그룹'}).inputValue(),'1','GK opens the GK set even without legacy source.pos');
  await points.getByRole('button',{name:'4',exact:true}).click();
  await frame.getByRole('button',{name:'선수 상세 닫기'}).click();
  await frame.getByText('포인트 1개 기록',{exact:true}).waitFor();
  assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[]);
  console.log(JSON.stringify({passed:true,engine,search:true,comparison:true,detail:true,gkQuestions:true,pointSave:true}));
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
