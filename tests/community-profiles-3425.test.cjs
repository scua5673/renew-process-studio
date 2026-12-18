'use strict';
// 커뮤니티 «프로필» 칸(studio/community-profiles.js): 올리는 줄 · 거르기 · 그리기 · 배선.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const P=require('../studio/community-profiles.js'),A=require('../studio/admin-community.js');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const U=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const PHOTO='data:image/jpeg;base64,'+'A'.repeat(400);
const local={id:'pf1',kind:'player',photo:PHOTO,f:{name:'가상 김선수',birth:'2010. 3. 14.',position:'RB · 오른발',body:'172cm · 63kg',number:'6',team:'프로세스FC U15',strengths:'빠름\n일대일',improve:'왼발',career:'2025 전국대회 8강',video:'https://example.invalid/v',contact:'010-0000-0000'}};
const NOW=Date.parse('2026-12-10T03:00:00Z');
const row=(n,o)=>Object.assign({owner:U(n),kind:'player',status:'seek',name:'가상 '+n,role:'RB',team:'프로세스FC',want:'고등학교 팀',regions:['서울'],birth_year:2010,has_contact:false,created_at:'2026-12-01T00:00:00Z',updated_at:'2026-12-01T00:00:00Z',expires_at:'2027-03-01T00:00:00Z',hidden_at:null},o||{});

test('올리는 줄: 생일은 연도만 · 연락처는 켰을 때만 · 고르지 않은 칸은 보내지 않는다',()=>{
  const r=P.pubFrom(local,{status:'seek',want:'고등학교 팀 · 오른쪽 수비',regions:['서울','경기','없는곳','서울','부산','제주'],show:{},consent:true});
  assert.equal(r.birth_year,2010);assert.doesNotMatch(JSON.stringify(r),/3\. 14|birth"/,'생일 글자는 어디에도 없다');
  assert.equal(r.contact,'','연락처는 기본 꺼짐');
  assert.deepEqual(r.regions,['서울','경기','부산'],'아는 지역만 · 겹침 없이 · 세 곳까지');
  assert.deepEqual([r.kind,r.name,r.role,r.team,r.status,r.consent],['player','가상 김선수','RB · 오른발','프로세스FC U15','seek',true]);
  assert.deepEqual(Object.keys(r.body).sort(),['body','career','improve','strengths','video']);
  assert.equal(r.body.number,undefined,'등번호는 올리지 않는다');
  const off=P.pubFrom(local,{regions:['서울'],show:{year:false,photo:false,detail:false,contact:true},consent:true});
  assert.deepEqual([off.birth_year,off.photo,off.body,off.contact],[null,'',{},'010-0000-0000']);
  const big=P.pubFrom(Object.assign({},local,{photo:'data:image/jpeg;base64,'+'A'.repeat(95000),f:Object.assign({},local.f,{strengths:'가'.repeat(2000),video:'javascript:alert(1)'})}),{regions:['서울'],consent:true});
  assert.equal(big.photo,'','큰 사진은 보내지 않는다');assert.equal(big.body.strengths.length,600);assert.equal(big.body.video,undefined,'http(s) 주소만');
  const coach=P.pubFrom({kind:'coach',f:{name:'가상 이코치',role:'GK 코치',license:'AFC B'}},{status:'open',regions:['해외'],consent:true});
  assert.deepEqual([coach.kind,coach.role,coach.status,coach.body],['coach','GK 코치','open',{license:'AFC B'}]);
});

test('올리기 전 확인: 이름 · 지역 · 본인 또는 보호자 확인',()=>{
  const ok=P.pubFrom(local,{regions:['서울'],consent:true});
  assert.equal(P.check(ok),'');
  assert.match(P.check(P.pubFrom({kind:'player',f:{}},{regions:['서울'],consent:true})),/이름/);
  assert.match(P.check(P.pubFrom(local,{regions:[],consent:true})),/지역/);
  assert.match(P.check(P.pubFrom(local,{regions:['서울']})),/보호자/);
});

test('받은 줄: 모양이 틀린 줄은 버리고, 목록에는 숨김 · 기한 지난 줄이 없다',()=>{
  const rows=P.rowsRead([row(1),row(2,{kind:'coach',role:'감독',regions:['부산'],birth_year:1985}),row(3,{hidden_at:'2026-12-05T00:00:00Z'}),row(4,{expires_at:'2026-12-01T00:00:00Z'}),
    row(5,{name:'  '}),{owner:'x',kind:'player',name:'나쁜 줄'},row(6,{kind:'team'}),null,row(7,{regions:['서울','경기'],birth_year:2011,want:'대학 팀',photo:'https://example.invalid/a.jpg'})]);
  assert.deepEqual(rows.map(r=>r.owner),[U(1),U(2),U(3),U(4),U(7)]);
  assert.equal(rows[4].photo,'','data URL 이 아닌 사진은 버린다');
  const ids=f=>P.select(rows,f,NOW).map(r=>r.owner);
  assert.deepEqual(ids(null),[U(1),U(2),U(7)]);
  assert.deepEqual(ids({kind:'coach'}),[U(2)]);assert.deepEqual(ids({kind:'all',region:'경기'}),[U(7)]);
  assert.deepEqual(ids({year:'2010'}),[U(1)]);assert.deepEqual(ids({q:'대학'}),[U(7)]);assert.deepEqual(ids({q:'프로세스fc',kind:'player'}),[U(1),U(7)]);
  assert.deepEqual(P.yearsOf(rows,NOW),[2011,2010,1985]);
  assert.equal(P.live(rows[2],NOW),false);assert.equal(P.live(rows[3],NOW),false);
  assert.equal(P.dayLabel('2026-12-09T16:00:00Z'),'12월 10일','한국 날짜');
});

test('그리기: 글은 모두 esc · 목록 카드에 사진 · 연락처 없음 · 연락처는 받은 뒤에만',()=>{
  const r=P.rowsRead([Object.assign(row(1,{name:'<img src=x onerror=1>',want:'"><script>',has_contact:true}),{body:{strengths:'<b>빠름</b>\n일대일',video:'javascript:alert(1)'},photo:PHOTO})])[0];
  const card=P.cardHTML(r);
  assert.doesNotMatch(card,/<img|<script|data:image/);assert.match(card,/&lt;img src=x/);assert.match(card,/data-pp-open="00000000-/);
  const view=P.viewHTML(r,{login:false});
  assert.doesNotMatch(view,/<script|<b>빠름|javascript:/);assert.match(view,/&lt;b&gt;빠름/);assert.match(view,/<img class="pp-face" alt="" src="data:image\/jpeg/);
  assert.match(view,/data-pp-contact/);assert.match(view,/로그인한 사람에게 보입니다/);assert.match(view,/data-pp-report/);
  const shown=P.viewHTML(r,{login:true,own:true,contact:'010-<0>'});
  assert.match(shown,/010-&lt;0&gt;/);assert.doesNotMatch(shown,/data-pp-contact|data-pp-report/,'내 프로필엔 신고 단추 없음');
  assert.doesNotMatch(P.viewHTML(P.rowsRead([row(2)])[0],{login:true}),/pp-contact/,'연락처를 안 올린 프로필엔 칸이 없다');
  assert.deepEqual(P.paperOf(r).f.birth,'2010년생');assert.equal(P.paperOf(r).f.contact,undefined,'한 장(PDF)에 연락처 없음');
});

test('내 프로필 띠 · 올리기 창',()=>{
  const mine=P.rowsRead([row(1)])[0];
  assert.match(P.stripHTML({login:false}),/로그인하면/);assert.doesNotMatch(P.stripHTML({login:false}),/data-pp-up/);
  assert.match(P.stripHTML({login:true,local:2}),/data-pp-up>커뮤니티에 올리기/);
  assert.match(P.stripHTML({login:true,mine,now:NOW}),/올라가 있습니다 · 3월 1일까지 보입니다[\s\S]*data-pp-down/);
  assert.match(P.stripHTML({login:true,mine:Object.assign({},mine,{expires_at:'2026-12-01T00:00:00Z'}),now:NOW}),/다시 올리기/);
  assert.match(P.stripHTML({login:true,mine:Object.assign({},mine,{hidden:true}),now:NOW}),/내려간 상태/);
  assert.match(P.formHTML([],{}),/먼저 프로필을 만들어 주세요/);
  const form=P.formHTML([local],{});
  assert.match(form,/name="contact"><span>/,'연락처는 꺼진 채');assert.match(form,/name="year" checked/);assert.match(form,/name="consent"><span>/,'확인은 늘 직접 체크');
  assert.equal((form.match(/data-pp-reg=/g)||[]).length,P.REGIONS.length);assert.match(form,/90일 동안 올리기/);
});

test('배선: 일곱째 칸 · 연락처 칸은 읽지 않는다 · 서버 권한 · 관리자 신고함',()=>{
  const comm=read('studio/community.html'),mod=read('studio/community-profiles.js'),sql=read('migrations/20261210_comm_profiles.sql'),sw=read('sw.js');
  assert.match(comm,/id="prTabFiles"[^>]*>자료실<\/button><button type="button" id="prTabProfiles" data-pr-tab="profiles" aria-pressed="false">프로필<\/button><\/div>/);
  assert.match(comm,/if\(tabF==='profiles'\)\{profilesRender\(\);return;\}/);assert.match(comm,/t==='files'\|\|t==='profiles'\|\|t==='podcast'\)\?t:'proc'/,'기억한 칸으로 연다');
  assert.match(sw,/'\/studio\/community-profiles\.js'/);
  assert.doesNotMatch(mod,/select=[^'"]*contact(?!_)|LIST_COLS='[^']*\bcontact,/,'목록 · 한 장 요청에 contact 칸 없음');
  assert.match(mod,/rpc\/ps_comm_profile_contact/);assert.match(mod,/pub_id:'pf:'\+id/);assert.doesNotMatch(mod,/secret|service_role/i);
  const grant=/GRANT SELECT \(([^)]*)\) ON public\.ps_comm_profiles TO anon, authenticated;/.exec(sql)[1].split(/,\s*/);
  assert.ok(!grant.includes('contact')&&grant.includes('has_contact')&&!grant.includes('hidden_reason'));
  assert.doesNotMatch(/GRANT UPDATE \(([^)]*)\)/.exec(sql)[1],/owner|hidden|expires_at/);
  assert.equal(A.isPf('pf:'+U(1)),true);assert.equal(A.isPf('P123'),false);
  const card=A.render({counts:{open_reports:1,reported_posts:1,hidden_posts:0},hidden:[],reported:[{pub_id:'pf:'+U(1),exists:false,reports:1}]},{reasons:{},busy:''});
  assert.match(card,/프로필 신고/);assert.match(card,/data-comm-hide="pf:[^"]+">프로필 숨기기/);assert.match(card,/community\.html\?pf=00000000-/);
  assert.match(read('studio/admin-community.js'),/isPf\(pid\)\?'ps_admin_comm_profile_hide':'ps_admin_comm_hide'/);
});
