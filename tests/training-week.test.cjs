const test=require('node:test');
const assert=require('node:assert/strict');
const {blocks,replaceBlocks,uniqueSession}=require('../studio/training-week.js');

test('planning an evening block preserves the morning, notes, legacy rows and library reference',()=>{
  const morning={fromLib:'lib0',snap:{players:[{id:7}]},future:true};
  const old={extra:34};
  const b={trains:['AM','PM','','Free'],trainSlot:['a','p','p',''],trainData:[morning,{sets:2},old,null],
    trainThemes:['Press','','','Rest'],meets:['Match'],unknown:{id:13}};
  const newRows=[{name:'Game',source:{trainingPlan:{members:['p1']}},theme:'A'},
    {name:'Warm-up',source:{minutes:8,sets:2},theme:'B'}];
  replaceBlocks(b,'p',newRows);
  assert.deepEqual(blocks(b,'p'),newRows);
  assert.deepEqual(blocks(b,'a'),[{name:'AM',source:morning,theme:'Press'}]);
  assert.equal(b.trainData[0],morning);assert.equal(b.trainData[2],old);
  assert.deepEqual(b.meets,['Match']);assert.deepEqual(b.unknown,{id:13});
  replaceBlocks(b,'p',[]);
  assert.deepEqual(b.trains,['AM','','Free']);
  assert.deepEqual(b.trainSlot,['a','p','']);
  assert.deepEqual(b.trainData,[morning,old,null]);
  assert.deepEqual(b.trainThemes,['Press','','Rest']);
});
test('a legacy board without parallel arrays remains editable',()=>{
  const b={trains:['First','Second']};
  const saved=blocks(b,'');
  replaceBlocks(b,'a',[{name:'Evening',theme:'',source:{}}]);
  assert.deepEqual(blocks(b,''),saved);
  assert.deepEqual(b.trainSlot,['','','a']);
  assert.equal(b.trainData.length,3);
});
test('do not guess when the selected session disappears or two slots collide',()=>{
  const a={slot:'morning',time:'09:00'},p={slot:'evening',time:'17:00'};
  assert.equal(uniqueSession({trainings:[a,p]},'evening'),p);
  assert.throws(()=>uniqueSession({trainings:[p]},'morning'));
  assert.throws(()=>uniqueSession({trainings:[a,a]},'morning'));
  assert.throws(()=>uniqueSession({trainings:[{},{}]},''));
  assert.throws(()=>uniqueSession({},''));
});
