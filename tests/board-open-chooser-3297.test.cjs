'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),path=require('node:path');
const read=f=>readFileSync(path.join(__dirname,'..','studio',f),'utf8');
const formation=require('../studio/board-open-chooser.js');
test('시작 시 불러오기 창과 설정을 만들거나 이전 기기 값을 읽지 않는다',()=>{
  for(const f of ['board-open-chooser.js','board.html','app.html','coach-start.js','work-tabs.js','storage-keys.js'])
    assert.doesNotMatch(read(f),/ps_open_chooser_v1|psOpenChooser|PSOpenChooser|앱을 열 때 이 창 보기/);
  assert.deepEqual(Object.keys(formation),['formation','formationSnap']);
});
test('기본 작업 보드 시작, 별도로 선택한 홈 설정만 유지',()=>{
  assert.match(read('coach-start.js'),/getItem\('ps_coach_start_v1:'\+key\)==='1'/);
  assert.match(read('work-tabs.js'),/button\(strip,'불러오기'/);
});
test('명시적인 새 보드 포메이션 선택은 계속 동작한다',()=>{
  assert.match(read('board.html'),/PSBoardFormation\.formation\(/);
  const d=formation.formationSnap(null,{spec:'fifa',players:[{x:.5,y:.5}]},{fifa:{len:105,wid:68}},400,300,x=>x,()=>7);
  assert.deepEqual(d.players,[{x:400,y:300,id:7}]);
  assert.equal(d.pitchSpec,'fifa');
});
