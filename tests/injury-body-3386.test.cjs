'use strict';
/* 3.386 — 부상 부위 사람 그림 · 세부 자리 · 부상 메모(사용자 11/30 «개인 들어갔을 때 사람 그림 나오고 부위 눌러서 정확히 어디 부위인지 더 정밀하게» ·
   «메모할 수 있는 것도» → 문서 저장소 목업(디자인 캔버스) A안). 그림 · 자리 사전(injury-body.js) · 메모 셈(injury-zone.js) · 리포트 셈(injury-report.js)은 모듈을 그대로 부르고,
   scout.html · sw.js 는 배선만 글자로 본다. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const B=require('../studio/injury-body.js'),N=require('../studio/injury-zone.js'),R=require('../studio/injury-report.js');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const SC=read('studio/scout.html'),ZONE=read('studio/injury-zone.js'),BODY=read('studio/injury-body.js');
const PARTS=JSON.parse(/var INJ_PARTS=(\[[^\]]+\]);/.exec(SC)[1]);
const measure=(s,size)=>String(s).length*size*0.62;

test('그림: 부위 19개(«기타» 빼고)가 앞 · 뒤 그림에 다 있고, 그림의 부위는 목록 안의 말뿐',()=>{
  assert.equal(PARTS.length,19);
  const drawn=new Set([...B.FIG.front,...B.FIG.back].map(e=>e[0]));
  for(const p of drawn)assert.ok(PARTS.includes(p),'목록에 없는 부위 '+p);
  for(const p of PARTS)if(p!=='기타')assert.ok(drawn.has(p),'그림에 없는 부위 '+p);
  assert.deepEqual(B.partViews('햄스트링'),['back']);assert.deepEqual(B.partViews('허벅지 앞'),['front']);assert.deepEqual(B.partViews('무릎'),['front','back']);assert.deepEqual(B.partViews('기타'),[]);
  for(const v of ['front','back'])for(const e of B.FIG[v]){const b=e[2].box;assert.ok(b[0]>=0&&b[1]>=0&&b[2]<=B.W&&b[3]<=B.H&&b[0]<b[2]&&b[1]<b[3],v+' '+e[0]+' 상자 '+b);if(e[1])assert.ok(b[2]<=100,'한 쌍은 화면 왼쪽 것만 적는다 '+e[0]);}
});

test('앞 그림은 마주 보는 사람(화면 왼쪽 = 선수의 오른쪽), 뒤 그림은 화면 왼쪽 = 선수의 왼쪽',()=>{
  const knee=s=>[...s.matchAll(/<ellipse cx="([\d.]+)"[^>]*data-part="무릎" data-side="([LR])"/g)].map(m=>[+m[1],m[2]]).sort((a,b)=>a[0]-b[0]);
  const f=knee(B.svg('front')),b=knee(B.svg('back'));
  assert.deepEqual(f.map(k=>k[1]),['R','L']);assert.deepEqual(b.map(k=>k[1]),['L','R']);assert.ok(Math.abs(f[0][0]+f[1][0]-200)<.01);
  assert.equal(B.baseSide('front'),'R');assert.equal(B.baseSide('back'),'L');
  assert.match(B.svg('front'),/<title>왼쪽 무릎<\/title>/);assert.match(B.svg('front'),/data-inj-view="front" aria-label="앞 모형"/);
  assert.ok(!/role="button"/.test(B.svg('front',{buttons:false})),'보기만 하는 그림은 누르는 표시가 없다');
});

test('자리 사전: 68자리 · 부위마다 2~6 · 상자는 0~1 안 · 자리의 그림(앞 · 뒤)에 그 부위가 있다',()=>{
  let total=0;
  for(const [part,list] of Object.entries(B.ZONES)){
    assert.ok(PARTS.includes(part)&&part!=='기타',part);
    assert.ok(list.length>=2&&list.length<=6,part+' '+list.length);total+=list.length;
    assert.equal(new Set(list.map(z=>z.k)).size,list.length,part+' 자리 말이 겹친다');
    for(const z of list){
      for(const [key,view] of [['f','front'],['b','back']]){
        if(!z[key])continue;
        assert.ok(B.partViews(part).includes(view),part+' · '+z.k+' 는 '+view+' 그림에 부위가 없다');
        for(const r of z[key]){assert.ok(r[0]>=0&&r[1]>=0&&r[2]<=1&&r[3]<=1&&r[0]<r[2]&&r[1]<r[3],part+' · '+z.k+' 상자 '+r);if(r[4])assert.ok(r[4]==='L'||r[4]==='R');}
      }
      assert.equal(B.clean(part,z.k),z.k);
    }
  }
  assert.equal(total,68);
  for(const p of PARTS)if(p!=='기타')assert.ok(B.zoneList(p).length,'자리 없는 부위 '+p);
  assert.equal(B.clean('무릎','<img>'),'');assert.equal(B.clean('무릎','위 안쪽'),'','다른 부위의 자리 말은 받지 않는다');assert.equal(B.clean('기타','안쪽'),'');assert.equal(B.clean('무릎',null),'');
  assert.deepEqual(B.zoneViews('무릎','안쪽'),['front','back']);assert.deepEqual(B.zoneViews('무릎','오금 (뒤)'),['back']);assert.deepEqual(B.zoneViews('손','엄지'),[],'그림 없는 자리는 칩으로만');
});

test('안쪽 · 바깥쪽은 몸 가운데 기준 — 왼쪽 · 오른쪽 다리가 같은 말을 쓴다',()=>{
  const knee=B.FIG.front.find(e=>e[0]==='무릎')[2].box,mid=(knee[0]+knee[2])/2;
  const inn=B.zoneBoxes('front','무릎','안쪽','L')[0],out=B.zoneBoxes('front','무릎','바깥쪽','L')[0];
  assert.ok(inn.x>mid&&out.x+out.w<mid,'화면 왼쪽 것 좌표에서 안쪽은 x=100 쪽');
  const ov=B.overlay('front',[{part:'무릎',side:'L',z:'안쪽',tone:'cur',n:1}]);
  assert.equal(ov.zones.length,1);assert.equal(ov.zones[0].mirror,true,'앞 그림의 왼쪽 무릎은 비춘 것');assert.equal(ov.badges.length,1);assert.ok(ov.badges[0].x>100,'번호는 그 무릎 바깥 옆');
  assert.equal(B.overlay('front',[{part:'무릎',side:'',z:'안쪽',tone:'old'}]).zones.length,2,'쪽을 모르면 양쪽');
  assert.equal(B.zoneBoxes('front','가슴','갈비뼈','R').length,1);assert.equal(B.zoneBoxes('front','가슴','갈비뼈','').length,2);assert.equal(B.zoneBoxes('front','가슴','갈비뼈','R')[0].side,'R');
});

test('온몸 그림: 지금 · 지난 부상을 칠하고 번호를 얹는다 — 다른 쪽 그림에만 있는 자리는 이 그림에 얹지 않는다',()=>{
  const marks=[{part:'무릎',side:'L',z:'오금 (뒤)',tone:'cur',n:1},{part:'햄스트링',side:'R',z:'위 바깥쪽',tone:'old',n:2},{part:'햄스트링',side:'R',z:'가운데 바깥쪽',tone:'old',n:3},{part:'발목',side:'R',tone:'old',n:4}];
  const f=B.svg('front',{marks}),b=B.svg('back',{marks});
  assert.ok(!/class="ib-cur"/.test(f),'오금은 뒤 그림에만');assert.equal((b.match(/class="ib-cur"/g)||[]).length,1);
  assert.equal((b.match(/class="ib-old"[^>]*data-part="햄스트링" data-side="R"/g)||[]).length,1);assert.ok(!/data-part="햄스트링" data-side="L"[^>]*class|class="ib-old"[^>]*data-part="햄스트링" data-side="L"/.test(b));
  assert.equal((b.match(/class="ib-z ib-zold"/g)||[]).length,2);assert.equal((b.match(/class="ib-z ib-zcur"/g)||[]).length,1);
  assert.deepEqual([...b.matchAll(/data-ib-n="(\d)"/g)].map(m=>m[1]),['1','2','3','4']);assert.deepEqual([...f.matchAll(/data-ib-n="(\d)"/g)].map(m=>m[1]),['4'],'자리 없는 발목은 앞 · 뒤 모두');
  const pos=B.overlay('back',marks).badges;for(let i=0;i<pos.length;i++)for(let j=i+1;j<pos.length;j++)assert.ok(Math.abs(pos[i].x-pos[j].x)>=17||Math.abs(pos[i].y-pos[j].y)>=17,'번호가 겹친다 '+i+'·'+j);
  assert.match(B.svg('front',{marks:[{part:'<b>',side:'L',tone:'cur',n:'<i>'}]}),/^<svg class="ib-fig"/);assert.ok(!B.svg('front',{marks:[{part:'무릎',side:'L',tone:'cur',n:'<i>'}]}).includes('<i>'),'번호는 글자로');
});

test('확대 그림: 고르는 그림은 자리마다 누르는 칸 · 보는 그림은 자리가 없으면 부위만 칠한다 · 길쭉한 부위는 키 큰 틀',()=>{
  const pick=B.zoom('무릎','L','front',{z:'안쪽',pick:true});
  assert.equal((pick.match(/data-zone="/g)||[]).length,5);assert.equal((pick.match(/role="button"/g)||[]).length,5);assert.match(pick,/class="ib-zr on"[^>]*data-zone="안쪽"/);assert.match(pick,/data-ib-zoom="무릎" data-ib-view="front"/);
  assert.equal((B.zoom('무릎','L','back',{pick:true}).match(/data-zone="/g)||[]).length,3,'뒤: 바깥쪽 · 오금 · 안쪽');
  const bare=B.zoom('무릎','L','front',{tone:'cur'});assert.ok(!/data-zone=/.test(bare));assert.match(bare,/class="ib-part ib-cur"/);
  const show=B.zoom('햄스트링','R','back',{z:'위 바깥쪽',tone:'old'});assert.match(show,/class="ib-zoom ib-told"/);assert.ok(!/role="button"/.test(show));assert.match(show,/<tspan[^>]*>가운데<\/tspan><tspan[^>]*dy="14">바깥쪽<\/tspan>/,'좁은 칸의 글은 두 줄');
  assert.equal(B.zoom('기타','','front',{}),'');assert.equal(B.zoom('햄스트링','R','front',{}),'','그 그림에 없는 부위');
  assert.deepEqual([B.zoomBox('front','무릎','L').h,B.zoomBox('front','가슴','').h,B.zoomBox('front','팔','L').h],[240,300,360]);
  assert.equal(B.zoomBox('front','무릎','L').mirror,true);assert.equal(B.zoomBox('front','무릎','R').mirror,false);assert.equal(B.zoomBox('back','무릎','L').mirror,false);
  assert.match(B.zoom('가슴','R','front',{z:'갈비뼈',pick:true}),/class="ib-zr on"[^>]*data-zone="갈비뼈" data-zside="R"/);assert.equal((B.zoom('가슴','R','front',{z:'갈비뼈',pick:true}).match(/class="ib-zr on"/g)||[]).length,1,'쪽이 정해지면 그 쪽 상자만');
});

test('이름표: 부위 · 쪽 · 자리 — 옛 기록(자리 없음)은 예전 그대로',()=>{
  assert.equal(B.label({part:'무릎',side:'L',z:'안쪽'}),'무릎 · 왼쪽 · 안쪽');assert.equal(B.label({part:'무릎',side:'L'}),'무릎 · 왼쪽');assert.equal(B.label({part:'',side:'R',z:'안쪽'}),'부위 미정 · 오른쪽');assert.equal(B.label(null),'부위 미정');
  assert.equal(R.partLabel({part:'햄스트링',side:'R',z:'위 바깥쪽'}),'햄스트링 · 오른쪽 · 위 바깥쪽');assert.equal(R.partLabel({part:'햄스트링',side:'R'}),'햄스트링 · 오른쪽');assert.equal(R.partSide({part:'햄스트링',side:'R',z:'위 바깥쪽'}),'햄스트링 · 오른쪽');
});

test('부상 기록 저장: 자리는 그 부위의 사전에 있는 말만 · 이름표에 자리',()=>{
  const block=(a,b)=>SC.slice(SC.indexOf(a),SC.indexOf(b));
  const c=vm.createContext({data:{meta:{}},Date,String,PSInjuryBody:B});
  vm.runInContext(block('var INJ_PARTS=','function stRetOptions('),c);
  c.stInjInfoSet('a','2026-11-18',{part:'무릎',side:'L',when:'match',n:'꺾임',z:'안쪽'});
  c.stInjInfoSet('b','2026-11-18',{part:'무릎',side:'L',z:'위 안쪽'});
  c.stInjInfoSet('c','2026-11-18',{part:'무릎',side:'L'});
  const a=c.data.meta.injuryInfo.a['2026-11-18'],b=c.data.meta.injuryInfo.b['2026-11-18'],k=c.data.meta.injuryInfo.c['2026-11-18'];
  assert.equal(a.z,'안쪽');assert.equal(b.z,undefined,'다른 부위의 자리 말');assert.equal('z' in k,false);assert.equal(a.part,'무릎');
  assert.equal(c.stInjLabel({part:'무릎',side:'L',z:'안쪽'}),'무릎 · 왼쪽 · 안쪽');assert.equal(c.stInjLabel({part:'무릎',side:'L'}),'무릎 · 왼쪽');
  assert.match(c.injBodySvg('back'),/data-part="햄스트링" data-side="L"/,'창의 그림은 같은 모듈');
  const P=require('../studio/participation.js'),meta={statusRuns:{a:[{s:'injury',from:'2026-11-18',to:'2026-11-30'}]},injuryInfo:c.data.meta.injuryInfo};
  assert.equal(P.episodes(meta,'a','injury','2026-11-30')[0].z,'안쪽','기록을 읽는 쪽이 자리를 넘긴다');
  assert.equal('z' in P.episodes({statusRuns:{a:[{s:'injury',from:'2026-11-18',to:'2026-11-30'}]},injuryInfo:{a:{'2026-11-18':{part:'무릎'}}}},'a','injury','2026-11-30')[0],false,'옛 기록에는 칸이 없다');
});

test('메모 셈: 메모 하나가 열쇠 하나 · 지우기는 지움 표시 · 200자 · 이상한 열쇠는 받지 않는다',()=>{
  const meta={};
  const one=N.make('2026-11-18','2026-11-28','  조깅   10분 시작  ','김 코치',10);
  assert.deepEqual(one,{ep:'2026-11-18',d:'2026-11-28',t:'조깅 10분 시작',at:10,by:'김 코치'});
  assert.equal(N.make('2026-11-18','2026-11-28','   ','x',1),null);assert.equal(N.make('2026-11-18','11/28','글','x',1),null);assert.equal(N.make('','2026-11-28','글','x',1),null);
  assert.equal(N.make('2026-11-18','2026-11-28','가'.repeat(260),'',1).t.length,200);assert.equal('by' in N.make('2026-11-18','2026-11-28','글','',1),false);
  assert.equal(N.set(meta,'p7','n1',one),true);assert.equal(N.set(meta,'p7','n2',N.make('2026-11-18','2026-11-25','자전거 20분','박 코치',5)),true);
  assert.equal(N.set(meta,'__proto__','n3',one),false);assert.equal(N.set(meta,'p7','constructor',one),false);assert.equal(N.set(null,'p7','n3',one),false);
  assert.deepEqual(N.list(meta,'p7').map(n=>n.id+':'+n.d),['n2:2026-11-25','n1:2026-11-28'],'날짜 차례');
  assert.equal(N.get(meta,'p7','n1').t,'조깅 10분 시작');assert.equal(N.get(meta,'p7','nope'),null);
  N.set(meta,'p7','n1',N.tomb(N.get(meta,'p7','n1'),20));
  assert.deepEqual(meta.injuryNotes.p7.n1,{ep:'2026-11-18',d:'2026-11-28',del:true,at:20},'글은 비운다');
  assert.deepEqual(N.list(meta,'p7').map(n=>n.id),['n2']);
  assert.deepEqual(N.list({injuryNotes:{p7:{bad:{t:5,d:'2026-11-01'},odd:{t:'글',d:'어제'},ok:{t:'글',d:'2026-11-02'}}}},'p7').map(n=>n.id),['ok'],'모양이 틀린 메모는 건너뛴다');
  assert.deepEqual(N.list({},'p7'),[]);assert.deepEqual(N.list({injuryNotes:[]},'p7'),[]);
  const a=N.newId(1000,0.5),b=N.newId(1000,0.25);assert.match(a,/^n[0-9a-z]+$/);assert.notEqual(a,b);
  const notes=[{id:'a',ep:'2026-11-18',d:'2026-11-20'},{id:'b',ep:'2026-08-21',d:'2026-09-01'},{id:'c',ep:'',d:'2026-11-19'}];
  assert.deepEqual(N.ofEpisode(notes,{from:'2026-11-18',to:'2026-11-30',open:true}).map(n=>n.id),['a','c']);
  assert.deepEqual(N.ofEpisode(notes,{from:'2026-08-21',to:'2026-08-28',open:false}).map(n=>n.id),['b'],'복귀 뒤에 적어도 그 부상의 메모');
  assert.deepEqual(N.ofEpisode(notes,{from:'2026-08-20',to:'2026-08-28',open:false}).map(n=>n.id),['b'],'첫날이 하루 당겨져도 따라온다');
});

const model=()=>({who:{id:'p7',num:'7',name:'가상 선수 7',pos:'RW',grp:'A팀',year:'2학년'},teamName:'프로세스FC',today:'2026-11-30',status:'injury',until:'2026-12-09',focus:'',episodes:[
  {from:'2026-11-18',to:'2026-11-30',open:true,days:13,injury:13,rehab:0,part:'무릎',side:'L',z:'안쪽',when:'match',memo:'태클 받을 때 꺾임',missed:{train:9,match:2},log:[{day:'2026-11-25',note:'자전거 20분'}],added:[{id:'n1',d:'2026-11-28',t:'조깅 시작',by:'김 코치',at:5},{id:'n0',d:'2026-11-18',t:'병원',by:'',at:1}]},
  {from:'2026-08-21',to:'2026-09-11',open:false,days:22,injury:14,rehab:8,part:'햄스트링',side:'R',z:'위 바깥쪽',when:'train',memo:'',missed:{train:14,match:3},log:[],added:[]},
  {from:'2026-05-03',to:'2026-05-12',open:false,days:10,injury:10,rehab:0,part:'',side:'',when:'',memo:'',missed:{train:4,match:1},log:[],added:[]},
  {from:'2026-03-14',to:'2026-04-04',open:false,days:22,injury:14,rehab:8,part:'햄스트링',side:'R',z:'가운데 바깥쪽',when:'train',memo:'',missed:{train:12,match:2},log:[],added:[]}]});

test('리포트 셈: 번호 · 색 · 같은 부위 몇 번째 · 부위별 건수 · 메모 한 줄 · 그림에서 볼 부상',()=>{
  const m=model();
  assert.deepEqual(R.marks(m).map(x=>x.n+x.tone+':'+x.part+x.side+':'+x.z),['1cur:무릎L:안쪽','2old:햄스트링R:위 바깥쪽','4old:햄스트링R:가운데 바깥쪽'],'부위 없는 부상은 그림에 없다 · 번호는 기록 번호 그대로');
  assert.equal(R.toneOf(Object.assign({},m,{status:'rehab'}),m.episodes[0]),'re');assert.equal(R.toneOf(m,m.episodes[1]),'old');
  assert.deepEqual([0,1,2,3].map(i=>R.recur(m,i)),[1,2,0,1]);
  assert.deepEqual(R.partCounts(m),[{label:'햄스트링 · 오른쪽',n:2},{label:'무릎 · 왼쪽',n:1}]);
  assert.deepEqual(R.timeline(m.episodes[0]).map(x=>x.d.slice(5)+':'+x.src),['11-18:start','11-18:note','11-25:day','11-28:note'],'날짜 차례 · 같은 날은 다칠 때 메모 먼저');
  assert.deepEqual(R.timeline(m.episodes[1]),[]);assert.deepEqual(R.timeline(null),[]);
  assert.equal(R.focusOf(m,''),0);assert.equal(R.focusOf(m,'2026-03-14'),3);assert.equal(R.focusOf(m,'없는 날'),0);assert.equal(R.focusOf({episodes:[m.episodes[2],m.episodes[3]]},''),1,'부위 있는 첫 부상');assert.equal(R.focusOf({episodes:[]},''),-1);
  assert.deepEqual(R.zoomOf(m.episodes[0]),{view:'front',w:300,h:240});assert.equal(R.zoomOf(m.episodes[1]).view,'back');assert.equal(R.zoomOf(m.episodes[2]),null);
});

test('A4 개인 한 장: 앞 · 뒤 그림 + 확대 + 번호 풀이 + 메모 한 줄 — 쪽 안에 들어간다',()=>{
  const m=model(),pages=R.playerPages(m,measure);
  const figs=pages[0].ops.filter(o=>o.t==='fig');
  assert.deepEqual(figs.map(o=>o.kind+(o.view||'')),['bodyfront','bodyback','zoomfront']);
  assert.deepEqual([figs[2].part,figs[2].side,figs[2].z,figs[2].tone],['무릎','L','안쪽','cur']);assert.equal(figs[0].marks.length,3);
  pages.forEach((p,i)=>p.ops.forEach(o=>{const bottom=o.h!=null?o.y+o.h:o.y;assert.ok(bottom<=R.H-20,'쪽 '+(i+1)+' 아래로 넘침 '+JSON.stringify(o).slice(0,120));if(o.h!=null)assert.ok(o.x>=R.M-.5&&o.x+o.w<=R.W-R.M+.5,'좌우 여백 '+JSON.stringify(o).slice(0,120));}));
  const text=pages.flatMap(p=>p.ops.filter(o=>o.t==='text').map(o=>o.s));
  for(const s of ['몸 그림','무릎 · 왼쪽 · 안쪽','햄스트링 · 오른쪽 2번째','메모','태클 받을 때 꺾임','자전거 20분','조깅 시작 · 김 코치','앞','뒤'])assert.ok(text.includes(s),s);
  assert.ok(!text.includes('코치 메모')&&!text.includes('날짜별 메모'),'메모는 한 이름');
  const sizes=new Set(pages.flatMap(p=>p.ops.filter(o=>o.t==='text').map(o=>o.size)));assert.deepEqual([...sizes].sort((a,b)=>a-b),[12,14,16,20],'글자 크기');
  const none=R.playerPages(Object.assign(model(),{episodes:[model().episodes[2]]}),measure);assert.equal(none[0].ops.filter(o=>o.t==='fig').length,0,'부위를 하나도 안 적었으면 그림 줄이 없다');
});

test('배선: 창 · 저장 · 기록 칸 보존 · 스크립트 · 서비스워커 · 업데이트 소식',()=>{
  assert.ok(SC.includes('function injBodySvg(view){return PSInjuryBody.svg(view);}'));assert.ok(!SC.includes('var INJ_BODY='),'옛 모형은 걷었다');
  assert.ok(SC.includes('zn=injZoneStart(sel,e,opts)'));assert.ok(SC.includes('\n    +zn.html\n'));assert.ok(SC.includes('zn.draw(ov,draw);'));
  assert.ok(SC.includes('n:memo.value,z:sel.z});'));assert.ok(SC.includes('var z=typeof PSInjuryBody!=="undefined"&&PSInjuryBody.clean(o.part,info.z);if(z)o.z=z;'));
  assert.ok(SC.includes("['statusRuns','participationDays','injuryInfo','injuryNotes'].forEach(function(k){"),'낡은 문서가 메모 칸을 지우지 못한다');
  assert.ok(SC.includes('<script src="injury-report.js"></script><script src="injury-body.js"></script><script src="injury-zone.js"></script>'));
  assert.ok(SC.includes('part:b.dataset.injPart,side:b.dataset.injSide,view:b.dataset.injView});'));
  assert.match(read('sw.js'),/'\/studio\/injury-report\.js', '\/studio\/injury-body\.js', '\/studio\/injury-zone\.js'/);
  assert.equal((ZONE.match(/(^|[^.\w])save\s*\(/g)||[]).length,1,'저장은 메모 쓰기 한 곳');assert.match(ZONE,/function injNoteWrite\([\s\S]*?if\(!\(tmCanApprove\(\)\|\|tmCanEditStatus\(\)\)\)/,'편집 권한이 있는 코치만');
  for(const src of [ZONE,BODY])assert.ok(!/catch\s*\(\s*_?\s*\)\s*\{\s*\}/.test(src),'빈 catch 없음(저장 계층 문)');
  assert.ok(!/localStorage|setItem|(^|[^.\w])save\s*\(/.test(BODY),'그림 모듈은 저장하지 않는다');
  assert.ok(read('studio/participation.js').includes("['part','side','when','z'].forEach("));
  const e=require('../studio/release-notes.js').entries().find(x=>x.id==='2026-11-30-v3-386-injury-body-map');assert.ok(e);assert.match(e.title,/사람 그림/);assert.equal(e.changes.length,3);
  const build=read('studio/app.html').match(/window\.PS_BUILD='([0-9.]+)'/)[1];assert.ok(Number(build)>=3.386);
});
