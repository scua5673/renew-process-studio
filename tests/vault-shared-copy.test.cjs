const {test}=require('node:test');
const assert=require('node:assert/strict');
const {copyItem}=require('../studio/board-vault-import.js');
for(const type of ['train','setpiece','board','meeting'])test(type+': copy sheds foreign sync ownership but preserves content and original',()=>{
 const src={type,name:'공유 원본',createdBy:'coach-b',_teamOwner:'coach-b',_teamSource:'team',_teamSharedAt:123,_teamSharePending:true,_teamCoedit:true,snap:{players:[{id:2,img:'data:image/png;base64,AAA'}]},pages:[{name:'장면'}],folder:'공유'};
 const original=JSON.stringify(src),copy=copyItem(src);
 assert.equal(JSON.stringify(src),original);assert.deepEqual(copy.snap,src.snap);assert.deepEqual(copy.pages,src.pages);
 assert.equal(copy.folder,src.folder);assert.equal(Object.keys(copy).some(k=>k.startsWith('_team')),false);
 copy.snap.players[0].id=3;assert.equal(src.snap.players[0].id,2);
});
