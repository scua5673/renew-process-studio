'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../admin.html'),'utf8');
const section=(a,b)=>html.slice(html.indexOf('function '+a+'('),html.indexOf('function '+b+'('));
const script=section('loadErrorDetails24h','signIn')+section('readErrorPages','loadErrors')+section('renderSyncDetails','_hmDaysAgo');
function harness(events,serverCap=1000){
  const calls=[];
  const rows=events.map((name,i)=>({id:events.length-i,event_name:name,device:'phone',app_version:'TEST',status:'error',user_id:'u'+(i%2),created_at:new Date(1700000000000).toISOString()}));
  const request=async path=>{
    const params=new URL(path,'https://local.invalid').searchParams;
    calls.push(params);
    const event=params.get('event_name'),before=Number((params.get('or')||'').match(/id\.lt\.(\d+)/)?.[1]||Infinity);
    let found=rows.filter(r=>r.id<before);
    if(event==='eq.sync_failed')found=found.filter(r=>r.event_name==='sync_failed');
    if(event==='not.in.(network_offline,network_restored,sync_failed)')found=found.filter(r=>r.event_name==='app_error');
    return found.slice(0,Math.min(+params.get('limit'),serverCap));
  };
  const ctx=vm.createContext({
    adminRequest:request,adminAuthEpoch:3,adminHomeTicket:1,adminSessionLocked:false,ERR_LIMIT:5000,HOME:{health:{}},
    esc:String,featureLabel:String,fmtDateT:String,ensureToken:async()=>true,hj:()=>({}),BASE:'https://local.invalid',
    fetch:async path=>({ok:true,text:async()=>JSON.stringify(await request(path))})
  });
  vm.runInContext(script,ctx);
  return {ctx,calls};
}
test('recent retries cannot hide an older app error from the 24h home breakdown',async()=>{
  const {ctx,calls}=harness([...Array(1000).fill('sync_failed'),'network_offline','network_restored','app_error']);
  ctx.HOME.errorDetails=await ctx.loadErrorDetails24h();
  assert.match(ctx.renderErrorDetails(),/app_error/);
  assert.ok(calls.every(p=>!p.get('select').includes('meta')));
});
test('sync counts include later pages and distinct users with tied timestamps',async()=>{
  const {ctx}=harness(Array(1251).fill('sync_failed'),150);
  ctx.HOME.syncDetails=await ctx.loadSyncDetails24h();
  const rows=ctx.HOME.syncDetails.groups;
  assert.equal(rows[0].events,1251);
  assert.equal(rows[0].affected_users,2);
});
test('a partial group count is disclosed for each capped breakdown',async()=>{
  for(const sync of [false,true]){
    const {ctx}=harness(Array(5001).fill(sync?'sync_failed':'app_error'));
    if(sync)ctx.HOME.syncDetails=await ctx.loadSyncDetails24h();
    else ctx.HOME.errorDetails=await ctx.loadErrorDetails24h();
    assert.match(sync?ctx.renderSyncDetails():ctx.renderErrorDetails(),/5,000건/);
  }
});
test('a failed second page must not produce a success count',async()=>{
  const {ctx}=harness(['app_error','app_error'],1);
  const original=ctx.adminRequest;let i=0;
  ctx.adminRequest=async q=>{if(i++)throw Error('offline');return original(q);};
  await assert.rejects(ctx.loadErrorDetails24h(),/offline/);
});
