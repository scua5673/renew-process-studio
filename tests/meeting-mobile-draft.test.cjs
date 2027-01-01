const test=require('node:test')
const assert=require('node:assert/strict')
const {editingNewMeeting,readOnly}=require('../studio/board-phone-view.js')
function phoneDraft(){
 const w={__csView:'meeting',__vaultEdit:true,__vaultPending:{type:'meeting'},
  document:{body:{matches:()=>false,classList:{contains:()=>true}}},
  PSPerms:{canEdit:k=>k==='board'},
  matchMedia:()=>({matches:true}),screen:{width:390,height:844},innerWidth:390,
  top:{document:{documentElement:{getAttribute:()=> 'phone'}},screen:{width:390,height:844},
       PSMobileEditors:{canOpen:frame=>frame===w}}}
 return w
}
test('only a fresh, authorized meeting draft can use the phone editor',()=>{
 const w=phoneDraft()
 assert(editingNewMeeting(w))
 assert.equal(readOnly(w),false)
 for(const state of [
   {__vaultPending:null},{__vaultPending:{type:'board'}},{__curVaultId:'other'},
   {__vaultFromMatch:{}},{__vaultReadOnly:true},{__vaultHydrating:true},{__vaultEdit:false},
   {__csView:'board'},{PSPerms:{canEdit:()=>false}}
 ]){
   const other=Object.assign(phoneDraft(),state)
   assert.equal(editingNewMeeting(other),false)
   assert.equal(readOnly(other),true)
 }
 w.document.body.matches=()=>true
 assert.equal(readOnly(w),true)
})
test('changing mobile editor access immediately restores viewing restrictions',()=>{
 const w=phoneDraft()
 w.top.PSMobileEditors.canOpen=()=>false
 assert.equal(readOnly(w),true)
 delete w.top.PSMobileEditors
 assert.equal(readOnly(w),true)
})

test('analysis fields survive text edits and serialization without changing older covers',()=>{
 const form=require('../studio/board-meet-form.js'),cover=require('../studio/board-meet-cover.js')
 for(const vertical of [true,false]){
   for(const template of form.OPP_TEXT){
     const page=form.textCover(template,vertical)
     assert(page.blocks.every(b=>b.field))
     const original=page.blocks.map(b=>b.field)
     page.blocks[0].text='가상 분석'
     const saved=cover.normalize(JSON.parse(JSON.stringify(page)))
     assert.deepEqual(saved.blocks.map(b=>b.field),original)
     assert.equal(saved.blocks[0].text,'가상 분석')
     assert.equal(saved.format,vertical?'portrait':'landscape')
   }
 }
 const legacy=cover.normalize({blocks:[{text:'기존 표지'}]})
 assert(!('field' in legacy.blocks[0]))
})
