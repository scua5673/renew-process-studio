import assert from 'node:assert/strict';
import { openApp, startFixture } from '../fixtures/team-app.mjs';

// A minute of silent PCM for playback and screen changes without network.
const pcm = Buffer.alloc(44 + 16000 * 60);
pcm.write('RIFF', 0);
pcm.writeUInt32LE(pcm.length - 8, 4);
pcm.write('WAVEfmt ', 8);
pcm.writeUInt32LE(16, 16);
pcm.writeUInt16LE(1, 20);
pcm.writeUInt16LE(1, 22);
pcm.writeUInt32LE(8000, 24);
pcm.writeUInt32LE(16000, 28);
pcm.writeUInt16LE(2, 32);
pcm.writeUInt16LE(16, 34);
pcm.write('data', 36);
pcm.writeUInt32LE(pcm.length - 44, 40);

const mobile = process.env.PS_BROWSER_ENGINE === 'webkit';
const dark = process.env.PS_COMMUNITY_READ_DARK === '1';
const fx = await startFixture(), browsers = {};
try {
  const { page, context, logs } = await openApp(fx, mobile ? 'phone' : 'desktop', {
    guest: true, csp: true, browsers, phoneStart: true, dark,
    init: { fn: () => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async url => { window.lastCopiedLink = url; } }
      });
    } }
  });
  const requests = [];
  await context.route('https://processfootball.com/podcast/*.m4a', route => {
    requests.push(new URL(route.request().url()).pathname);
    const range=/^bytes=(\d+)-(\d*)/.exec(route.request().headers().range||'');
    const headers={'accept-ranges':'bytes'};
    if(!range)return route.fulfill({headers,contentType:'audio/wav',body:pcm});
    const start=Number(range[1]),end=Math.min(Number(range[2]||pcm.length-1),pcm.length-1);
    headers['content-range']='bytes '+start+'-'+end+'/'+pcm.length;
    return route.fulfill({status:206,headers,contentType:'audio/wav',body:pcm.subarray(start,end+1)});
  });

  await page.locator('#appSeg button[data-app="community"]').click();
  const community = page.frameLocator('#fComm');
  if (mobile) await community.locator('#commFiltBtn').waitFor();
  await community.locator('#prTabRead').click();
  const shelf=community.locator('#readingLibrary');
  await shelf.locator('[data-play="51"]').waitFor();
  assert.equal(await shelf.locator('article').count(),18);
  assert.equal(await community.locator('#clTitle').innerText(),'라파우사');
  assert.equal(await shelf.locator('.cover').count(),18);
  assert.equal(await shelf.locator('.spine').count(),0);
  assert.equal(await shelf.locator('.cover [lang=ko]').count(),18);
  assert.equal(await shelf.locator('.cover [lang=en]').count()>=11,true);
  if(mobile)assert.equal(await shelf.locator('.rail').first().evaluate(el=>{
    const boxes=Array.from(el.children,b=>b.getBoundingClientRect());
    return boxes.filter(b=>b.top===boxes[0].top).length;
  }),3);
  assert.ok(await shelf.locator('article').evaluateAll(rows=>rows.every(row=>{
    const title=row.querySelector('.title');
    return row.scrollWidth<=row.clientWidth+2 && title.scrollHeight<=title.clientHeight+2;
  })));
  await shelf.locator('input').fill('스캐닝');
  assert.equal(await shelf.locator('article').count(),1);
  await shelf.locator('input').fill('');
  await shelf.locator('[data-mode="listen"]').click();
  assert.equal(await shelf.locator('article').count(),7);
  await shelf.locator('[data-mode="read"]').click();
  assert.equal(await shelf.locator('[data-play]').count(),0);
  await shelf.locator('[data-mode="all"]').click();
  await shelf.locator('#more').click();
  await community.locator('#prTabPodcast').click();
  const tab = community.locator('#prTabPodcast');
  const articlesTab = community.locator('#prTabProc');
  assert.deepEqual(await community.locator('#commReadSource button').allTextContents(), ['팟캐스트', '아티클']);
  assert.equal(await community.locator('#commFiltBtn').isVisible(), false, 'the podcast has no member list filters');
  await community.locator('#commPodcast').waitFor();
  assert.equal(await tab.getAttribute('aria-pressed'), 'true');
  await community.locator('[data-select="7"]').waitFor();
  assert.equal(await community.locator('[data-write]').isVisible(),false);
  assert.equal(await community.locator('.podcast-episode').count(), 7);
  assert.equal(await community.locator('.podcast-episode:not([hidden])').count(), 7);
  if (mobile) await community.locator('.podcast-episode [data-select]').first().click();
  const feature = community.locator('.podcast-feature');
  assert.match(await feature.locator('h3').innerText(), /부드러움보다 강한 것은 없다/);
  assert.equal(await community.locator('#upBtn').isVisible(), false);
  assert.equal(await community.locator('#commSearch').isVisible(), false);
  assert.equal(await community.locator('.comm-shell').isVisible(), false);
  assert.deepEqual(requests, [], 'opening the tab does not preload episode audio');

  for (const width of mobile ? [320, 375] : [768, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    const layout = await community.locator('#prSeg').evaluate(item => ({
      docWidth: document.documentElement.scrollWidth,
      viewport: innerWidth,
      labels: [...item.children].map(el => el.textContent),
      tabRows: new Set([...item.children].map(el => el.offsetTop)).size
    }));
    assert.equal(layout.docWidth, layout.viewport);
    assert.deepEqual(layout.labels, ['훈련', '라파우사', '전술노트', '자료실', '참여']);
    assert.equal(layout.tabRows, 1);
    const sources = await community.locator('#commReadSource button').evaluateAll(buttons => buttons.map(button => {
      const rect = button.getBoundingClientRect();
      return { height: rect.height, top: rect.top, right: rect.right, viewport: innerWidth };
    }));
    assert.ok(sources.every(source => source.height >= 44 && source.right <= source.viewport && source.top === sources[0].top));
  }

  const activeAudio = community.locator('[data-audio-episode="7"]');
  await feature.getByRole('button', { name: '재생', exact: true }).click();
  const frame = await (await page.waitForSelector('#fComm')).contentFrame();
  await frame.waitForFunction(() => document.querySelector('[data-audio-episode="7"]').currentTime > 0);
  assert.ok(requests.includes('/podcast/john-wooden-coaching.m4a'));
  await feature.getByRole('button', { name: '일시정지', exact: true }).waitFor();
  await feature.getByRole('slider', { name: '재생 위치' }).fill('9');
  await frame.waitForFunction(() => document.querySelector('[data-audio-episode="7"]').currentTime >= 9);

  await feature.getByRole('button', { name: '글로 읽기', exact: true }).click();
  const reader = community.locator('.podcast-reader');
  const mini = page.locator('.podcast-mini');
  await reader.getByRole('heading', { name: '첫 훈련에서 양말과 신발끈을 점검한 이유' }).waitFor();
  assert.equal(await feature.isVisible(), true, 'playback and article share the right pane');
  assert.ok(await reader.locator('.podcast-read-body p').count() > 6, 'the full episode article is in the app');
  assert.equal(await reader.getByRole('link', { name: '공식 글 보기 ↗' }).getAttribute('href'),
    'https://processfootball.com/podcast/john-wooden-coaching/');
  await reader.evaluate(e => e.scrollTop = 420);
  await frame.waitForFunction(() => document.querySelector('.podcast-reader').scrollTop > 100);
  assert.ok(Math.abs(await community.locator('#commHeader').evaluate(header => header.getBoundingClientRect().top)) < 1,
    'the community header stays pinned in episode articles');
  assert.equal(await frame.evaluate(()=>window.scrollY),0);
  assert.equal(await activeAudio.evaluate(audio => audio.paused), false);
  await mini.waitFor();
  const progress = mini.getByRole('progressbar', { name: '팟캐스트 재생 진행률' });
  assert.ok(Number(await progress.getAttribute('aria-valuenow')) > 0, 'mini player shows the real playback position');
  await reader.evaluate(e => e.scrollTop = 0);
  await reader.getByRole('button', { name: '팟캐스트 공유' }).click();
  await reader.getByRole('button', { name: '회차 공유' }).click();
  assert.equal(await tab.evaluate(() => window.lastCopiedLink), fx.base + '/studio/app.html?podcast=7');
  assert.equal(await reader.isVisible(), true);

  async function assertAdvancing() {
    const currentTime = await activeAudio.evaluate(audio => audio.currentTime);
    await frame.waitForFunction(time => {
      const audio = document.querySelector('[data-audio-episode="7"]');
      return !audio.paused && audio.currentTime > time + 0.1;
    }, currentTime);
  }

  await articlesTab.click();
  await community.locator('.pl-row').first().waitFor();
  assert.equal(await feature.isVisible(), false);
  assert.deepEqual(await community.locator('#commArticleKinds button').allTextContents(), ['레터', '해외 번역', '자료 요약']);
  await mini.waitFor();
  await assertAdvancing();
  await community.locator('#prTabFiles').click();
  await mini.waitFor();
  await assertAdvancing();
  await page.locator('#appSeg button[data-app="board"]:not([data-train])').click();
  await page.locator('body[data-ps-app="board"]').waitFor();
  await mini.waitFor();
  await assertAdvancing();
  await mini.getByRole('button', { name: '일시정지', exact: true }).click();
  await frame.waitForFunction(() => document.querySelector('[data-audio-episode="7"]').paused);
  await mini.getByRole('button', { name: '재생', exact: true }).click();
  await assertAdvancing();
  await mini.getByRole('button', { name: /존 우든/ }).click();
  await feature.getByRole('button', { name: '일시정지', exact: true }).waitFor();
  await mini.waitFor({state:'hidden',timeout:3000});
  assert.equal(await mini.isVisible(), false);

  if (mobile) await community.locator('#csList').click();
  const next = community.locator('[data-episode="2"]');
  await next.locator('[data-select]').click();
  assert.match(await feature.locator('h3').innerText(), /티아고 알칸타라/);
  await mini.waitFor();
  await assertAdvancing();
  await feature.getByRole('button', { name: '재생', exact: true }).click();
  await frame.waitForFunction(() => {
    const current = document.querySelector('[data-audio-episode="2"]');
    const previous = document.querySelector('[data-audio-episode="7"]');
    return previous.paused && !current.paused && current.currentTime > 0;
  });
  await community.getByRole('button', { name: '팟캐스트 공유', exact: true }).click();
  await community.locator('.podcast-share').getByRole('button', { name: '회차 공유', exact: true }).click();
  const shared = await tab.evaluate(() => window.lastCopiedLink);
  assert.equal(shared, fx.base + '/studio/app.html?podcast=2');

  await page.goto(shared);
  await page.locator('body[data-ps-app="community"]').waitFor();
  await feature.getByRole('button', { name: '재생', exact: true }).waitFor();
  assert.match(await feature.locator('h3').innerText(), /티아고 알칸타라/);
  assert.equal(await community.locator('[data-audio-episode="2"]').evaluate(player => player.paused), true);
  assert.equal(await page.evaluate(() => window.PSSync.session()), null);

  await tab.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: () => Promise.reject(new Error('denied')) }
    });
  });
  await community.getByRole('button', { name: '팟캐스트 공유', exact: true }).click();
  await community.getByRole('button', { name: '전체 공유', exact: true }).click();
  const manualLink = community.locator('.podcast-share .podcast-share-link');
  await manualLink.waitFor();
  assert.equal(await manualLink.inputValue(), fx.base + '/studio/app.html?podcast=all');

  await articlesTab.click();
  await community.getByRole('button', { name: '해외 번역', exact: true }).click();
  await community.locator('[data-resource="small-sided-games-pitch-size"]').click();
  await community.getByRole('heading', { name: '소규모 게임에서 경기장을 언제 좁히고 언제 넓힐까?', exact: true }).waitFor();
  assert.match(await community.locator('.pl-resource-credit').textContent(), /Michael C\. Rumpf/);
  const sourceLinks = community.locator('.pl-resource-reader .pl-title');
  const original = sourceLinks.getByRole('link', { name: '원문 보기 ↗', exact: true });
  assert.match(await original.getAttribute('href'), /^https:\/\/www\.frontiersin\.org\/.*10\.3389\/fspor\.2025\.1592536\/full$/);
  assert.equal(await sourceLinks.getByRole('link', { name: 'CC BY 4.0 ↗', exact: true }).getAttribute('href'), 'https://creativecommons.org/licenses/by/4.0/');
  assert.ok((await original.boundingBox()).height >= 44, 'the original link is tappable');
  assert.equal(await community.locator('#commSearch').isVisible(), !mobile, 'search stays in the catalog');
  assert.equal(await community.locator('.pl-resource-practice').getByRole('heading', { name: '훈련장에서 해보기' }).isVisible(), true);
  await community.locator('[data-resource-back]').click();
  assert.equal(await community.locator('#commSearch').isVisible(), true);
  assert.equal(await community.locator('#grid').evaluate(grid => grid.ownerDocument.activeElement?.dataset.resource), 'small-sided-games-pitch-size');
  await community.getByRole('button', { name: '자료 요약', exact: true }).click();
  const summary = community.locator('[data-resource="scanning-before-receiving"]');
  await summary.waitFor();
  await community.locator('#commSearch').fill('Innovation Hub');
  assert.equal(await community.locator('[data-resource]').count(), 1, 'article search includes the publisher');
  await summary.click();
  await community.getByRole('heading', { name: '받기 전에 몇 번을 보는가', exact: true }).waitFor();
  assert.match(await community.getByRole('link', { name: '원문 보기 ↗', exact: true }).getAttribute('href'), /^https:\/\/barcainnovationhub\.fcbarcelona\.com\//);
  await community.locator('[data-resource-back]').click();
  await community.locator('#commSearch').fill('');
  await community.getByRole('button', { name: '레터', exact: true }).click();
  await community.locator('[data-letter="2"]').click();
  await community.locator('[data-letter-reader="2"]').waitFor();
  await community.locator('[data-letter-jump="pl-training"]').click();
  await community.locator('[data-letter-play="2"]').first().click();
  await community.locator('#cvMask.on').waitFor();
  await community.locator('#cvClose').click();
  await community.locator('#cvMask.on').waitFor({ state: 'hidden' });
  await community.getByRole('button', { name: '관련 팟캐스트 듣기', exact: true }).click();
  const sharedFrame = await (await page.waitForSelector('#fComm')).contentFrame();
  await sharedFrame.waitForFunction(() => {
    const audio = document.querySelector('[data-audio-episode="1"]');
    return !audio.paused && audio.currentTime > 0;
  });
  await feature.getByRole('button', { name: '글로 읽기', exact: true }).click();
  assert.match(await reader.locator('#podcastReadTitle').textContent(), /세스크 파브레가스/);
  await mini.waitFor();
  assert.deepEqual(logs.filter(log => log.type === 'pageerror'), []);
  await community.locator('#prTabRead').click();
  await shelf.locator('input').fill('프로세스 레터');
  assert.equal(await shelf.locator('article').count(),0);
  await shelf.locator('input').fill('감독 논문');
  assert.equal(await shelf.locator('article').count(),7);
  await shelf.locator('.title[data-open="-1"]').click();
  const book=community.locator('#coachReader');
  await book.locator('h1').waitFor();
  assert.equal(await shelf.isVisible(),false);
  assert.equal(await community.locator('#prSeg').isVisible(),false);
  const full=await page.locator('#fComm').boundingBox();
  assert.ok(full.y===0 && full.height>=page.viewportSize().height-1,JSON.stringify(full));
  const pages=community.locator('#readingPager button');
  assert.ok(await pages.first().isDisabled());
  for(const name of ['피올리','이탈리아노','인자기','피를로','알레그리','모타','사리']){
    if(name!=='피올리')await pages.last().click();
    await book.locator('.pl-kicker').filter({hasText:name}).waitFor();
    assert.ok((await book.locator('.pl-body').innerText()).length>5000);
  }
  assert.ok(await pages.last().isDisabled());
  await pages.first().click();
  await book.locator('.pl-kicker').filter({hasText:'모타'}).waitFor();
  const readTop=await book.evaluate(el=>{el.scrollTop=1240;return el.scrollTop;});
  assert.ok(readTop>1000);
  await pages.last().click();
  await book.locator('.pl-kicker').filter({hasText:'사리'}).waitFor();
  assert.equal(await book.evaluate(el=>el.scrollTop),0);
  await pages.first().click();
  await book.locator('.pl-kicker').filter({hasText:'모타'}).waitFor();
  assert.ok(Math.abs(await book.evaluate(el=>el.scrollTop)-readTop)<2);
  await book.evaluate(el=>{el.scrollTop=2000;});
  await community.locator('#csList').click();
  await shelf.waitFor();
  assert.equal(await shelf.locator('input').inputValue(),'감독 논문');
  await shelf.locator('[data-id="-10"] .progress').waitFor();
  await shelf.locator('.title[data-open="-10"]').click();
  await book.locator('h1').waitFor();
  assert.ok(Math.abs(await book.evaluate(el=>el.scrollTop)-2000)<2);
  await community.locator('#csList').click();
  await shelf.locator('input').fill('');
  await shelf.locator('.title[data-open="49"]').click();
  await community.locator('[data-resource-reader]').getByText('받기 전에 몇 번을 보는가',{exact:true}).first().waitFor();
  await page.keyboard.press('Escape');
  await shelf.waitFor();
  await shelf.locator('[data-play="52"]').click();
  await sharedFrame.waitForFunction(()=>document.querySelector('[data-audio-episode="2"]').currentTime>0 && !document.querySelector('[data-audio-episode="2"]').paused);
  await sharedFrame.waitForFunction(()=>document.querySelector('[data-audio-episode="2"]').currentTime>=3);
  await feature.getByRole('button',{name:'일시정지',exact:true}).click();
  await sharedFrame.waitForFunction(()=>{
    const a=document.querySelector('[data-audio-episode="2"]');
    return a.paused && a.currentTime>=3;
  },null,{timeout:5000});
  await sharedFrame.evaluate(()=>location.reload());
  await community.locator('#prTabRead').click();
  await shelf.locator('.title[data-open="-10"]').click();
  await book.locator('h1').waitFor();
  assert.ok(Math.abs(await book.evaluate(el=>el.scrollTop)-2000)<2,'restore after reload');
  await community.locator('#csList').click();
  const resume=shelf.locator('[data-play="52"]');
  await resume.waitFor();
  assert.match(await resume.innerText(),/이어 듣기/);
  await resume.click();
  await sharedFrame.waitForFunction(()=>{
    const audio=document.querySelector('[data-audio-episode="2"]');
    return audio && !audio.paused && audio.currentTime>=3;
  },null,{timeout:2500});
  console.log('Podcast reader, continued playback, mini player, responsive tabs and guest share links passed.');
} finally {
  await Promise.all(Object.values(browsers).map(browser => browser.close()));
  await fx.close();
}
