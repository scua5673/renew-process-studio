/* 브라우저 시험 묶음(tests/browser/run-critical.mjs)에 적은 시험이 정말 도는지 지킨다.
   12/13 — `suites.entry.push('gamemodel-sheet-3368')` 한 줄이 파일 맨 끝(실행 반복문 아래)에 붙어 있어, 그 시험은 3.368(11/23)부터 CI 에서도 손으로도 한 번도 돌지 않았다.
   «이름이 파일 글에 있나»만 보는 시험(«브라우저 시험이 CI 묶음에 있다»)은 이것을 못 잡는다. 여기서는 실행기가 묶음을 고르는 줄 앞까지만 실제로 돌려서 나온 목록으로 본다. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'),dir=path.join(root,'tests/browser');
const src=fs.readFileSync(path.join(dir,'run-critical.mjs'),'utf8');

/* 실행기의 세 자리: 묶음 정의가 시작하는 줄 · 묶음을 고르는 줄(이 뒤에 더한 것은 고른 목록에 없다) · 실행 반복문 */
const MARK={start:'\nconst suites={',pick:'\nconst group=process.env.PS_TEST_GROUP',loop:'\nfor(const engine of engines){'};
const at=Object.fromEntries(Object.entries(MARK).map(([k,m])=>[k,src.split(m).length===2?src.indexOf(m)+1:-1]));
const lineOf=i=>src.slice(0,i).split('\n').length;

/* 묶음을 고르는 줄 앞까지만 돌린 진짜 목록 — 그 뒤에 붙은 줄은 여기 들어오지 않는다 */
function suitesAsRun(){
  const got=vm.runInNewContext(src.slice(at.start,at.pick)+'\n;suites',{},{filename:'run-critical.mjs(묶음 정의)'});
  return JSON.parse(JSON.stringify(got));
}

/* 묶음에 일부러 넣지 않은 파일과 까닭. 문지기가 아닌 도구만 — 시험이면 묶음에 넣는다(CI 밖 시험은 조용히 낡는다, 3.012) */
const NOT_GATED={
  'dock-white':'2.614 CSS 사본과 견주는 일회용 점검',
  'first-work':'guidance.mjs 를 import 만 하는 옛 이름 — 넣으면 같은 시험이 두 번 돈다',
  'self-use-crawl':'«직접 써 보기» 탐침 — 문지기가 아니라 찾는 도구(3.273)'
};

test('실행기의 모양: 묶음 정의 → 묶음 고르기 → 실행 반복문이 한 번씩 이 차례로 있다',()=>{
  for(const k of Object.keys(MARK))assert.ok(at[k]>0,`run-critical.mjs 에 «${MARK[k].trim()}» 줄이 정확히 하나 있어야 한다 — 실행기 모양을 바꿨으면 이 시험의 MARK 도 같이 고친다`);
  assert.ok(at.start<at.pick&&at.pick<at.loop,'묶음 정의 → 고르기 → 반복문 차례');
});

test('묶음을 고른 뒤(실행 반복문 뒤 포함)에는 suites 를 고치는 줄이 없다',()=>{
  /* 고르는 줄 뒤에 붙은 push 는 문법도 맞고 이름도 파일에 있지만 그 시험은 돌지 않는다 */
  const first=lineOf(at.pick),late=[];
  src.slice(at.pick).split('\n').forEach((l,i)=>{
    if(/\bsuites\s*(?:\.\s*[\w$]+|\[[^\]]*\])\s*(?:\.\s*(?:push|unshift|splice)\s*\(|=(?!=))/.test(l))late.push((first+i)+'번 줄: '+l.slice(0,90));
  });
  assert.deepEqual(late,[],`묶음에 더하는 줄은 «${MARK.pick.trim()}» 줄(${first}번) 위에 둔다 — 그 아래 줄은 한 번도 돌지 않는다`);
});

test('tests/browser 의 시험 파일은 모두 한 묶음에서 돈다(일부러 뺀 도구는 까닭과 함께)',()=>{
  const suites=suitesAsRun(),listed=Object.values(suites).flat();
  const files=fs.readdirSync(dir).filter(f=>f.endsWith('.mjs')&&f!=='run-critical.mjs').map(f=>f.slice(0,-4));
  assert.deepEqual(files.filter(f=>!listed.includes(f)&&!NOT_GATED[f]),[],
    '어느 묶음에서도 돌지 않는 시험 파일 — run-critical.mjs 의 묶음을 고르는 줄 위에 suites.<묶음>.push(…) 로 더한다(도구라면 이 시험의 NOT_GATED 에 까닭과 함께)');
  assert.deepEqual(listed.filter(t=>!files.includes(t)),[],'묶음에 이름은 있는데 파일이 없다');
  assert.deepEqual(listed.filter((t,i)=>listed.indexOf(t)!==i),[],'두 번 적힌 시험 — 같은 시험이 두 번 돈다');
  assert.deepEqual(Object.keys(NOT_GATED).filter(f=>!files.includes(f)||listed.includes(f)),[],'NOT_GATED 에 남은 옛 이름(파일이 없거나 이미 묶음에 있다)');
});

test('묶음 이름과 CI 가 돌리는 묶음(storage-safety.yml matrix.group)이 같다',()=>{
  /* 묶음을 새로 만들고 CI 목록에 안 넣으면 그 묶음의 시험은 손으로 돌릴 때만 돈다 */
  const yml=fs.readFileSync(path.join(root,'.github/workflows/storage-safety.yml'),'utf8'),m=yml.match(/^\s*group:\s*\[([^\]\n]+)\]\s*$/m);
  assert.ok(m,'storage-safety.yml 의 matrix group 목록');
  assert.deepEqual(m[1].split(',').map(s=>s.trim()).sort(),Object.keys(suitesAsRun()).sort());
});
