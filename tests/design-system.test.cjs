const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const pages = ['app', 'board', 'community', 'process', 'scout', 'idp', 'analysis', 'gamemodel',
  'learning', 'note', 'playbook', 'profile', 'reels', 'scouting', 'terms', 'elsewhere'];
const styles = ['design-system.css', 'design-shell.css', 'design-views.css'];

test('studio screens use the local design system after the shared tokens and exclude it from print', () => {
  for (const page of pages) {
    const source = read('studio/' + page + '.html');
    const head = source.slice(0, source.indexOf('</head>'));
    const links = [...head.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/gi)].map(m => m[0]);
    const tokens = links.findIndex(link => link.includes('/vendor/tokens.css'));
    assert.ok(tokens >= 0, page);
    const design = links.filter(link => styles.some(name => link.includes('href="' + name + '"')));
    assert.deepEqual(design.map(link => link.match(/href="([^"]+)"/)[1]),
      [styles[0], page === 'app' ? styles[1] : styles[2]], page);
    for (const link of design) {
      assert.ok(links.indexOf(link) > tokens, page);
      assert.match(link, /media="screen"/, page);
    }
    assert.doesNotMatch(source, /ps-visual-library-preview|ps-classic-preview:|ps-preview-board-store|studio-preview\/library/);
  }
});

test('offline design sheets are self-contained and do not override saving or workspace locks', () => {
  const core = read('sw.js').match(/const CORE\s*=\s*\[([^]*?)\];/)[1];
  for (const name of styles) {
    const css = read('studio/' + name).replace(/\/\*[^]*?\*\//g, '');
    assert.equal(core.split("'/studio/" + name + "'").length, 2, name);
    assert.doesNotMatch(css, /@import\b|url\s*\(/i, name);
    const interactiveCss = css.replace(/#appSeg button\[data-team-hub\] > span\s*\{\s*pointer-events:\s*none;\s*\}/, '');
    assert.doesNotMatch(interactiveCss, /#(?:psSyncStrip|psCacheWait|wfSaveStatus|wfRetry|boardManualSave)\b|\[hidden\]|pointer-events\s*:/, name);
  }
});
