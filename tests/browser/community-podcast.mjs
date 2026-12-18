import assert from 'node:assert/strict';
import { openApp, startFixture } from '../fixtures/team-app.mjs';

// Ten seconds of silent PCM so the browser exercises a real media element without network.
const pcm = Buffer.alloc(44 + 16000 * 10);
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
  const audio = episode.locator('audio');
  // Start the real audio element through a trusted user gesture, including WebKit.
  await episode.evaluate(card => {
    const button = document.createElement('button');
    button.id = 'playForTest';
    button.textContent = 'Play';
    button.onclick = () => card.querySelector('audio').play();
    card.querySelector('.podcast-player').append(button);
  });
  await episode.locator('#playForTest').click();
  const frame = await (await page.waitForSelector('#fComm')).contentFrame();
  await frame.waitForFunction(() => document.querySelector('[data-episode="7"] audio').currentTime > 0);
  assert.ok(requests.includes('/podcast/john-wooden-coaching.m4a'));

  const next = community.locator('[data-episode="2"]');
  await next.locator('summary').click();
  assert.equal(await episode.getAttribute('open'), null);
  await frame.waitForFunction(() => document.querySelector('[data-episode="7"] audio').paused);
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
  console.log('Podcast playback, responsive tabs, guest share link and copy fallback passed.');
} finally {
  await Promise.all(Object.values(browsers).map(browser => browser.close()));
  await fx.close();
}
