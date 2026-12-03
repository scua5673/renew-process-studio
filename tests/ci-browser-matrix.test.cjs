// CI 브라우저 잡의 짜임 — 묶음 목록(tests/browser/run-critical.mjs)과 워크플로 matrix(.github/workflows/storage-safety.yml)가 어긋나지 않게 지킨다.
// 2026-12-01 — 웹킷 board 잡이 20분 한도에 닿아 board3 을 뗐다. 이 계정이 동시에 돌리는 잡은 20개라 board3 은 웹킷만 따로 돌고
// 크로미움은 board 잡이 board,board3 을 같이 돈다(include). 한쪽 파일만 고치면 어느 엔진에서 묶음 하나가 조용히 빠지거나 잡이 줄을 선다.
// 2026-12-02 — 웹킷 records 잡도 20분에 취소돼 records2 를 뗐다(같은 틀: 웹킷만 따로 · 크로미움은 records,records2). 잡 수를 지키려고
// 크로미움 identity 잡이 boardperf 를 이어서 돈다(boardperf 는 matrix 의 group 목록에서 빠지고 include 로만 — 웹킷 boardperf 는 제 잡).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const run=read('tests/browser/run-critical.mjs'),yml=read('.github/workflows/storage-safety.yml');
const JOB_CAP=20;   // 계정의 동시 잡 한도(11/20 ~ 12/1 잡 1,096개 실측: 같이 돈 잡의 최대가 정확히 20). 요금제가 바뀌면 이 숫자를 고친다.

function suites(){
  const a=run.indexOf('const suites={'),b=run.indexOf('const PER_TEST_MS');
  assert.ok(a>=0&&b>a,'묶음 정의 구간');
  return new Function(run.slice(a,b)+'\nreturn suites;')();
}
// matrix 의 engine · group 목록과 include 를 GitHub 규칙대로 편다: include 항목이 원래 값(engine · group)을 덮지 않고 붙을 조합이 있으면 거기에 붙고, 없으면 새 조합.
function jobs(){
  const list=k=>{const m=new RegExp('^ +'+k+': *\\[([^\\]]*)\\] *$','m').exec(yml);assert.ok(m,'matrix.'+k+' 목록');return m[1].split(',').map(s=>s.trim()).filter(Boolean);};
  const engines=list('engine'),groups=list('group'),out=[];
  for(const engine of engines)for(const group of groups)out.push({engine,group});
  const inc=/^( +)include:\n((?:\1 +\S.*\n)+)/m.exec(yml),items=[];
  if(inc)for(const line of inc[2].split('\n')){
    const t=line.trim();if(!t||t.startsWith('#'))continue;
    const kv=/^(- +)?([a-z]+): *(\S.*)$/.exec(t);assert.ok(kv,'include 줄을 읽지 못했다: '+t);
    if(kv[1])items.push({});
    assert.ok(items.length,'include 는 «- » 로 시작한다');
    items[items.length-1][kv[2]]=kv[3].trim();
  }
  for(const item of items){
    const hit=out.filter(j=>['engine','group'].every(k=>!(k in item)||item[k]===j[k]));
    if(hit.length)for(const j of hit)Object.assign(j,item);else out.push({...item});
  }
  return {engines,out};
}

test('CI — 모든 묶음이 두 엔진에서 한 번씩 돈다',()=>{
  const names=Object.keys(suites()).sort(),{engines,out}=jobs();
  assert.deepEqual(engines,['chromium','webkit']);
  for(const engine of engines){
    const ran=out.filter(j=>j.engine===engine).flatMap(j=>(j.groups||j.group).split(',')).sort();
    assert.deepEqual(ran,names,engine+' 잡들이 도는 묶음 = run-critical.mjs 의 묶음(빠짐 · 겹침 없이)');
  }
  assert.ok(yml.includes('PS_TEST_GROUP: ${{ matrix.groups || matrix.group }}'),'잡은 groups(있으면)로 묶음을 고른다');
  assert.match(run,/groups=group\.split\(','\)/,'run-critical 은 쉼표로 여러 묶음을 받는다');
  assert.match(run,/groups\.flatMap\(g=>suites\[g\]\)/);
});

test('CI — 잡 이름이 겹치지 않고 계정의 동시 잡 한도 안이다',()=>{
  const {out}=jobs(),keys=out.map(j=>j.engine+'/'+j.group);
  assert.equal(new Set(keys).size,keys.length,'engine/group 이 잡 이름 · artifact 이름이다');
  assert.ok(yml.includes('name: browser (${{ matrix.engine }}, ${{ matrix.group }})'),'잡 이름은 «browser (엔진, 묶음)» 그대로');
  assert.ok(out.length+1<=JOB_CAP,`브라우저 잡 ${out.length} + regression 1 이 ${JOB_CAP} 을 넘으면 잡 하나가 regression 이 끝날 때까지 줄을 선다 — 묶음을 더하려면 크로미움 쪽 잡을 합친다(include 의 groups)`);
});

test('CI — 시험은 한 묶음에만 있고 파일이 있다',()=>{
  const S=suites(),all=Object.values(S).flat();
  assert.deepEqual(all.filter((t,i)=>all.indexOf(t)!==i),[],'두 묶음에 든 시험');
  assert.deepEqual(all.filter(t=>!fs.existsSync(path.join(root,'tests/browser',t+'.mjs'))),[],'파일이 없는 시험');
  assert.ok(S.board3.length&&S.board.length,'board · board3 둘 다 시험이 있다');
  assert.ok(S.records.length&&S.records2.length,'records · records2 둘 다 시험이 있다');
});
