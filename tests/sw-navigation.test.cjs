'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const sw = fs.readFileSync(require.resolve('../sw.js'), 'utf8');

// A full device can still read an installed release. Only writes to the
// service worker's client-to-release metadata fail, not user storage.
function fixture() {
  const origin = 'https://fixture.invalid', events = {}, writes = [];
  const self = {location:{origin}, clients:{matchAll:async()=>[]}, addEventListener(type, fn){events[type]=fn;}};
  const meta = {
    async match() { return undefined; },
    async put(key) {
      writes.push(key);
      throw new DOMException('no space', 'QuotaExceededError');
    }
  };
  const caches = {async open(name) {
    if(name === 'process-client-releases-v1') return meta;
    return {async match(request) {
      const path = typeof request === 'string' ? request : new URL(request.url).pathname;
      if(['/studio/app.html','/studio/board.html','/studio/storage.js'].includes(path))
        return new Response(name + path);
    }};
  }};
  const ctx = vm.createContext({self, caches, URL, Response, fetch:async()=>{throw Error('offline');}});
  vm.runInContext(sw, ctx);
  function request(destination, path, id) {
    let result;
    events.fetch({
      request:{method:'GET', mode:destination==='script'?'cors':'navigate', destination, url:origin+path},
      clientId:destination==='script'?id:'', resultingClientId:destination==='script'?'':id,
      waitUntil(){}, respondWith(response){result=response;}
    });
    return result;
  }
  return {request, writes, current:vm.runInContext('CACHE',ctx)};
}

test('full client metadata cache does not prevent opening the installed shell and current board offline', async()=>{
  const {request, writes, current}=fixture();
  const shell=await request('document','/studio/app.html','shell');
  assert.equal(await shell.text(),current+'/studio/app.html');
  const board=await request('iframe','/studio/board.html?v='+current.slice('process-'.length),'board');
  assert.equal(await board.text(),current+'/studio/board.html');
  assert.equal(await (await request('script','/studio/storage.js','board')).text(),current+'/studio/storage.js');
  assert.equal(writes.length,2);
});

test('an older frame must not run with current scripts if its release cannot be pinned', async()=>{
  const {request}=fixture();
  const frame=await request('iframe','/studio/board.html?v=1.0','old-board');
  assert.equal(frame.status,409);
  assert.match(await frame.text(),/저장/);
});
