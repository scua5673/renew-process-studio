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
    await c.click('#prTabRead');await c.click('#prTabProc');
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
      assert.equal(geometry.titleSize,'20px','title hierarchy: '+selector);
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
    await c.click('#prTabTraining');await c.waitForSelector('.pt-purpose');
    await c.locator('.pt-purpose').first().click();await c.waitForSelector('.pt-training');
    const drill=await fit('.pt-training');
    assert.ok((await c.locator('.pt-training-foot').first().textContent()).includes(T.catalog.posts[0].min+'–'+T.catalog.posts[0].max+'명')||T.catalog.posts[0].min===T.catalog.posts[0].max,'real catalog player range');
    await shot('training');await cardShot('.pt-training','training');await c.locator('.pt-training').first().click();await c.waitForSelector('#cvMask.on');
    await c.locator('#cvClose').click();await c.waitForFunction(()=>!document.getElementById('cvMask').classList.contains('on'));
    await c.click('#prTabFifa');await c.waitForSelector('.fi-anim .fi-play');
    assert.equal(await c.locator('#prTabFifa').getAttribute('aria-pressed'),'true');
    assert.equal(await c.locator('#commFieldKinds').isVisible(),false,'member types belong to the member feed');
    assert.equal(await c.locator('#upBtn').isVisible(),false,'FIFA has no member upload action');
    assert.equal(await c.locator('#grid .cc-coach').count(),0,'FIFA contains only catalog exercises');
    const fifa=await fit('.fi-anim');await shot('fifa-play');await cardShot('.fi-anim','fifa-play');
    const play=c.locator('.fi-anim .fi-play').first(),source=c.locator('.fi-anim .fi-go').first();
    assert.ok((await play.boundingBox()).height>=44&&(await source.boundingBox()).height>=44,'FIFA actions are tappable');
    await play.click();await c.waitForSelector('#cvMask.on');await c.locator('#cvClose').click();
    await c.waitForFunction(()=>!document.getElementById('cvMask').classList.contains('on'));
    const [sourcePopup]=await Promise.all([context.waitForEvent('page'),source.click()]);await sourcePopup.waitForLoadState('domcontentloaded');
    assert.equal(sourcePopup.url(),await source.getAttribute('href'));await sourcePopup.close();
    assert.equal(await c.locator('#cvMask.on').count(),0,'FIFA original does not also open the native viewer');
    const external=c.locator('.fi-card:not(.fi-anim)').first();await scrollCard('.fi-card:not(.fi-anim)');
    const link=await fit('.fi-card:not(.fi-anim)');
    assert.equal(await external.locator('.fi-src').textContent(),'외부 자료');
    assert.equal(await external.locator('.fi-play').count(),0,'external-only cards cannot promise native playback');
    assert.ok(link.height<fifa.height,'external cards stay compact beside diagrams');
    await page.screenshot({path:path.join(out,`${mode.width}-${mode.dark?'dark':'light'}-fifa-link.png`)});
    await cardShot('.fi-card:not(.fi-anim)','fifa-link');
    const [popup]=await Promise.all([context.waitForEvent('page'),external.click()]);await popup.waitForLoadState('domcontentloaded');assert.equal(popup.url(),await external.getAttribute('href'));await popup.close();
    await c.click('#prTabMember');
    assert.deepEqual(await c.locator('#grid .cc-coach .tt').allTextContents(),[coach.title]);
    assert.equal(await c.locator('#upBtn').isVisible(),true,'member uploads stay in member resources');
    assert.deepEqual(writes,[],'browsing these cards does not publish community writes');
    assert.deepEqual(logs.filter(l=>l.type==='pageerror'&&!/ResizeObserver loop/.test(l.text)),[]);
    report.push({...mode,letter,coach:coachCard,drill,fifa,link});console.log('verified',mode.width,mode.dark?'dark':'light');await context.close();
  }
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,modes:report.map(r=>r.width)}));
}finally{fs.writeFileSync(path.join(out,'observations.json'),JSON.stringify(observations,null,2));for(const b of Object.values(browsers))await b.close();await fx.close();}
