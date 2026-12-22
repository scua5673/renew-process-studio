const test=require('node:test'),assert=require('node:assert/strict');
const {inspect,filter,collect}=require('../studio/admin-team-usage.js');
const DAY=86400000,now=new Date(2026,11,20).getTime();
const team={kind:'team',id:'team',name:'경기 FC',owner_name:'김감독'};
const row=(k,d,extra)=>({workspace_id:team.id,user_id:'coach',at:new Date(now-d*DAY).toISOString(),k,action:'update',...extra});
test('only attributable writes to team operations establish usage',()=>{
  const ignored=[row('cs_perms_v1',1),row('cs_psched_v1',1),row('cs_vault_folders_v1',1),row('cs_team_v1',1),
    row('cs_idp_v1_abc',1),row('cs_squad_v1',31),row('process_coach_v1',1,{workspace_id:'other'}),
    row('scout_tool_v1',1,{user_id:null}),row('cs_team_matches_v1',1,{action:'delete'}),row('cs_assign_v1',-1)];
  assert.equal(inspect(team,ignored,now).status,'none');
  const r=inspect(team,[...ignored,row('process_coach_v1',8),row('cs_squad_v1',1,{action:'insert'}),row('cs_squad_v1',1.4,{user_id:'staff'})],now);
  assert.equal(r.status,'week');assert.equal(r.actors,2);assert.equal(r.days,3);
  assert.deepEqual(r.modules.map(m=>[m.area,m.count]),[['선수단',2],['일정·훈련 계획',1]]);
  assert.equal(r.recent[0].at,now-DAY);
});
test('periods, name search and owners work with empty and incomplete reports',()=>{
  const month=inspect(team,[row('cs_team_matches_v1',30)],now);
  const week=inspect({...team,name:'서울 유스'},[row('cs_assign_v1',7)],now);
  const list=[month,inspect(team,null,now),week,inspect(team,[],now),inspect(team,Array(1000).fill(row('cs_perms_v1',2)),now)];
  assert.deepEqual(filter(list,'month','김감독'),[week,month]);
  assert.deepEqual(filter(list,'week','유스'),[week]);
  assert.equal(filter(list,'unknown').length,2);
  assert.equal(filter(list,'none').length,1);
});
test('read only operational metadata per recent team, never personal spaces or bodies',async()=>{
  const calls=[];
  const rows=await collect([{kind:'personal',id:'private'},team,{...team,id:'old',last_kv:'2020-01-01'},
    {...team,id:'offline'}],async (path,options)=>{
    assert.equal(path,'rpc/ps_admin_recent_activity?select=workspace_id,k,action,at,user_id');
    const args=JSON.parse(options.body);calls.push(args.p_wid);
    if(args.p_wid==='offline')throw Error('unavailable');
    return [row('process_coach_v1',0,{at:new Date().toISOString()})];
  },()=>true);
  assert.deepEqual(calls,['team','offline']);assert.equal(rows.length,3);
  assert.equal(rows.find(r=>r.team.id==='team').status,'week');
  assert.equal(rows.find(r=>r.team.id==='old').status,'none');
  assert.equal(rows.find(r=>r.team.id==='offline').status,'unknown');
});
test('leaving the page stops the remaining queue and discards old replies',async()=>{
  let live=true;
  const rows=await collect(Array(10).fill(team),async()=>{live=false;return [];},()=>live,()=>assert.fail('late progress'));
  assert.deepEqual(rows,[]);
});
