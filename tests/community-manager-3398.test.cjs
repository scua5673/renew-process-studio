'use strict';
// 3.398 — 커뮤니티 «감독» 칸(studio/community-manager.js · studio/board-manager.js): 받은 자료를 거르는 규칙 · 선발 · 이름 · 자리 배정 · 배선.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const M=require('../studio/community-manager.js'),B=require('../studio/board-manager.js');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const J=v=>JSON.parse(JSON.stringify(v));
const NOW=Date.parse('2026-12-02T03:00:00Z'),DAY=864e5;
const players=(tag,n)=>Array.from({length:n},(_,i)=>({no:String(i+1),name:tag+(i+1),pos:i===0?'GK':i<5?'DF':i<8?'MF':'FW'}));

test('명단 붙여 넣기 — 차례는 자유, 숫자 = 등번호 · 포지션 말 = 포지션 · 나머지 = 이름',()=>{
  const out=M.parseRoster('1 가상선수1 GK\n가상선수2, DF, 2\n9\t가상선수9\tST\n\n   \n가상선수2 MF 22\nKim Minsu CM 8\n가상 선수 열 LW\n123 긴번호');
  assert.deepEqual(J(out),[{no:'1',name:'가상선수1',pos:'GK'},{no:'2',name:'가상선수2',pos:'DF'},{no:'9',name:'가상선수9',pos:'FW'},{no:'8',name:'Kim Minsu',pos:'MF'},{no:'',name:'가상 선수 열',pos:'FW'},{no:'',name:'123 긴번호',pos:''}]);
  assert.equal(M.posOf('KIM'),'','이름 같은 낱말은 포지션이 아니다');
  assert.equal(M.parseRoster(Array.from({length:60},(_,i)=>(i+1)+' 선수'+i).join('\n')).length,M.MAX.players);
  assert.equal(M.rosterText(out.slice(0,2)),'1 가상선수1 GK\n2 가상선수2 DF');
  assert.deepEqual(J(M.parseRoster(M.rosterText(out))),J(out),'고치기 창에 다시 넣어도 같다');
});
test('팀 · 경기 — 아는 모양만, 두 팀이 다 있어야 하고 열린 경기가 킥오프 차례로 먼저',()=>{
  const teams=M.teamsRead([{id:'Taaaaaa1',name:' 가상 블루 ',color:'#1D3F8F',players:players('블루',3)},{id:'Taaaaaa1',name:'겹침'},{id:'bad',name:'x'},{id:'Tbbbbbb2',name:'가상 레드',color:'javascript:1',players:'x'},{id:'Tcccccc3',name:''}]);
  assert.deepEqual(teams.list.map(t=>t.name),['가상 레드','가상 블루']);
  assert.equal(teams.by.Taaaaaa1.color,'#1d3f8f');assert.equal(teams.by.Tbbbbbb2.color,'#14213d','색은 #rrggbb 만');assert.deepEqual(teams.by.Tbbbbbb2.players,[]);
  const g=(id,d,x)=>Object.assign({id,cat:'a',home:'Taaaaaa1',away:'Tbbbbbb2',kickoff:new Date(NOW+d).toISOString(),hidden:false},x);
  const ms=M.matchesRead([g('Gpast001',-DAY),g('Glater01',5*DAY),g('Gsoon001',DAY),g('Gsoon001',DAY),g('Gnoteam1',DAY,{away:'Tzzzzzz9'}),g('Gsame001',DAY,{away:'Taaaaaa1'}),g('Gbadat01',0,{kickoff:'x'}),g('Gold0001',-9*DAY),g('Gcat0001',2*DAY,{cat:'??'}),{id:'x'}],teams);
  assert.deepEqual(M.order(ms,NOW).map(x=>x.id),['Gsoon001','Gcat0001','Glater01','Gpast001','Gold0001']);
  assert.equal(ms.find(x=>x.id==='Gcat0001').cat,'big');
  assert.equal(M.isOpen(ms.find(x=>x.id==='Gsoon001'),NOW),true);assert.equal(M.isOpen(ms.find(x=>x.id==='Gpast001'),NOW),false);
  assert.equal(M.isOpen(Object.assign({},ms[0],{hidden:true,kickoff:NOW+DAY}),NOW),false,'숨긴 경기는 닫힌 것');
  assert.match(M.deadline(ms.find(x=>x.id==='Gsoon001'),NOW),/킥오프에 마감$/);assert.match(M.deadline(ms.find(x=>x.id==='Gpast001'),NOW),/ · 마감$/);
});
test('글 목록 — 그 경기의 «감독» 글만 · 맡은 팀이 있는 것만',()=>{
  const teams=M.teamsRead([{id:'Taaaaaa1',name:'블루'},{id:'Tbbbbbb2',name:'레드'}]),g=M.matchesRead([{id:'Gsoon001',cat:'k',home:'Taaaaaa1',away:'Tbbbbbb2',kickoff:new Date(NOW+DAY).toISOString()}],teams)[0];
  const row=(id,mgr,x)=>Object.assign({id,owner:'u',owner_name:'coach',title:'t'.repeat(90),summary:'s',cat:'manager',mgr},x);
  const list=M.listRead([row('M1',{m:'Gsoon001',s:'a'}),row('M1',{m:'Gsoon001',s:'h'}),row('M2',{m:'Gother01',s:'h'}),row('M3',{m:'Gsoon001',s:'x'}),row('M4',{m:'Gsoon001',s:'h'},{cat:'tech'}),row('M5',null),row('M6',{m:'Gsoon001',s:'h'},{deleted:true}),null],g);
  assert.deepEqual(list.map(p=>p.id+p.side),['M1a']);assert.equal(list[0].title.length,M.MAX.title);
  const html=M.postCardHTML({id:'M"1',title:'<img onerror=x>',summary:'<b>s</b>',by:'<i>',side:'a',likes:1,copies:2,thumb:'T'},g,s=>'[thumb:'+s+']');
  assert.ok(!/<img onerror|<b>s|<i>/.test(html));assert.ok(html.includes('data-mg-post="M&quot;1"')&&html.includes('레드 감독')&&html.includes('[thumb:T]'));
  assert.ok(M.matchCardHTML(Object.assign({},g,{home:Object.assign({},g.home,{name:'<x>'})}),NOW,true).includes('&lt;x&gt;'));
});
test('선발 — 앞의 11명이 기본, 꼭 11명 · 골키퍼는 한 명, 줄 차례로 돌려준다',()=>{
  const team={players:players('선수',16).concat([{no:'30',name:'둘째골키퍼',pos:'GK'}])};
  assert.equal(M.xiDefault(team).length,11);
  assert.equal(M.xiCheck(team,M.xiDefault(team)).ok,true);
  assert.match(M.xiCheck(team,M.xiDefault(team).slice(1)).why,/11명을 골라 주세요 \(지금 10명\)/);
  assert.match(M.xiCheck(team,M.xiDefault(team).slice(1).concat(['없는 이름'])).why,/지금 10명/,'명단에 없는 이름은 세지 않는다');
  assert.match(M.xiCheck(team,M.xiDefault(team).slice(0,10).concat(['둘째골키퍼'])).why,/골키퍼는 한 명/);
  const xi=M.xiCheck(team,['선수11','선수1','선수6','선수2','선수3','선수4','선수5','선수7','선수8','선수9','선수10']).xi;
  assert.deepEqual(xi.map(p=>p.pos),['GK','DF','DF','DF','DF','MF','MF','MF','FW','FW','FW']);
  assert.deepEqual(M.xiDefault({players:[]}),[]);
});
test('올릴 때 — 두 팀 명단에 있는 이름만 남고, 비운 이름은 그림에서도 지운다',()=>{
  const sn=n=>({players:[{team:'blue',num:'1',name:'블루1',depth:['후보']},{team:'red',num:'2',name:n},{team:'blue',num:'3'},null]});
  const item={slides:[{snap:sn('우리 반 학생'),frames:[{snap:sn('레드2')},{snap:sn('다른 이름 (x)')},null]},null],snap:sn('우리 반 학생')};
  const dropped=M.keepNames(item,['블루1','레드2']);
  assert.deepEqual(dropped,['우리 반 학생','다른 이름 (x)']);
  assert.deepEqual(item.slides[0].snap.players.slice(0,2).map(p=>p.name),['블루1','']);assert.equal(item.slides[0].frames[0].snap.players[1].name,'레드2');assert.equal(item.snap.players[1].name,'');
  assert.equal('depth' in item.slides[0].snap.players[0],false,'뒤 순번 이름도 올리지 않는다');
  assert.equal(M.thumbDrop('<svg><text x="1">블루1</text><text> 다른 이름 (x) </text><text>우리 반 학생</text></svg>',dropped),'<svg><text x="1">블루1</text></svg>');
});
test('작전판 — 같은 줄끼리 자리를 주고, 등번호가 빠지거나 겹치면 자리 번호 그대로',()=>{
  const tokens=[{num:'1',pos:'GK'},{num:'3',pos:'LB'},{num:'4',pos:'LCB'},{num:'5',pos:'RCB'},{num:'2',pos:'RB'},{num:'6',pos:'DM'},{num:'8',pos:'LCM'},{num:'10',pos:'RCM'},{num:'7',pos:'LW'},{num:'9',pos:'ST'},{num:'11',pos:'RW'}];
  const xi=players('가',11).map((p,i)=>Object.assign(p,{no:String(i+21)}));
  const map=B.assign(tokens,xi);
  assert.deepEqual(J(map['1']),{name:'가1',num:'21'});assert.deepEqual(['3','4','5','2'].map(k=>map[k].name),['가2','가3','가4','가5']);
  assert.deepEqual(['6','8','10'].map(k=>map[k].name),['가6','가7','가8']);assert.deepEqual(['7','9','11'].map(k=>map[k].num),['29','30','31']);
  // 스리백 판에 포백 명단 — 남은 수비수는 남은 자리로, 아무도 빠지지 않는다
  const three=[{num:'1',pos:'GK'},{num:'4',pos:'LCB'},{num:'5',pos:'CB'},{num:'6',pos:'RCB'},{num:'3',pos:'LWB'},{num:'2',pos:'RWB'},{num:'8',pos:'CM'},{num:'10',pos:'CM'},{num:'7',pos:'AM'},{num:'9',pos:'ST'},{num:'11',pos:'ST'}];
  const m3=B.assign(three,xi);
  assert.equal(Object.keys(m3).length,11);assert.deepEqual(Object.values(m3).map(v=>v.name).sort(),xi.map(p=>p.name).sort());
  const noNum=B.assign(tokens,xi.map((p,i)=>i===4?Object.assign({},p,{no:''}):p));
  assert.deepEqual(J(noNum['1']),{name:'가1',num:'1'},'등번호가 하나라도 비면 번호는 그대로');
  assert.equal(B.assign(tokens,xi.map((p,i)=>i===4?Object.assign({},p,{no:'21'}):p))['3'].num,'3','겹쳐도');
  assert.deepEqual(B.assign(tokens,[]),{});
  assert.deepEqual(['GK','LB','RCB','WB','DM','LCM','AM','LW','ST',''].map(B.lineOf),['GK','DF','DF','DF','MF','MF','MF','FW','FW','FW']);
});
test('작전판 — 기본 장에 두 팀 색 · 이름 · 번호를 입힌다(리저브 · 코치는 그대로)',()=>{
  const us=['GK','LB','LCB','RCB','RB','DM','LCM','RCM','LW','ST','RW'],nums=['1','3','4','5','2','6','8','10','7','9','11'];
  const snap=(n)=>({teamColors:{yellow:'#ffff00'},players:us.slice(0,n).map((p,i)=>({id:i,team:'blue',num:nums[i],pos:p})).concat(us.slice(0,n).map((p,i)=>({id:50+i,team:'red',num:nums[i],pos:p})),[{id:90,team:'blue',num:'1',coach:true},{id:91,team:'blue',num:'1',meetingRole:'reserve'}])});
  const slides=[{title:'표지',snap:null},{title:'BEST 11',snap:snap(11)},{title:'코너킥',snap:snap(6)}];
  const ctx=B.clean({name:'x'.repeat(90),us:{name:'레드',color:'#F2F2F2',xi:players('우',11)},op:{name:'블루',color:'bad',xi:players('상',11).map(p=>Object.assign(p,{no:''}))},extra:1});
  assert.equal(ctx.name.length,40);assert.equal(ctx.us.color,'#f2f2f2');assert.equal(ctx.op.color,'');
  B.dress(slides,ctx);
  const b=slides[1].snap,k=slides[2].snap;
  assert.deepEqual(b.players.filter(p=>p.team==='blue'&&!p.coach&&!p.meetingRole).map(p=>p.name+'#'+p.num),['우1#1','우2#2','우3#3','우4#4','우5#5','우6#6','우7#7','우8#8','우9#9','우10#10','우11#11']);
  assert.deepEqual(k.players.filter(p=>p.team==='blue'&&!p.coach&&!p.meetingRole).map(p=>p.name),['우1','우2','우3','우4','우5','우6'],'다른 장의 같은 번호 = 같은 선수');
  assert.deepEqual(b.players.filter(p=>p.team==='red').map(p=>p.name+'#'+p.num).slice(0,3),['상1#1','상2#3','상3#4'],'등번호가 없으면 자리 번호');
  assert.equal(b.players.find(p=>p.coach).name,undefined);assert.equal(b.players.find(p=>p.meetingRole).name,undefined);
  assert.deepEqual(b.teamColors,{yellow:'#ffff00',blue:'#f2f2f2'});assert.deepEqual(b.teamTxtC,{blue:'#14161a'},'밝은 색은 글자를 어둡게');
});
test('배선 — 칸 · 코치 자료에서 제외 · 셸 중계 · 서비스 워커 · 서버 규칙',()=>{
  const html=read('studio/community.html'),app=read('studio/app.html'),sw=read('sw.js');
  assert.ok(html.includes('<script src="community-manager.js"></script>')&&html.includes('id="prTabManager" data-pr-tab="manager"'));
  assert.ok(html.includes("&cat=not.in.(column,manager)&deleted=eq.false")&&html.includes("p.cat!=='manager'"),'코치 자료 목록에 «감독» 글이 섞이지 않는다');
  assert.ok(html.includes("if(tabF==='manager'){managerRender();return;}")&&html.includes("if(d.type==='managerUpload'){ if(window.parent!==window&&e.source!==window.parent)return;"));
  assert.ok(html.includes("mine:!!(me&&me.uid===p.owner)&&!p.mgrPost"),'«감독» 글은 뷰어의 고치기 길을 타지 않는다(mgr 칸이 빠진다)');
  assert.ok(app.includes("d.source==='community' && d.type==='managerMeeting' && fComm && e.source===fComm.contentWindow")&&app.includes("d.source==='board' && d.type==='managerUpload' && fBoard && e.source===fBoard.contentWindow"));
  assert.ok(sw.includes("'/studio/community-manager.js'")&&sw.includes("'/studio/board-manager.js'"));
  assert.ok(read('studio/board.html').includes('<script src="board-manager.js"></script>'));
  const src=read('studio/community-manager.js'),bsrc=read('studio/board-manager.js');
  assert.ok(src.includes("&cat=eq.'+CAT+'&item->mgr->>m=eq.'"),'목록은 그 경기의 글만 받는다');
  assert.ok(!/localStorage|sessionStorage/.test(src+bsrc),'새 저장 칸 없음');
  assert.ok(!/catch\s*\(\s*\w*\s*\)\s*\{\s*\}/.test(src+bsrc),'빈 catch 없음');
  assert.ok(bsrc.includes("f({template:true,name:")&&bsrc.includes("g.__psForm=t.__psForm"),'경기 «＋ 새 미팅»과 같은 길 · 포메이션 창이 다시 감싸지 않게');
  const sql=read('migrations/20261202_manager_matches.sql');
  assert.ok(/BEFORE INSERT OR UPDATE OF cat, owner, item, title, summary, thumb ON public\.ps_community/.test(sql),'조회 · 좋아요 숫자 · 숨기기는 막지 않는다');
  assert.ok(sql.includes("g.kickoff > now()")&&sql.includes("NOT g.hidden")&&sql.includes("v_s NOT IN ('h','a')"));
  assert.ok(sql.includes("CREATE UNIQUE INDEX IF NOT EXISTS ps_community_mgr_one")&&sql.includes("WHERE cat = 'manager' AND NOT deleted"),'한 사람 · 한 경기 · 하나');
  assert.ok((sql.match(/WITH CHECK \(public\.ps_is_admin\(\)\)/g)||[]).length>=4,'팀 · 경기 쓰기는 관리자만');
  assert.ok(read('migrations/20261202_manager_matches.rollback.sql').includes('DROP TRIGGER IF EXISTS ps_mgr_guard'));
});
