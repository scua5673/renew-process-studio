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
const fx = await startFixture(), browsers = {};
try {
  const { page, context, logs } = await openApp(fx, mobile ? 'phone' : 'desktop', {
    guest: true, csp: true, browsers, phoneStart: true,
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
    return route.fulfill({ contentType: 'audio/wav', body: pcm });
  });

  await page.locator('#appSeg button[data-app="community"]').click();
  const community = page.frameLocator('#fComm');
  const tab = community.locator('#prTabPodcast');
  await tab.click();
  await community.locator('#commPodcast').waitFor();
  assert.equal(await tab.getAttribute('aria-pressed'), 'true');
  assert.equal(await community.locator('.podcast-episode').count(), 7);
  assert.equal(await community.locator('#upBtn').isVisible(), false);
  assert.equal(await community.locator('#commSearch').isVisible(), false);
  assert.equal(await community.locator('.comm-shell').isVisible(), false);
  assert.deepEqual(requests, [], 'opening the tab does not preload episode audio');

  for (const width of mobile ? [320, 375] : [768, 1280]) {
    await page.setViewportSize({ width, height: 820 });
    const layout = await tab.evaluate(item => ({
      docWidth: document.documentElement.scrollWidth,
      viewport: innerWidth,
      tabRows: new Set([...item.parentElement.children].map(el => el.offsetTop)).size
    }));
    assert.equal(layout.docWidth, layout.viewport);
    assert.equal(layout.tabRows, width <= 540 ? 2 : 1);
  }

  const episode = community.locator('[data-episode="7"]');
  await episode.getByRole('button', { name: '재생', exact: true }).click();
  const frame = await (await page.waitForSelector('#fComm')).contentFrame();
  await frame.waitForFunction(() => document.querySelector('[data-episode="7"] audio').currentTime > 0);
  assert.ok(requests.includes('/podcast/john-wooden-coaching.m4a'));
  await episode.getByRole('button', { name: '일시정지', exact: true }).waitFor();

  await episode.getByRole('button', { name: '글로 읽기', exact: true }).click();
  const reader = episode.locator('.podcast-reader');
  await reader.getByRole('heading', { name: '첫 훈련에서 양말과 신발끈을 점검한 이유' }).waitFor();
  assert.ok(await reader.locator('.podcast-read-body p').count() > 6, 'the full episode article is in the app');
  assert.equal(await reader.getByRole('link', { name: '공식 글 보기 ↗' }).getAttribute('href'),
    'https://processfootball.com/podcast/john-wooden-coaching/');
  assert.equal(await episode.locator('audio').evaluate(audio => audio.paused), false);
  await episode.locator('[data-podcast-read-close]').click();
  assert.equal(await reader.isVisible(), false);

  const activeAudio = episode.locator('audio');
  async function assertAdvancing() {
    const currentTime = await activeAudio.evaluate(audio => audio.currentTime);
    await frame.waitForFunction(time => {
      const audio = document.querySelector('[data-episode="7"] audio');
      return !audio.paused && audio.currentTime > time + 0.1;
    }, currentTime);
  }

  await community.locator('#prTabProc').click();
  const mini = page.locator('.podcast-mini');
  await mini.waitFor();
  await assertAdvancing();
  await page.locator('#appSeg button[data-app="board"]:not([data-train])').click();
  await page.locator('body[data-ps-app="board"]').waitFor();
  await mini.waitFor();
  await assertAdvancing();
  await mini.getByRole('button', { name: '일시정지', exact: true }).click();
  await frame.waitForFunction(() => document.querySelector('[data-episode="7"] audio').paused);
  await mini.getByRole('button', { name: '재생', exact: true }).click();
  await assertAdvancing();
  await mini.getByRole('button', { name: /존 우든/ }).click();
  await episode.getByRole('button', { name: '일시정지', exact: true }).waitFor();
  assert.equal(await mini.isVisible(), false);

  const next = community.locator('[data-episode="2"]');
  await next.locator('summary').click();
  assert.equal(await episode.getAttribute('open'), null);
  await assertAdvancing();
  await next.getByRole('button', { name: '재생', exact: true }).click();
  await frame.waitForFunction(() => {
    const current = document.querySelector('[data-episode="2"] audio');
    const previous = document.querySelector('[data-episode="7"] audio');
    return previous.paused && !current.paused && current.currentTime > 0;
  });
  await next.locator('[data-podcast-share="2"]').click();
  const shared = await tab.evaluate(() => window.lastCopiedLink);
  assert.equal(shared, fx.base + '/studio/app.html?podcast=2');

  await page.goto(shared);
  await page.locator('body[data-ps-app="community"]').waitFor();
  await community.locator('[data-episode="2"][open] audio').waitFor();
  assert.equal(await community.locator('[data-episode="2"] audio').evaluate(player => player.paused), true);
  assert.equal(await page.evaluate(() => window.PSSync.session()), null);

  await tab.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: () => Promise.reject(new Error('denied')) }
    });
  });
  await community.locator('[data-podcast-share="all"]').click();
  const manualLink = community.locator('.podcast-heading .podcast-share-link');
  await manualLink.waitFor();
  assert.equal(await manualLink.inputValue(), fx.base + '/studio/app.html?podcast=all');
  assert.deepEqual(logs.filter(log => log.type === 'pageerror'), []);
  console.log('Podcast reader, continued playback, mini player, responsive tabs and guest share links passed.');
} finally {
  await Promise.all(Object.values(browsers).map(browser => browser.close()));
  await fx.close();
}
