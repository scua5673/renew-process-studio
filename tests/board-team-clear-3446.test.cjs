'use strict';
/* 3.446 — 팀 지우기(제보 f7a119d2 «한쪽 팀 전체 삭제», studio/board-teams.js). 화면은 tests/browser/board-team-clear-3446. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const T=require('../studio/board-teams.js');
const pl=(...ts)=>ts.map((t,i)=>({id:i+1,team:t}));

test('판에 놓인 팀과 인원 — 팀 번호 차례 · 모르는 팀은 세지 않는다',()=>{
  assert.deepEqual(T.teamsOn(pl('red','blue','red','home','yellow',undefined)),[['blue',1],['red',2],['yellow',1]]);
  assert.deepEqual(T.teamsOn(null),[]);assert.deepEqual(T.teamsOn([null,{}]),[]);
});

test('뒤 장면에서 그 팀만 지운다 — 앞 장면 · 지금 장면 · 다른 팀은 그대로, 바뀐 장면만 새 객체',()=>{
  const f=n=>({dur:1,thumb:'t'+n,hl:[1],snap:{players:pl('blue','red','red'),drawings:[{type:'line'}],ball:{x:1}}});
  const frames=[f(0),f(1),f(2),null,{dur:1,snap:{players:pl('blue')}},f(5)],copy=JSON.stringify(frames);
  const r=T.dropTeam(frames,1,'red');
  assert.equal(JSON.stringify(frames),copy,'원래 장면은 고쳐 쓰지 않는다(되돌리기 기록이 들고 있다)');
  assert.equal(r.changed,4);assert.equal(r.last,5);
  assert.equal(r.frames[0],frames[0]);assert.equal(r.frames[1],frames[1],'지금 장면은 판(state)이 맡는다');
  assert.equal(r.frames[3],null);assert.equal(r.frames[4],frames[4],'그 팀이 없는 장면은 그대로');
  for(const i of [2,5]){assert.notEqual(r.frames[i],frames[i]);assert.deepEqual(r.frames[i].snap.players.map(p=>p.team),['blue']);
    assert.deepEqual(r.frames[i].snap.drawings,[{type:'line'}]);assert.deepEqual(r.frames[i].snap.ball,{x:1});assert.equal('thumb' in r.frames[i],false,'그림은 다시 그린다');assert.deepEqual(r.frames[i].hl,[1]);}
  const none=T.dropTeam(frames,1,'green');assert.equal(none.changed,0);assert.equal(none.last,1);assert.deepEqual(none.frames,frames);
});

test('배선 — 줄은 «필드 비우기» 줄 바로 아래 · 기록 한 번 · 본문은 그대로',()=>{
  const S=fs.readFileSync(path.join(__dirname,'..','studio/board-teams.js'),'utf8');
  assert.match(S,/getElementById\('clearPlayersBtn'\)/);assert.match(S,/row\.id='teamClearRow'/);
  assert.equal((S.match(/call\('pushUndo'\)/g)||[]).length,1);
  assert.match(S,/function busy\(\)[^\n]*animPlaying[^\n]*psPhoneBoardReadOnly[^\n]*communityBoardReadOnly/,'재생 · 보기 전용에서는 지우지 않는다');
  assert.equal(typeof T.removeTeam,'function');assert.equal(T.removeTeam('red'),0,'판이 없으면 아무것도 안 한다');
});
