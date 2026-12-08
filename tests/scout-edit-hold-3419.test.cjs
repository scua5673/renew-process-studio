'use strict';
/* 3.419 — 제보 ccf54027: 후보 문서가 «확인 중»일 때 누른 단계 · 포지션 변경을 쥐었다가 풀리면 적용한다. */
const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const S=require('../studio/scouting-store.js');
function clock(){const q=[];return {timer:(f)=>{q.push(f);},tick(){const f=q.shift();if(f)f();return !!f;},n:()=>q.length};}
test('ready → runs at once, no wait notice',()=>{
  const log=[];const r=S.whenReady({key:'a',check(){},run(){log.push('run');},wait(){log.push('wait');}});
  assert.strictEqual(r,true);assert.deepStrictEqual(log,['run']);
});
test('not ready → waits, kicks a re-check, applies once ready',()=>{
  const c=clock(),log=[];let ready=false;
  const r=S.whenReady({key:'b',timer:c.timer,check(){if(!ready)throw new Error('scout_not_ready');},kick(){log.push('kick');},run(){log.push('run');},wait(){log.push('wait');},fail(){log.push('fail');}});
  assert.strictEqual(r,false);assert.deepStrictEqual(log,['wait','kick']);
  c.tick();assert.deepStrictEqual(log,['wait','kick','kick']);
  ready=true;c.tick();assert.deepStrictEqual(log,['wait','kick','kick','run']);assert.strictEqual(c.n(),0);
});
test('never ready → fail once, never runs',()=>{
  const c=clock(),log=[];
  S.whenReady({key:'c',tries:3,timer:c.timer,check(){throw new Error('x');},run(){log.push('run');},fail(){log.push('fail');}});
  while(c.tick());assert.deepStrictEqual(log,['fail']);
});
test('a newer press on the same key replaces the older one; other keys are independent',()=>{
  const c=clock(),log=[];let ready=false;const chk=()=>{if(!ready)throw new Error('x');};
  S.whenReady({key:'p1',timer:c.timer,check:chk,run(){log.push('old');}});
  S.whenReady({key:'p1',timer:c.timer,check:chk,run(){log.push('new');}});
  S.whenReady({key:'p2',timer:c.timer,check:chk,run(){log.push('other');}});
  ready=true;while(c.tick());assert.deepStrictEqual(log.sort(),['new','other']);
});
test('a throwing kick does not stop the wait',()=>{
  const c=clock(),log=[];let ready=false;
  S.whenReady({key:'k',timer:c.timer,check(){if(!ready)throw new Error('x');},kick(){throw new Error('boom');},run(){log.push('run');}});
  ready=true;c.tick();assert.deepStrictEqual(log,['run']);
});
test('scout.html wiring: stage pickers and the position select go through scEdit',()=>{
  const h=fs.readFileSync(path.join(__dirname,'../studio/scout.html'),'utf8');
  assert.ok(/function scEdit\(id,set,done\)/.test(h));
  assert.strictEqual((h.match(/scEdit\((?:pl|p)\.id,function\(p\)\{p\.scoutSt=v;\}/g)||[]).length,2);
  assert.ok(/ps\.onchange=\(\)=>\{var v=ps\.value;scEdit\(pl\.id/.test(h));
  assert.ok(!/(?:pl|p)\.scoutSt=v; save\(\)/.test(h),'no direct stage write + save');
  assert.ok(/q\.type!=="target"\)return f\(\)/.test(h),'roster players are not held');
});
