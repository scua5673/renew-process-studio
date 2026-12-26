import assert from 'node:assert/strict';
import {startFixture, openApp, SIZES} from '../fixtures/team-app.mjs';

SIZES.desktop.engine = process.env.PS_BROWSER_ENGINE || 'chromium';
const fixture = await startFixture();
const browsers = {};
try {
  for (const [lang, schedule, title] of [
    ['en', 'Open schedule', 'Create a training session'],
    ['ja', '日程を開く', '練習セッションを作成'],
  ]) {
    const {page, context} = await openApp(fixture, 'desktop', {
      browsers, init: {fn: l => localStorage.setItem('cs_lang', l), arg: lang},
    });
    await page.locator('#appSeg [data-team-hub]').click();
    const team = page.frameLocator('#fScout');
    await team.getByRole('button', {name: schedule, exact: true}).first().waitFor();
    const terms = await page.evaluate(() =>
      ['주장 미정', '국면별 리뷰', '볼 비소유 시', '출전 시간(분)'].map(term => PSI18n.t(term))
    );
    assert.deepEqual(terms, lang === 'en'
      ? ['Captain not assigned', 'Review by phase of play', 'Out of possession', 'Minutes played']
      : ['キャプテン未定', '局面別の振り返り', 'ボール非保持時', '出場時間（分）']);
    await team.getByText('가상 선수 1', {exact: true}).first().waitFor();
    await page.locator('#psTrainBtn').click();
    const board = page.frameLocator('#fBoard');
    await board.locator('#dfNew').click();
    await board.locator('#vccGrid [data-create-type="train"]').click();
    const heading = board.locator('#editorModal.on #modalTitle');
    await heading.filter({hasText:title}).waitFor({state:'attached'});
    assert.equal(await heading.textContent(), title);
    const editorFrame = await (await page.locator('#fBoard').elementHandle()).contentFrame();
    await editorFrame.evaluate(() => {
      const probe = document.createElement('span');
      probe.id = 'locale-generated-label';
      document.body.appendChild(probe);
      const style = document.createElement('style');
      style.textContent = '#locale-generated-label::before { content: "출전 시간(분)" }';
      document.head.appendChild(style);
    });
    await editorFrame.waitForFunction(expected => {
      const probe = document.getElementById('locale-generated-label');
      return getComputedStyle(probe, '::before').content === JSON.stringify(expected);
    }, lang === 'en' ? 'Minutes played' : '出場時間（分）');
    const protectedTitle = await editorFrame.evaluate(async () => {
      const span = document.createElement('span');
      span.translate = false;
      document.body.appendChild(span);
      await new Promise(requestAnimationFrame);
      span.title = '경기 준비';
      await new Promise(requestAnimationFrame);
      const title = span.title;
      span.remove();
      return title;
    });
    assert.equal(protectedTitle, '경기 준비');
    const sessionName = lang === 'en' ? 'Rondo · Third-player run' : 'ロンド・3人目の動き';
    await board.locator('#epNameTop').fill(sessionName);
    await board.locator('#editorDone').click();
    const frame = await (await page.locator('#fBoard').elementHandle()).contentFrame();
    await frame.waitForFunction(async name => (await libGet()).some(item => item.name === name), sessionName);
    await page.reload();
    await page.locator('#psTrainBtn').click();
    const reopened = await (await page.locator('#fBoard').elementHandle()).contentFrame();
    await reopened.waitForFunction(async name => typeof libGet === 'function' && (await libGet()).some(item => item.name === name), sessionName);
    await reopened.locator('.vx-items').getByText(sessionName, {exact:true}).click();
    await reopened.locator('[data-vx-edit]').click();
    await reopened.locator('body.editing #editorModal.on').waitFor();
    assert.equal(await reopened.locator('#epNameTop').inputValue(), sessionName);
    assert.equal(await reopened.evaluate(() => editorReadOnly), false);
    // A user may give a drill exactly the same name as a translated menu label.
    const originalName = lang === 'en' ? '경기 준비' : '훈련 구성';
    await reopened.locator('#epNameTop').fill(originalName);
    await reopened.locator('#editorDone').click();
    await reopened.locator('.vx-items').getByText(originalName, {exact:true}).click();
    assert.equal(await reopened.locator('.vx-preview-name').textContent(), originalName);
    await context.close();
    console.log(lang, 'team schedule, unchanged player name and save, reload and reopen passed');
  }
} finally {
  for (const browser of Object.values(browsers)) await browser.close();
  await fixture.close();
}
