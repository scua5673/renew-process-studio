// 3.395 — 저장한 훈련을 보관함에서 다시 열어 고칠 때도 훈련 탭 줄 끝에 «보관함에서 불러오기»(제보 1209cd3d).
// 1.704 부터 그 단추는 «새 훈련 만들기» 마법사(__trainingWizardActive)에서만 그려졌다. 보관함 «편집»(openLibDrawEditor)은 마법사를 켜지 않는다.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const board=fs.readFileSync(path.join(__dirname,'../studio/board.html'),'utf8');
const fnBody=name=>{const i=board.indexOf('function '+name+'(');assert.ok(i>0,name);let d=0,j=board.indexOf('{',i);for(let k=j;k<board.length;k++){const c=board[k];if(c==='{')d++;else if(c==='}'){d--;if(!d)return board.slice(i,k+1);}}throw Error('unbalanced '+name);};

test('the import button shows in the wizard and in an editable training, not in view-only or set pieces',()=>{
  const tabs=fnBody('renderTrainingTabs');
  const line=tabs.match(/var _libOk=[^\n]*\n/);assert.ok(line,'one condition line');
  assert.match(tabs,/if\(_libOk\)\{var lib=document\.createElement\("button"\);/,'the button is drawn on that condition');
  const run=ctx=>{const c=vm.createContext(Object.assign({},ctx));vm.runInContext(line[0],c);return c._libOk;};
  const train={type:'train'},sp={type:'setpiece'};
  assert.equal(run({__trainingWizardActive:true,editorReadOnly:false,editorDraft:train}),true,'wizard (as before)');
  assert.equal(run({__trainingWizardActive:false,editorReadOnly:false,editorDraft:train}),true,'stored training opened for edit');
  assert.equal(run({__trainingWizardActive:false,editorReadOnly:false,editorDraft:null}),true,'no draft yet = training editor');
  assert.equal(run({__trainingWizardActive:false,editorReadOnly:true,editorDraft:train}),false,'view-only');
  assert.equal(run({__trainingWizardActive:false,editorReadOnly:false,editorDraft:sp}),false,'set piece');
  assert.ok(!/catch\(_\)\{\}/.test(line[0]),'no new empty catch (storage-gate)');
});

test('the vault list leaves out the card being edited, keeps other trainings and old snap-only cards',()=>{
  const imp=fnBody('openTrainingWizardImport');
  const m=imp.match(/items=lib\.filter\((function\(d\)\{[^}]*\})\);/);assert.ok(m,'filter');
  const pick=(libId,lib)=>{const c=vm.createContext({editorLibId:libId});return vm.runInContext('('+m[1]+')',c);};
  const lib=[{libId:'a',type:'train'},{libId:'b',type:'train'},{libId:'c',snap:{}},{libId:'d',type:'setpiece'},{libId:'e',type:'board'},null];
  const ids=f=>lib.filter(f).map(d=>d.libId);
  assert.deepEqual(ids(pick(null)),['a','b','c'],'a new training (wizard) sees every training');
  assert.deepEqual(ids(pick('b')),['a','c'],'editing b: b itself is not offered');
});

test('the import keeps copying (source card untouched) and the board.html budget holds',()=>{
  const imp=fnBody('openTrainingWizardImport');
  assert.match(imp,/src\.slice\(0,room\)\.map\(_drillToTraining\)/,'copies into the editor');
  assert.match(imp,/meta\.textContent="훈련 "\+count\+"개 · 폴더: "\+\(String\(d\.folder\|\|""\)\.trim\(\)\|\|"미분류"\)/,'the import row names its source folder or marks it unfiled');
  assert.match(imp,/overflow-wrap:anywhere/,'long folder paths wrap within the existing row');
  // 예전엔 _activateTraining 만 불러 탭 줄 · 패널이 옛 모습으로 남았다 — 훈련 탭을 누를 때와 같은 길로 다시 그린다
  assert.match(imp,/editorTrainings\.push\(t\);\}\);\s*switchTraining\(editorTrainings\.length-1\);/,'redraws tabs · panel like a tab tap');
  const sw=fnBody('switchTraining');assert.match(sw,/fillEditorPanel\(\);renderSceneStrip\(\);renderTrainingTabs\(\);/);
  assert.ok(!/libWrite|libSet|libTouch/.test(imp),'the source card is not written');
  assert.ok(Buffer.byteLength(board)<=2560000,'board.html budget '+Buffer.byteLength(board));
  const rc=fs.readFileSync(path.join(__dirname,'browser/run-critical.mjs'),'utf8');
  assert.match(rc,/suites\.records\.push\('train-lib-edit-3395'\)/,'browser test is in CI');
});
