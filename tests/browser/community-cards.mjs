import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {startFixture,openApp,root} from '../fixtures/team-app.mjs';

// Real rendering and destinations; only the account and community posts are synthetic.
const require=createRequire(import.meta.url),T=require('../../studio/community-training.js');
const out=process.env.PS_COMMUNITY_OUTPUT||path.join(root,'test-results/community-cards');fs.mkdirSync(out,{recursive:true});
const thumb=fs.readFileSync(path.join(root,'studio/packs/thumbs/03-1.svg'),'utf8');
const item=JSON.parse(fs.readFileSync(path.join(root,'studio/packs/03.json'),'utf8')).drills[0];
const fifaIndex=JSON.parse(fs.readFileSync(path.join(root,'studio/fifa-packs/index.json'),'utf8'));
const coach={id:'card-fixture-coach',owner:'22222222-2222-4222-8222-222222222222',owner_name:'테스트 코치',title:'후방 빌드업의 패스 선택',summary:'상대 압박에 따라 달라지는 지원 위치와 전진 패스의 방향을 살펴봅니다.',cat:'bp',age:'U15',players:'8',thumb,views:12,copies:3,likes:2,created_at:'2026-10-30T00:00:00Z'};
const board={...coach,id:'card-fixture-board',title:'회원 작전판',item_type:'board'};
const training=T.catalog.posts.slice(0,3).map((m,i)=>({...coach,id:m.id,owner:T.catalog.owner,owner_name:'프로세스',title:['압박을 벗어나는 지원 각도','패스 후 움직임과 공간 만들기','공을 잃은 순간, 압박으로 전환'][i]}));
const fx=await startFixture(),browsers={},report=[],observations=[];
try{
  for(const mode of [{size:'desktop',width:1280,dark:false},{size:'ipad',width:1100,dark:true},{size:'phone',width:320,dark:false},{size:'phone',width:393,dark:true}]){
    const {page,context,logs}=await openApp(fx,mode.size,{browsers,dark:mode.dark});
    await page.setViewportSize({width:mode.width,height:900});
    const writes=[];
    // The current 193 entries all have packs. Keep three in this fixture to also
    // exercise the existing external-link fallback without changing the catalog.
    await context.route('**/studio/fifa-packs/index.json',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({...fifaIndex,sessions:fifaIndex.sessions.slice(0,3)})}));
    await context.route('**/rest/v1/ps_community**',r=>{
      const req=r.request(),u=new URL(req.url());
      if(req.method()!=='GET'){writes.push(req.method());return r.fulfill({status:204});}
      const data=u.searchParams.get('select')==='item'?[{item}]:u.searchParams.get('owner')==='eq.'+T.catalog.owner?training:[coach,board];
      return r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(data)});
    });
    await context.route('https://www.fifatrainingcentre.com/**',r=>r.fulfill({contentType:'text/html',body:'<p>Test source destination</p>'}));
    await page.evaluate(()=>window.__psShowApp('community'));
    const c=await(await page.waitForSelector('#fComm')).contentFrame();
    await c.click('#prTabRead');await c.click('#readingLibrary #more');await c.click('#prTabProc');
    await c.waitForSelector('.pl-row');
    const shot=async name=>{await c.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:path.join(out,`${mode.width}-${mode.dark?'dark':'light'}-${name}.png`)});};
    const scrollCard=async selector=>c.evaluate(selector=>{
      const card=document.querySelector(selector);
      if(!card?.isConnected)throw Error('Missing live card before scroll: '+selector);
      const box=card.getBoundingClientRect();if(!(box.width>0&&box.height>0))throw Error('Card has no positive geometry: '+selector);
      card.scrollIntoView({block:'start'});
    },selector);
    const cardShot=async(selector,name)=>{await scrollCard(selector);await page.screenshot({path:path.join(out,`${mode.width}-${mode.dark?'dark':'light'}-${name}-card.png`)});};
    const fit=async selector=>{
      // Select the current card and read its box/title/style in one synchronous
      // callback. Do not poll until the expected style appears: wrong live CSS
      // must still fail the original exact-value assertions immediately.
      const geometry=await c.evaluate(selector=>{
        const card=document.querySelector(selector),title=card?.querySelector('.tt,.fi-tt,strong');
        if(!card||!title)throw Error('Missing current card/title: '+selector);
        const box=card.getBoundingClientRect(),titleBox=title.getBoundingClientRect(),s=getComputedStyle(title);
        return {identity:card.getAttribute('data-letter')||card.getAttribute('aria-label')||card.getAttribute('href')||title.textContent,
          cardConnected:card.isConnected,titleConnected:title.isConnected,currentCard:document.querySelector(selector)===card,currentTitle:card.querySelector('.tt,.fi-tt,strong')===title,
          width:innerWidth,scroll:document.documentElement.scrollWidth,left:box.left,right:box.right,height:box.height,cardWidth:box.width,titleWidth:titleBox.width,titleHeight:titleBox.height,titleSize:s.fontSize,titleClamp:s.webkitLineClamp};
      },selector);
      observations.push({mode,kind:'live-measurement',selector,...geometry});
      assert.ok(geometry.cardConnected&&geometry.titleConnected&&geometry.currentCard&&geometry.currentTitle,'current connected card/title: '+selector);
      assert.ok(geometry.cardWidth>0&&geometry.height>0&&geometry.titleWidth>0&&geometry.titleHeight>0,'positive card/title geometry: '+selector);
      assert.equal(geometry.width,geometry.scroll,'document fits: '+selector);
      assert.ok(geometry.left>=0&&geometry.right<=geometry.width+1,'card fits: '+selector);
      assert.equal(geometry.titleSize,'14px','title hierarchy: '+selector);
      assert.ok(!geometry.titleClamp||geometry.titleClamp==='none','titles remain fully visible: '+selector);
      return geometry;
    };
    const letter=await fit('.pl-row');await shot('letters');
    await c.locator('#prTabField').click();await c.waitForSelector('.cc-coach');
    assert.equal(await c.locator('#prTabMember').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await c.locator('#grid .cc-coach .tt').allTextContents(),[coach.title,board.title]);
    assert.equal(await c.locator('a[href*="fifatrainingcentre.com"]').count(),0,'member resources do not include a promoted FIFA link');
    await c.getByRole('button',{name:'회원 훈련',exact:true}).click();
    assert.deepEqual(await c.locator('#grid .cc-coach .tt').allTextContents(),[coach.title]);
    const coachCard=await fit('.cc-coach');
    const cue=c.locator('.cc-coach .open-cue').first();
    assert.ok((await cue.boundingBox()).height>=44,'coach action is tappable');
    assert.equal(await c.locator('.cc-coach .foot .who').textContent(),'@테스트 코치');
    await shot('coach');await cardShot('.cc-coach','coach');await cue.click();await c.waitForSelector('#cvMask.on');
    await c.locator('#cvClose').click();await c.waitForFunction(()=>!document.getElementById('cvMask').classList.contains('on'));
    assert.deepEqual(await c.locator('#commFieldSource button').allTextContents(),
      ['회원 아이디어','훈련 라이브러리']);
    await c.click('#prTabLibrary');await c.click('#prTabIdeas');
    await c.waitForSelector('.idea-practice');
    assert.equal(await c.locator('#upBtn').isVisible(),false);
    assert.equal(await c.locator('#commFieldKinds').isVisible(),false);
    assert.equal(await c.locator('#commCount').textContent(),'훈련 205개');
    assert.doesNotMatch(await c.locator('#commSearch').getAttribute('placeholder'),/레터/);
    assert.doesNotMatch(await c.locator('#grid').textContent(),/레터/);
    assert.equal(await c.locator('#grid .field-card:not(.idea-practice)').count(),0);
    await c.fill('#commSearch','선을 넘는 세 번째 사람');
    assert.equal(await c.locator('#grid .field-card').count(),0);
    await c.fill('#commSearch','');
    if(mode.size==='desktop'){
      assert.equal(await c.locator('#commViewSeg').isVisible(),false);
      assert.equal(await c.locator('#grid').evaluate(el=>getComputedStyle(el).display),'block');
      await c.locator('#commTopics summary').click();
      await c.locator('#txBar .tx-tile').first().click();
      const attacking=await c.locator('.idea-practice').count();
      assert.ok(attacking>0&&attacking<205);
      await c.locator('#txBar .tx-tile').first().click();
    }
    await c.click('#practiceKinds [data-kind="론도"]');
    assert.equal(await c.locator('.idea-practice').count(),74);
    assert.ok((await c.locator('.idea-practice .field-context').allTextContents()).every(s=>s.startsWith('론도')));
    await c.fill('#commSearch','다섯 번째 패스');
    assert.equal(await c.locator('.idea-practice').count(),1);
    assert.equal(await c.locator('.idea-practice').getAttribute('data-practice'),'practice-066');
    await c.fill('#commSearch','');
    await c.click('#practiceKinds [data-kind=""]');
    const practice=await fit('.idea-practice');
    assert.equal(await c.locator('.idea-practice').count(),205);
    assert.equal(await c.locator('.idea-club').count(),130);
    assert.equal(await c.locator('.idea-practice:not(.idea-club)').count(),75);
    assert.equal(await c.locator('.idea-practice a').count(),0);
    await c.locator('.idea-practice img').first().evaluate(e=>e.decode());
    await shot('practices');await cardShot('.idea-practice','practices');
    await c.click('#practiceKinds [data-kind="프로팀 훈련"]');
    assert.equal(await c.locator('.idea-practice').count(),130);
    if(mode.size==='desktop'){
      // A 1677px window gives the embedded board 1016px. This is where
      // the editor used to float a second text panel over the right goal.
      await page.setViewportSize({width:1677,height:884});
      // The first club card previews automatically after reconciliation. Complete
      // that initial load before intercepting the next selection's stylesheet.
      assert.equal(await c.locator('.idea-club').first().getAttribute('data-practice'),'PS088');
      await c.waitForSelector('#cvMask.on #cvFrame[src*="PS088"]:not([aria-busy])');
      const loaded=[];
      const track=req=>{
        const u=new URL(req.url());
        if(u.searchParams.get('community_view')==='1')loaded.push(u.searchParams.get('post'));
      };
      page.on('request',track);
      let resume;
      const hold=new Promise(resolve=>{resume=resolve;});
      await context.route('**/community-detail.css*',async route=>{await hold;await route.fallback();},{times:1});
      const select=code=>c.locator('[data-practice="'+code+'"] .field-open').click();
      await select('PS024');
      await c.waitForSelector('#cvMask.on #cvWait');
      assert.equal(await c.locator('#cvFrame').evaluate(f=>getComputedStyle(f).opacity),'0');
      await c.frameLocator('#cvFrame').locator('#cdPlayerStyle').waitFor({state:'attached'});
      await page.waitForTimeout(550);
      assert.equal(await c.locator('#cvWait').isVisible(),true,'a slow stylesheet keeps the incomplete board covered');
      resume();
      await c.waitForSelector('#cvMask.on #cvFrame:not([aria-busy])');
      const v=await(await c.locator('#cvFrame').elementHandle()).contentFrame();
      const visible=await v.evaluate(()=>({
        width:innerWidth, editor:getComputedStyle(document.getElementById('editorPanel')).display,
        toolbar:document.getElementById('boardPageStrip').getClientRects().length,
        field:document.getElementById('boardStage').clientWidth,
        ready:!document.documentElement.classList.contains('comm-boot')
      }));
      assert.ok(visible.width>=1000 && visible.field>visible.width-50 && visible.ready,JSON.stringify(visible));
      assert.equal(visible.editor,'none');
      assert.equal(visible.toolbar,0);
      assert.equal(await c.locator('#cvWait').isVisible(),false);
      await select('PS024');
      await c.click('#csPrev');
      await c.waitForSelector('#cvMask.on #cvFrame[src*="PS088"]:not([aria-busy])');
      await c.click('#cvClose');
      await c.waitForSelector('#cvMask:not(.on)',{state:'attached'});
      page.off('request',track);
      assert.deepEqual(loaded,['club-PS024','club-PS088'],'one board load per new selection');
      await page.setViewportSize({width:mode.width,height:900});
    }
    await c.fill('#commSearch','PS088');
    // The shared feed and practice catalog can finish while the chosen board is in flight.
    let repainted=false;
    await context.route('**/studio/club-training/PS088.json',async route=>{
      await c.evaluate(()=>document.querySelector('#commSearch').dispatchEvent(new Event('input',{bubbles:true})));
      repainted=true;
      await route.fallback();
    },{times:1});
    await c.click('.idea-club .field-open');
    await c.waitForSelector('#csPane #cvMask.cs-inline.on');
    assert.equal(repainted,true);
    assert.equal(await c.locator('#grid .idea-club[aria-current=true]').getAttribute('data-practice'),'PS088');
    await c.frameLocator('#cvFrame').locator('body.comm-viewing').waitFor();
    assert.match(await c.locator('#cdBody .cd-author').textContent(),/프로세스 아이디어/);
    await c.click('#cd-tab-post');
    assert.match(await c.locator('#cd-panel-post').innerText(),/AC 밀란[\s\S]*재탈취[\s\S]*설계해 보세요[\s\S]*영상 출처/);
    assert.equal(await c.locator('#cdReport').count(),0);
    await c.click('#cvClose');
    await c.fill('#commSearch','');
    await c.click('#practiceKinds [data-kind=""]');
    await c.fill('#commSearch','5v2 8v5');
    assert.equal(await c.locator('.idea-practice').count(),1);
    await c.click('.idea-practice .field-open');await c.waitForSelector('#cvMask.on');
    await c.frameLocator('#cvFrame').locator('body.comm-viewing').waitFor();
    assert.equal(await c.locator('#cdReport,#cdBody a').count(),0);
    assert.match(await c.locator('#cdBody .cd-author').textContent(),/프로세스 아이디어/);
    assert.match(await c.locator('#cdBody .cd-facts').textContent(),/13명/);
    assert.match(await c.locator('#cd-panel-description').textContent(),/훈련 목적.*준비물.*미니 골대 4개.*훈련 방법.*작전판 따라 보기.*다시 보기.*선수 과제/s);
    const pitch=await (await c.waitForSelector('#cvFrame')).contentFrame();
    const controls=pitch.locator('#commPlayControls button');
    await controls.first().waitFor();
    const timing=await pitch.evaluate(()=>{
      const frames=anim.frames;
      const seconds=frames.reduce((sum,f,i)=>sum+animHold+(i+1<frames.length?f.dur/animMoveSpeed(f):0),0);
      const j=frames.findIndex(f=>f.cap.startsWith('다시 보기'));
      const a=frames[j-1],b=frames[j];
      renderInterp(a.snap,b.snap,.5,a.curves);
      const cut=state.ball.x===b.snap.ball.x&&state.ball.y===b.snap.ball.y;
      renderInterp(frames[0].snap,frames[0].snap,0);
      const goals=state.equipment.filter(p=>p.team==='minigoal');
      const aligned=goals.length===4&&goals.every(p=>tokenTransform(p)===PSPracticeBoard.goalTransform(p));
      return {seconds,cut,aligned};
    });
    assert.ok(timing.seconds>=60&&timing.cut&&timing.aligned);
    if(mode.size==='desktop'){
      const position=await pitch.evaluate(()=>({ball:state.ball.x,runner:state.players[5].x}));
      await controls.first().click();
      await pitch.waitForFunction(({ball,runner})=>animPlaying&&Math.abs(state.ball.x-ball)>5&&Math.abs(state.players[5].x-runner)>3,position,{timeout:6000});
      await controls.nth(1).click();
      assert.equal(await pitch.evaluate(()=>animPlaying),false);
      await controls.first().click();
      await controls.nth(2).click();
      assert.equal(await pitch.evaluate(()=>animPlaying),false);
    }
    assert.match(await c.locator('#cd-panel-coaching').textContent(),/미니 골대로 마무리하면 2점/);
    assert.match(await c.locator('#cd-panel-progressions').textContent(),/첫 패스부터 압박/);
    await page.screenshot({path:path.join(out,mode.width+'-practice-board.png')});
    await c.click('#cd-tab-coaching');
    await c.locator('#cdBody').evaluate(el=>el.scrollIntoView({block:'start'}));
    await page.screenshot({path:path.join(out,mode.width+'-practice-detail.png')});
    if(mode.size==='desktop'){
      await c.click('#cdCopy');
      await c.waitForFunction(()=>document.getElementById('cdCopy').textContent.includes('담겼어요'));
      await c.click('#cvClose');await c.click('.idea-practice .field-open');
      await c.click('#cdCopy');
      await c.waitForFunction(()=>document.getElementById('cdCopy').textContent.includes('이미'));
      const copy=await c.evaluate(async()=>JSON.parse((await window.storage.get('cs_drill_lib_v1')).value).filter(x=>x.srcComm?.id==='practice-002'));
      assert.equal(copy.length,1);
      assert.equal(copy[0].snap.players.length,13);
      assert.ok(copy[0].frames.length>=7&&copy[0].trainings[0].frames.length===copy[0].frames.length);
      assert.match(copy[0].overview,/공략한다/);
      assert.match(copy[0].method,/훈련 목적.*훈련 방법.*8대5/s);
      assert.equal(copy[0].roster.field,13);
      assert.equal(copy[0].trainings[0].method,copy[0].method);
      assert.ok(copy[0].method.includes('미니 골대 4개')&&copy[0].method.includes('작전판 따라 보기'));
      assert.ok(!copy[0].thumb,'vault generates a new thumbnail from the saved board');
      assert.ok(!JSON.stringify(copy).includes('instagram'));
      assert.equal(copy[0].snap.tokShape,'shirt');
      assert.equal(copy[0].snap.pitchTheme,'grass');
    }
    await c.click('#cvClose');
    await c.fill('#commSearch','');
    await c.click('#prTabTraining');await c.waitForSelector('.pt-training');
    const closeCourse=async()=>{
      await c.locator(mode.size==='phone'?'#csList':'#cvClose').click();
      await c.waitForFunction(()=>!document.getElementById('cvMask').classList.contains('on'));
    };
    const courseLayout=async()=>{
      await c.waitForSelector('#cvMask.ct-reader.cs-inline.on');
      assert.deepEqual((await c.locator('#cdBody .cd-tabs button').allTextContents()).slice(0,3),['훈련 방법','코칭 포인트','난이도 조절']);
      assert.deepEqual(await c.locator('.ct-facts dt').allTextContents(),['인원','권장 크기','시간','준비물']);
      assert.equal(await c.locator('.cv-head #cdCopy').count(),1);
      const frame=await c.locator('#cvFrame').boundingBox(),info=await c.locator('.ct-info').boundingBox();
      assert.ok(frame.width>frame.height,'native board is horizontal');
      assert.ok(info.x>=frame.x+frame.width-1||info.y>=frame.y+frame.height-1,'facts beside or below board');
      assert.ok(await c.locator('.cv-shell').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      return frame.width;
    };
    if(mode.size!=='phone')await c.waitForSelector('#cvMask.ct-reader.on');
    if(!await c.locator('#commTopics').evaluate(el=>el.open))await c.locator('#commTopics > summary').click();
    await c.locator('select[aria-label="훈련 목적 선택"]').selectOption(T.catalog.posts[0].purpose);
    await c.waitForSelector('.pt-training');
    const drill=await fit('.pt-training');
    assert.ok((await c.locator('.pt-training .field-facts').first().textContent()).includes(T.catalog.posts[0].min+'–'+T.catalog.posts[0].max+'명')||T.catalog.posts[0].min===T.catalog.posts[0].max,'real catalog player range');
    await shot('training');await cardShot('.pt-training','training');await c.locator('.pt-training').first().click();await c.waitForSelector('#cvMask.on');
    const courseWidth=await courseLayout();
    await closeCourse();
    await c.locator('#ctCategory').selectOption('club');await c.waitForSelector('.pt-club-card');
    assert.equal(await c.locator('.pt-club-card').count(),18);
    assert.equal(await c.locator('.pt-club-card a').count(),0);
    await c.locator('#processTrainingFilters .pt-club-types button').nth(1).click();
    assert.equal(await c.locator('#commCount').textContent(),'훈련 60개');
    await c.click('.pt-club-more');
    assert.equal(await c.locator('.pt-club-card').count(),36);
    await c.locator('#processTrainingFilters .pt-club-types button').first().click();
    const club=await fit('.pt-club-card');
    await c.locator('.pt-club-card img').first().evaluate(e=>e.decode());
    assert.deepEqual(await c.locator('#ctCategory option').allTextContents(),['목적별','구단별']);
    await cardShot('.pt-club-card','clubs');
    await c.locator('.pt-club-card .field-open').first().click();
    await c.waitForSelector('#cvMask.on');
    assert.match(await c.locator('#cdBody .cd-author').textContent(),/프로세스 훈련/);
    assert.ok(Math.abs(await courseLayout()-courseWidth)<2);
    await closeCourse();
    await c.click('#prTabFifa');await c.waitForSelector('.fi-anim .fi-play');
    assert.equal(await c.locator('#prTabFifa').getAttribute('aria-pressed'),'true');
    assert.equal(await c.locator('#commFieldKinds').isVisible(),false,'member types belong to the member feed');
    assert.equal(await c.locator('#upBtn').isVisible(),false,'FIFA has no member upload action');
    assert.equal(await c.locator('#grid .cc-coach').count(),0,'FIFA contains only catalog exercises');
    const fifa=await fit('.fi-anim');await shot('fifa-play');await cardShot('.fi-anim','fifa-play');
    for(const other of [practice,drill,club,fifa])assert.ok(Math.abs(other.cardWidth-coachCard.cardWidth)<=1,'uniform field card width');
    const play=c.locator('.fi-anim .fi-play').first();
    assert.ok((await play.boundingBox()).height>=44,'FIFA action is tappable');
    await play.click();
    assert.ok(Math.abs(await courseLayout()-courseWidth)<2);
    const source=c.locator('#cdBody .fi-go');
    assert.equal(await source.getAttribute('href'),await c.locator('.fi-anim .fi-go').first().getAttribute('href'));
    assert.ok((await source.boundingBox()).height>=44);
    const firstTitle=await c.locator('#cvTitle').innerText();
    const step=c.locator('#prCvTabs button').nth(1);
    await step.click();
    await c.waitForSelector('#prCvTabs button:nth-child(2)[aria-pressed=true]');
    assert.equal(await c.locator('#cvTitle').innerText(),firstTitle);
    const stage=await c.locator('#cvFrame').getAttribute('src');
    const [sourcePopup]=await Promise.all([context.waitForEvent('page'),source.click()]);await sourcePopup.waitForLoadState('domcontentloaded');
    assert.equal(sourcePopup.url(),await source.getAttribute('href'));await sourcePopup.close();
    assert.equal(await c.locator('#cvFrame').getAttribute('src'),stage,'FIFA source leaves the selected stage intact');
    await closeCourse();
    const external=c.locator('.fi-card:not(.fi-anim)').first();await scrollCard('.fi-card:not(.fi-anim)');
    const link=await fit('.fi-card:not(.fi-anim)');
    assert.equal(await external.locator('.fi-src').textContent(),'외부 자료');
    assert.equal(await external.locator('.fi-play').count(),0,'external-only cards cannot promise native playback');
    assert.ok(link.cardWidth<=fifa.cardWidth+1,'external cards fit in the same catalog');
    await page.screenshot({path:path.join(out,`${mode.width}-${mode.dark?'dark':'light'}-fifa-link.png`)});
    await cardShot('.fi-card:not(.fi-anim)','fifa-link');
    const [popup]=await Promise.all([context.waitForEvent('page'),external.click()]);await popup.waitForLoadState('domcontentloaded');assert.equal(popup.url(),await external.getAttribute('href'));await popup.close();
    await c.click('#prTabMember');
    assert.deepEqual(await c.locator('#grid .cc-coach .tt').allTextContents(),[coach.title]);
    assert.equal(await c.locator('#upBtn').isVisible(),true,'member uploads stay in member resources');
    assert.deepEqual(writes,[],'browsing these cards does not publish community writes');
    assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[]);
    report.push({...mode,letter,coach:coachCard,practice,drill,club,fifa,link});console.log('verified',mode.width,mode.dark?'dark':'light');await context.close();
  }
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,modes:report.map(r=>r.width)}));
}finally{fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify(observations,null,2));for(const b of Object.values(browsers))await b.close();await fx.close();}
