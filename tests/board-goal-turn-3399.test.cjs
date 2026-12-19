'use strict';
// 3.399 — 폰의 돌려 세운 보기(커뮤니티 뷰어 · 보관함 보기)에서 골대 · 미니골은 운동장과 같이 돈다(board-goal-turn.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const G = require('../studio/board-goal-turn.js');

test('바로 세우기 각만 바꾼다 — 자리 · 장비 회전 · 배율은 그대로', () => {
  assert.equal(G.retarget('translate(1,2) rotate(90) rotate(45) scale(1.2)', 90, 0), 'translate(1,2) rotate(45) scale(1.2)');
  assert.equal(G.retarget('translate(1,2) rotate(90)', 90, 0), 'translate(1,2)');
  assert.equal(G.retarget('translate(1,2) rotate(45)', 0, 90), 'translate(1,2) rotate(90) rotate(45)');
  assert.equal(G.retarget('translate(1,2) rotate(90) scale(2)', 90, -90), 'translate(1,2) rotate(-90) scale(2)');
  assert.equal(G.retarget('translate(1,2) rotate(90)', 90, 90), 'translate(1,2) rotate(90)');
  // 다른 길이 만든 글(바로 세우기 없음)은 손대지 않는다
  assert.equal(G.retarget('translate(1,2) rotate(30)', 90, 0), 'translate(1,2) rotate(30)');
  assert.equal(G.retarget('matrix(1 0 0 1 0 0)', 90, 0), 'matrix(1 0 0 1 0 0)');
});

test('만든 방향 읽기 · 대상 장비', () => {
  assert.deepEqual(G.authored({}), { o: 'h', f: false });
  assert.deepEqual(G.authored({ orientation: 'v', spFlip: true }), { o: 'v', f: true });
  assert.deepEqual(G.authored({ orientation: 'v', __ao: ['h', false] }), { o: 'h', f: false });
  assert.equal(G.authored(null), null);
  assert.equal(G.up('v', false), 90); assert.equal(G.up('v', true), -90); assert.equal(G.up('h', true), 0);
  ['goal', 'goalH', 'goalV', 'minigoal', 'minigoalV'].forEach(t => assert.ok(G.TURN.test(t), t));
  ['cone', 'hurdle', 'ladder', 'ball', 'blue', 'dummy'].forEach(t => assert.ok(!G.TURN.test(t), t));
});

test('돌려 세운 보기에서만 — 가짜 창', () => {
  const cls = new Set();
  const win = { document: { readyState: 'complete', body: { classList: { contains: c => cls.has(c) } } },
    loadSnap() {}, renderInterp() {},
    tokenTransform: p => require('../studio/board-practice').goalTransform(p) || 'translate(' + p.x + ',' + p.y + ') rotate(90)' + (p.rot ? ' rotate(' + p.rot + ')' : '') };
  global.state = { orientation: 'v', spFlip: false };
  try {
    G.install(win);
    const goal = { team: 'minigoal', x: 1, y: 2, rot: 90 }, cone = { team: 'cone', x: 1, y: 2 };
    win.loadSnap({ orientation: 'h' });                       // 편집 화면에서 방향만 돌린 판 — 그대로
    assert.equal(win.tokenTransform(goal), 'translate(1,2) rotate(90) rotate(90)');
    cls.add('comm-viewing'); win.__commWantOrient = 'v';       // 커뮤니티 폰 뷰어
    assert.equal(win.tokenTransform(goal), 'translate(1,2) rotate(90)');
    assert.equal(win.tokenTransform(cone), 'translate(1,2) rotate(90)');
    const anchored = { ...goal, anchor: 'mouth', mouthWidth: 52, mouthDepth: 16 };
    assert.equal(win.tokenTransform(anchored), require('../studio/board-practice').goalTransform(anchored));
    cls.clear(); win.__commWantOrient = null;
    win.loadSnap({ orientation: 'v', __ao: ['h', false] });   // 보관함 폰 보기
    assert.equal(win.tokenTransform(goal), 'translate(1,2) rotate(90)');
    win.loadSnap({ orientation: 'v' });                       // 세로로 만든 판 — 그대로
    assert.equal(win.tokenTransform(goal), 'translate(1,2) rotate(90) rotate(90)');
  } finally { delete global.state; }
});

test('배선', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.ok(read('studio/board.html').includes('<script src="board-goal-turn.js"></script>'));
  assert.ok(read('sw.js').includes("'/studio/board-goal-turn.js'"));
  assert.ok(read('studio/board-vault-browse.js').includes('o.__ao = [s.orientation'));
});
