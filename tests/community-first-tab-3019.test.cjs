const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const sections=require('../studio/community-sections.js');
const src=fs.readFileSync(path.join(__dirname,'../studio/community.html'),'utf8');

test('saved community views stay available under the five sections',()=>{
  assert.equal(sections.initial('',null),'field');
  assert.equal(sections.initial('','unknown'),'field');
  assert.equal(sections.initial('','column'),'files');
  assert.equal(sections.initial('','read'),'podcast','the old reading overview opens the new podcast tab');
  const routes={field:'field',coach:'field',training:'field',fifa:'field',read:'read',proc:'read',podcast:'read',elmiha:'elmiha',files:'files',join:'join',manager:'join',profiles:'join'};
  for(const [route,group] of Object.entries(routes)){
    if(route!=='read')assert.equal(sections.initial('',route),route);
    assert.equal(sections.group(route),group);
  }
});

test('shared episode and letter URLs take precedence over the saved view',()=>{
  assert.equal(sections.initial('?podcast=7','files'),'podcast');
  assert.equal(sections.initial('?podcast=all','elmiha'),'podcast');
  assert.equal(sections.initial('?letter=2&training=0','coach'),'proc');
  assert.equal(sections.initial('?podcast=broken','profiles'),'profiles');
});

test('a related training opens the native viewer on the exercise selected in the letter',()=>{
  assert.match(src,/p\.__k=k;procOpen\(p,button,function\(\)\{return procLetters\.isReading\(n\);\}\);/);
  assert.match(src,/function procViewOpen\(p,post\)\{ var n=p\.item\.trainings\.length,k=\(\(?p\.proc(\|\|p\.fifa\))?\)?&&\+p\.__k>0&&\+p\.__k<n\)\?\+p\.__k:0;/);
});
