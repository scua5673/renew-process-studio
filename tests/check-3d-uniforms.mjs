import assert from 'node:assert/strict';
import {startFixture,openApp,SHOTS,SIZES} from './fixtures/team-app.mjs';

const fx=await startFixture(),browsers={},engine=process.env.PS_BROWSER_ENGINE||'chromium';
SIZES.desktop.engine=engine;
SIZES.desktop.ctx={viewport:{width:1440,height:900},deviceScaleFactor:1};
try{
  const {page,context,logs}=await openApp(fx,'desktop',{browsers,oneWindow:true,tilt3d:true});
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>console.log(e.stack?.slice(0,250)));
  await page.goto(new URL('?worktabs=1',page.url()).href);
  await page.locator('#psWorkTabs .workDoc').waitFor();
  const f=await (await page.locator('#fBoard').elementHandle()).contentFrame();
  await f.waitForFunction(()=>window.__boardRestoreDone&&window._boardPrivateLoaded);
  await f.evaluate(()=>{
    const make=window.PSFootballModels;
    window.samples=[];
    window.PSFootballModels=(...args)=>{
      const lib=make(...args),create=lib.create;
      lib.create=(slot,cfg,num)=>{
        const actor=create(slot,cfg,num);
        window.samples.push({slot,cfg,num,actor});
        return actor
      };
      return lib
    };
    applyFormationTo('blue','433');applyFormationTo('red','442');
    const [keeper,passer,outlet]=state.players.filter(p=>p.team==='blue');
    Object.assign(keeper,{num:1,pos:'GK',x:75,y:370});
    Object.assign(passer,{num:24,pos:'CB',x:208,y:419});
    Object.assign(outlet,{num:3,pos:'RB',x:270,y:185});
    Object.assign(state,{
      teamColors:{blue:'#102e65',red:'#ae182e'},teamPattern:{blue:'v',red:'half'},
      teamColor2:{blue:'#3ca2ef',red:'#ffffff'},teamTxtC:{blue:'#ffcf51'},
      teamKit:{
        blue:{sleeve:'#163466',trim:'#ffc53d',shorts:'#f9fcff',socks:'#142e61',collar:'polo'},
        red:{sleeve:'#ae182e',trim:'#ffffff',shorts:'#141525',socks:'#ad233f',collar:'v'},
        'gk:blue':{shorts:'#083a36',socks:'#16bb9a',trim:'#ffdf92',collar:'v'}
      },
      gkColors:{blue:'#15a68e'},gkPattern:{blue:'chev'},gkColor2:{blue:'#08403e'}
    });
    setTokShape('person');
    const snap=player=>({...captureSnap(),ball:{x:player.x+4,y:player.y}});
    anim.frames=[passer,keeper,outlet].map(p=>({snap:snap(p),dur:1.5,curves:{}}));
    animActive=0;state.ball={...anim.frames[0].snap.ball};
    document.getElementById('animBar').classList.add('on');
    const alternate=structuredClone(anim.frames);
    for(const frame of alternate)Object.assign(frame.snap,{teamPattern:{blue:'quarters'},teamKit:{blue:{socks:'#ffe800'}}});
    window.__psPages.pg=()=>[{}, {anim:{frames:alternate}}];
    renderTokens();window.__setTilt(true,{quiet:true});
  });
  await f.locator('#psFieldPeople[data-count="22"]').waitFor();
  const patterns=await f.evaluate(()=>{
    const tile=document.createElement('canvas');
    tile.width=256;tile.height=128;
    const g=tile.getContext('2d');g.scale(.25,.25);
    const maps=new Set();
    for(const [pattern] of PSKit.PATS){
      const kit=PSUniform3D.resolve({...state,teamPattern:{blue:pattern}},{team:'blue'},false);
      g.fillStyle=kit.color;g.fillRect(0,0,1024,512);
      PSUniform3D.fabric(g,kit);maps.add(tile.toDataURL())
    }
    return maps.size
  });
  assert.equal(patterns,14);
  const board=await f.evaluate(()=>window.samples.slice(-22).map(({cfg,num})=>({cfg,num})));
  const shirt=board.find(r=>+r.num===24)?.cfg;
  console.log(engine,shirt);
  assert.equal(shirt.pattern,'v');
  assert.equal(shirt.collar,'polo');
  assert.equal(shirt.ink,'#ffcf51');
  assert.equal(shirt.sock,'#142e61');
  assert.equal(shirt.shorts,'#f9fcff');
  assert.equal(shirt.sleeve,'#163466');
  assert.equal(shirt.trim,'#ffc53d');
  assert.ok(board.some(r=>r.cfg.pattern==='chev'&&r.cfg.sock==='#16bb9a'));
  await f.locator('#motionBroadcast').click();
  const r=await (await f.locator('#psBoardReplay iframe').elementHandle()).contentFrame();
  await r.waitForFunction(()=>typeof plan==='object'&&!!plan,null,{timeout:30000});
  const kits=await r.evaluate(()=>stage.kits);
  assert.equal(kits.length,22);
  const visible=k=>[k.color,k.pattern,k.accent,k.collar,k.trim,k.sleeve,k.shorts,k.sock,k.ink];
  assert.deepEqual(kits.map(visible).sort(),board.map(x=>visible(x.cfg)).sort());
  for(const label of ['front','back','keeper','away']){
    await r.evaluate(label=>{
      const j=plan.rows.findIndex(p=>label==='keeper'?p.blue&&p.keeper:label==='away'?!p.blue&&!p.keeper:p.num===24);
      switchView('study');setFollow(j);render(0);
      const p=stage.actors[j],dir=V(0,0,1).applyQuaternion(p.torso.getWorldQuaternion(Q()));
      angle=Math.atan2(dir.x,dir.z)-.4+(label==='back'?Math.PI:0);
      zoom=label==='keeper'?1.5:1.26;render(0)
    },label);
    await r.locator('#field').screenshot({path:SHOTS+'/kit-'+engine+'-'+label+'.png'});
  }
  const changed=await r.evaluate(()=>{
    const i=plan.rows.findIndex(p=>p.num===24);
    function map(){return stage.actors[i].torso.children.find(x=>x.material?.map).material.map.image.toDataURL()}
    const a=map();load(1,true);
    const alt=stage.kits[i],different=a!==map();load(0,true);
    return {different,pattern:alt.pattern,sock:alt.sock,restored:a===map()}
  });
  assert.deepEqual(changed,{different:true,pattern:'quarters',sock:'#ffe800',restored:true});
  console.log(engine,changed);
  assert.deepEqual(logs.filter(l=>l.type==='pageerror').map(l=>l.text.slice(0,100)),[]);
  await context.close()
}finally{for(const b of Object.values(browsers))await b.close();await fx.close()}
