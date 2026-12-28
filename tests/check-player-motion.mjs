import assert from 'node:assert/strict';
import {startFixture,openApp,ready,SHOTS,SIZES,WT} from './fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
const entry=fx.db.get(WT+"|scout_tool_v1"),roster=JSON.parse(entry.v);
Object.assign(roster.players[0].profile,{height:193.5,weight:91.2});entry.v=JSON.stringify(roster);
fx.db.get(WT+'|sq:'+roster.players[0].id).v=JSON.stringify(roster.players[0]);
const touch=engine==='webkit';
SIZES.desktop.engine=engine;
SIZES.desktop.ctx={viewport:{width:touch?1100:1512,height:touch?820:940},hasTouch:touch,deviceScaleFactor:1};
try{
  for(const mode of ['board','train']){
    const training=mode==='train';
    const {page,context,logs}=await openApp(fx,'desktop',{browsers,oneWindow:true,dark:touch});
    page.on('pageerror',e=>console.log(e.stack?.slice(0,370)));
    page.on('console',e=>{if(e.type()==='warning'&&e.text().includes('3D motion'))console.log(e.text().slice(0,200))});
    page.setDefaultTimeout(12000);
    const press=button=>touch?button.tap():button.click();
    await page.goto(new URL('?worktabs=1',page.url()).href);
    await page.locator('#psWorkTabs .workDoc').waitFor();
    if(training){
      await press(page.locator('#appSeg [data-app=home]'));
      await press(page.locator('#coachHome [data-kind=train]'));
    }
    let f=await (await page.locator(training?'iframe[data-work-slot]:visible':'#fBoard').elementHandle()).contentFrame();
    if(training)await f.locator('#epNameTop').fill('3D 가상 훈련');
    else await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded);
    const source=await f.evaluate(train=>{
      if(train)state.players=[];
      else{
        applyFormationTo('blue','433');applyFormationTo('red','442');
        const doc=JSON.parse(localStorage.getItem('scout_tool_v1'));
        Object.assign(state.players[0],{num:1,name:doc.players[0].name,poolId:doc.players[0].id,pos:'GK'});
      }
      renderTokens();
      if(!train)selectItem('player',state.players[0]);
      return localStorage.getItem('scout_tool_v1')
    },training);
    const snapshot=()=>f.evaluate(()=>state.players.map(p=>[p.id,p.num,p.x,p.y,p.motionBody,p.motion3d]));
    const before=await snapshot();
    let dialog;
    const launch=async(button='#motionLaunch')=>{
      dialog=f.locator('#psMotionDialog');
      await press(f.locator(button));await dialog.waitFor();
      const v=await (await dialog.locator('iframe').elementHandle()).contentFrame();
      await v.locator('#p-list button').first().waitFor();
      return v
    };
    try{
      await press(f.locator(training?'#lk-tabs [data-tab=settings]':'#bpBoardSettings'));
      await press(f.locator('#cmd-board-settings-view-tab'));
      await press(f.locator('#tiltSeg [data-t="1"]'));
      await f.locator('#motionLaunch').waitFor();
      const v=await launch('#motionOpen');
      await press(v.locator('[data-set=tab] [data-v="0"]'));
      const height=v.locator('#p-height'),weight=v.locator('#p-weight');
      if(!training){
        assert.equal(await height.inputValue(),'193.5');
        assert.equal(await weight.inputValue(),'91.2');
      }
      await height.fill('188.5');await height.blur();await weight.fill('83');await weight.blur();
      await press(v.locator('[data-set=tab] [data-v="1"]'));
      const result=await v.evaluate(()=>{
        const buttons=id=>document.querySelectorAll('#p-'+id+' button');
        const names=[];
        for(let side=0;side<2;side++){
          buttons('roles')[side].click();
          for(let family=0;family<buttons('families').length;family++){
            buttons('families')[family].click();
            for(let i=0;i<buttons('list').length;i++){
              buttons('list')[i].click();
              names.push(document.querySelector('#p-title').textContent)
            }
          }
        }
        buttons('roles')[1].click();
        return [names.length,new Set(names).size]
      });
      assert.deepEqual(result,[94,94]);
      if(!training)assert.equal(await f.evaluate(()=>window.__psBoardDraft.snapshot().failed),false);
      await press(v.locator('.p-views [data-v="3"]'));
      await press(v.locator('.p-views [data-v="0"]'));
      await press(v.locator('#p-stops button').nth(2));
      await v.waitForFunction(()=>{
        const c=document.createElement('canvas'),g=c.getContext('2d');
        c.width=40;c.height=24;
        g.drawImage(document.getElementById('p-pitch'),0,0,40,24);
        return new Set(new Uint32Array(g.getImageData(0,0,40,24).data.buffer)).size>30
      });
      await page.screenshot({path:SHOTS+'/'+mode+'-editor.png'});
      await press(v.locator('#p-edit'));
      await press(v.locator('#p-keyadd'));
      await press(dialog.locator('[data-commit]'));await dialog.waitFor({state:'detached'});
      await f.waitForFunction(()=>!!document.querySelector('[data-motion]'));
      const saved=await snapshot();
      assert.equal(saved.length,training?4:before.length);
      if(!training)assert.deepEqual(saved.map(p=>p.slice(0,4)),before.map(p=>p.slice(0,4)));
      const actor=saved.find(p=>p[5]?.slot===3);
      assert.equal(actor[5].clip,'diveHigh');
      assert.ok(Object.keys(actor[5].tracks).length);
      assert.deepEqual(actor[4],{height:188.5,weight:83});
      const body=f.locator('[data-motion=diveHigh]').last();
      await press(f.locator('#motionReplay'));
      const initial=await body.innerHTML();
      await f.waitForFunction(html=>Array.from(document.querySelectorAll('[data-motion=diveHigh]')).at(-1)?.innerHTML!==html,initial);
      assert.equal(await f.evaluate(()=>localStorage.getItem('scout_tool_v1')),source);
      await page.screenshot({path:SHOTS+'/'+mode+'-scene.png'});
      if(training){
        await press(f.locator('#editorDone'));
        await f.waitForFunction(async()=>(await libGet()).some(d=>d.name==='3D 가상 훈련'));
        await f.evaluate(async()=>openLibDrawEditor((await libGet()).find(d=>d.name==='3D 가상 훈련').libId,false));
        await f.locator('#editorModal.on').waitFor();
      }else{
        assert.equal(await f.evaluate(()=>__boardSaveExplicit({quiet:true,noLink:true})),true);
        await page.reload();
        await ready(page);
        f=await (await page.locator('#fBoard').elementHandle()).contentFrame();
        await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded&&boardPrivateCurrent(_boardPrivateOwner));
      }
      assert.deepEqual(await snapshot(),saved);
      await f.evaluate(()=>window.__setTilt(true));
      const again=await launch();
      if(!training){
        await press(again.locator('[data-set=tab] [data-v="0"]'));
        assert.equal(await again.locator('#p-height').inputValue(),'188.5');
        assert.equal(await again.locator('#p-weight').inputValue(),'83');
      }
      await f.evaluate(()=>localStorage.setItem('ps_ws_switch_epoch_v1','switched'));
      await dialog.waitFor({state:'detached'});
      assert.deepEqual(await snapshot(),saved);
      assert.deepEqual(logs.filter(l=>l.type==='pageerror').map(l=>l.text.slice(0,125)),[]);
      console.log(engine,mode,'94 presets, GK, height/weight, scene continuity, roster unchanged and save/reopen passed');
    }catch(e){
      console.log(logs.filter(l=>l.type==='error'||l.type==='pageerror').slice(-4).map(l=>l.text.slice(0,125)));
      await page.screenshot({path:SHOTS+'/'+mode+'-failure.png'}).catch(()=>{});
      throw e
    }
    await context.close();
  }
}finally{for(const b of Object.values(browsers))await b.close();await fx.close();}
