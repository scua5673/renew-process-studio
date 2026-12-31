import assert from 'node:assert/strict';
import {openApp,startFixture} from '../fixtures/team-app.mjs';
const mobile=process.env.PS_BROWSER_ENGINE==='webkit';
const fx=await startFixture(),browsers={};
const sample={number:8,title:'리버 플레이트에서 보낸 2주',speaker:'JFA 드림 로드',topic:'유소년 육성',
  revision:1,hidden:false,source_url:'https://www.youtube.com/watch?v=iy6KVYXd3xI',written:true,
  minutes:3,body:'첫 수비 훈련\n\n## 공을 빼앗은 뒤에도 남은 과제\n\n이야기',seconds:1015,audio_path:'00000000-0000-4000-8000-000000000000.m4a'};
const posts=[sample];
let uploads=0;
const pcm=Buffer.alloc(44+8000*2*6);
pcm.write('RIFF');pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);
pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(8000,24);pcm.writeUInt32LE(16000,28);
pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(pcm.length-44,40);
try{
 const {page,context,logs}=await openApp(fx,mobile?'phone':'desktop',{browsers,csp:true,phoneStart:true});
 const start=logs.length;
 page.setDefaultTimeout(30000);
 page.removeAllListeners('dialog');page.on('dialog',d=>d.accept());
 await context.route('**/rest/v1/rpc/ps_reading_feed',route=>{
   const admin=route.request().headers().authorization==='Bearer fixture-access-A';
   return route.fulfill({json:{admin,posts:posts.filter(p=>!p.deleted_at&&(admin||!p.hidden))}});
 });
 await context.route('**/rest/v1/ps_reading_posts?*',route=>{
   const req=route.request(),url=new URL(req.url());
   const current=posts.find(p=>'eq.'+p.number===url.searchParams.get('number'));
   if(req.method()==='GET'&&url.searchParams.get('deleted_at')==='not.is.null')
     return route.fulfill({json:posts.filter(p=>p.deleted_at)});
   if(req.method()==='GET')return route.fulfill({json:current?[current]:[]});
   if(req.headers().authorization!=='Bearer fixture-access-A') return route.fulfill({status:403});
   if(req.method()==='PATCH'){
     if(url.searchParams.get('revision')!=='eq.'+current.revision)return route.fulfill({json:[]});
     Object.assign(current,req.postDataJSON(),{revision:current.revision+1});
     return route.fulfill({json:[current]});
   }
   posts.unshift({...req.postDataJSON(),number:9,revision:1,minutes:1,written:true,hidden:false});
   return route.fulfill({json:[posts[0]]});
 });
 await context.route('**/storage/v1/object/**',route=>{
   const r=route.request(),path=new URL(r.url()).pathname;
   if(r.method()==='GET')return route.fulfill({contentType:'audio/wav',body:pcm});
   if(path.includes('/sign/'))return route.fulfill({json:{signedURL:path.slice('/storage/v1'.length)+'?token=mock'}});
   uploads++;return route.fulfill({json:{Key:path}});
 });
 await page.locator('#appSeg button[data-app="community"]').click();
 // WebKit routes object URLs through the fixture's static file handler unless explicitly continued.
 await context.route(u=>u.protocol==='blob:' && u.origin===fx.base,route=>route.continue());
 const frame=page.frameLocator('#fComm'), l=s=>frame.locator(s);
 await l('#prTabRead').click();
 await l('#readingLibrary #more').click();
 await l('#prTabPodcast').click();
 await l('[data-write]').waitFor();
 if(mobile)await l('[data-select="8"]').click();
 await l('[data-original]').waitFor();
 assert.equal(await l('[data-original]').getAttribute('href'),sample.source_url);
 assert.equal(await l('.podcast-film iframe').count(),0);
 await l('[data-feature-play]').click();
 await l('[data-feature-play]').filter({hasText:'일시정지'}).waitFor();
 if(mobile)await l('#csList').click();
 await l('[data-write]').click();
 const dialog=l('dialog.reading-editor');
 assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await dialog.locator('[name=title]').fill('연습 <b>메모</b>');
 await dialog.locator('[name=body]').fill('## 첫 번째\n\n<img src=x> 자료');
 await dialog.locator('[name=source_url]').fill('https://example.org/original');
 await dialog.locator('[data-preview]').click();
 assert.equal(await dialog.locator('.reading-preview h4').innerText(),'첫 번째');
 assert.equal(await dialog.locator('.reading-preview img').count(),0);
 await dialog.locator('[type=submit]').click();
 await l('[data-feature-title]').filter({hasText:'메모'}).waitFor();
 assert.equal(await l('[data-feature-play]').isVisible(),false);
 assert.equal(await l('.podcast-read-body img,.podcast-row-title b').count(),0);
 await l('[data-edit]').click();
 await dialog.locator('[name=title]').fill('다시 쓰기');
 await dialog.locator('[name=audio]').setInputFiles({name:'read.wav',mimeType:'audio/wav',buffer:pcm});
 const ctx=await (await page.waitForSelector('#fComm')).contentFrame();
 await ctx.waitForFunction(()=>document.querySelector('dialog audio').duration>0);
 await dialog.locator('[type=submit]').click();
 await l('[data-feature-title]').filter({hasText:'다시 쓰기'}).waitFor();
 assert.equal(uploads,1);
 assert.equal(await l('[data-feature-play]').isVisible(),true);
 await l('[data-visibility]').click();
 await ctx.waitForFunction(()=>document.querySelector('[data-select="9"]').textContent.includes('숨김'));
 if(mobile)await l('#csList').click();
 await l('[data-select="9"]').click();
 assert.equal(await l('[data-share-toggle]').isVisible(),false);
 await l('[data-visibility]').click();
 await ctx.waitForFunction(()=>!document.querySelector('[data-select="9"]').textContent.includes('숨김'));
 if(mobile)await l('#csList').click();
 await l('.reading-search').fill('리버');
 assert.equal(await l('.podcast-episode:not([hidden])').count(),1);
 const bin=l('.reading-trash');
 await l('.reading-search').fill('');
 if(mobile) await l('[data-select="9"]').click();
 await l('[data-delete]').click();
 assert.match(await bin.innerText(),/9화 · 다시 쓰기/);
 await bin.getByRole('button',{name:'취소'}).click();
 assert.equal(posts[0].deleted_at,undefined);
 await l('[data-delete]').click();
 posts[0].revision++;
 await bin.getByRole('button',{name:'휴지통으로 이동'}).click();
 await bin.getByText(/이미 변경된/).waitFor();
 assert.equal(posts[0].deleted_at,undefined);
 posts[0].revision--;
 await bin.getByRole('button',{name:'휴지통으로 이동'}).click();
 await l('[data-select="9"]').waitFor({state:'detached'});
 assert.equal(posts[0].hidden,true);
 assert.equal(posts[0].deleted_at,'now');
 assert.equal(await l('[data-audio-episode="9"]').count(),0);
 await l('[data-trash]').click();
 await bin.getByRole('button',{name:'복원'}).waitFor();
 assert.equal(await bin.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 await bin.getByRole('button',{name:'복원'}).click();
 await l('[data-feature-title]').filter({hasText:'다시 쓰기'}).waitFor();
 assert.equal(posts[0].deleted_at,null);
 assert.equal(posts[0].hidden,true);
 assert.equal(await l('[data-visibility]').innerText(),'다시 공개');
 await l('[data-visibility]').click();
 await ctx.waitForFunction(()=>!document.querySelector('[data-select="9"]').textContent.includes('숨김'));
 if(mobile) await l('#csList').click();
 await l('[data-trash]').click();
 await bin.getByText('휴지통이 비어 있어요.').waitFor();
 await bin.locator('[data-cancel]').click();
 assert.deepEqual(logs.slice(start).filter(x=>x.type==='pageerror'),[]);
 console.log('Admin create, preview, safe text, original link, playback, attach, edit, hide/restore, search, cancel, stale deletion, trash and private restore passed');
} finally {
 await Promise.all(Object.values(browsers).map(b=>b.close()));
 await fx.close();
}
