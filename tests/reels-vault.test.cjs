const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const engine=require('../studio/reels-core.js')
const catalog=require('../studio/club-training/catalog.js')
const c={window:{}}
vm.runInNewContext(fs.readFileSync(require.resolve('../studio/reels-times.js'),'utf8'),c)
const times=c.window.PSReelTimes
const get=k=>engine.copy(require('../studio/club-training/'+k+'.json'))
test('every reel resolves to a single training and all its playable scenes',()=>{
 const ids=Object.keys(times)
 assert.equal(ids.length,130)
 let total=0
 for(const k of ids){
  assert.equal(catalog.filter(x=>x.code===k).length,1)
  const d=get(k)
  assert.equal(d.tags[0],k)
  assert.ok(d.type==='train'&&d.communityCopy)
  const sections=engine.timeline(d,times[k])
  assert.equal(sections.length,times[k].sections.length)
  for(const [j,{frames,ticks}] of sections.entries()){
   assert.equal(frames.length+1,times[k].sections[j].length)
   assert.ok(ticks.every((t,i)=>Number.isFinite(t)&&(!i||t>ticks[i-1])))
   for(const f of frames){
    assert.ok(f.snap.players.length&&f.snap.ball&&f.snap.equipment.length&&f.snap.drawings.length)
    assert.equal(f.snap.orientation,'h')
   }
   total+=frames.length
  }
 }
 assert.equal(total,2383)
})
test('remove one zone in one section, preserve subsequent sections and public source',()=>{
 const doc=get('PS010'),src=engine.copy(doc),line={kind:'line',index:0}
 engine.remove(doc,0,0,'part',line)
 engine.normalize(doc)
 assert.equal(doc.frames[0].snap.drawings.length,src.frames[0].snap.drawings.length-1)
 assert.deepEqual(doc.trainings[1],src.trainings[1])
 assert.deepEqual(get('PS010'),src)
})
test('single-frame player moves, ball follows its owner, GK and N are independent',()=>{
 const doc=get('PS024'),[a,b]=engine.parts(doc)[0].frames
 const g=a.snap.players.find(p=>p.num==='GK')
 const n=a.snap.players.find(p=>p.num==='N')
 assert.ok(n&&g)
 const other=engine.copy(b),x=g.x,y=g.y
 a.snap.ball.x=x;a.snap.ball.y=y+10
 engine.move(doc,0,0,'once',{kind:'shirt',id:g.id},8,-3)
 assert.equal(g.x,x+8);assert.equal(a.snap.ball.y,y+7)
 assert.deepEqual(b,other)
 assert.equal(n.num,'N')
})
test('file-backed video rejected by WebKit is restored from bytes under its owner only',async()=>{
 const movies=new Map(),db={transaction(){
  const tx={objectStore:()=>({
   put(value,key){
    queueMicrotask(()=>{
     if(value instanceof File){tx.error=Error('File unavailable');tx.onabort();return}
     movies.set(key,value);tx.oncomplete()
    })
   },
   get(key){
    const req={result:movies.get(key)}
    queueMicrotask(()=>req.onsuccess())
    return req
   }
  })}
  return tx
 }}
 const env={window:{},ArrayBuffer,File,indexedDB:{open(){
  const req={result:db}
  queueMicrotask(()=>req.onsuccess())
  return req
 }}}
 vm.runInNewContext(fs.readFileSync(require.resolve('../studio/reels-core.js'),'utf8'),env)
 const storage=env.window.PSReelsCore.storage
 const store=storage('owner',()=>true),file=new File(['demo'],'PS006.mp4',{type:'video/mp4'})
 await store.write('PS006',null,file)
 const out=await store.read('movie','PS006')
 assert.equal(out.name,file.name)
 assert.equal(out.type,file.type)
 assert.equal(await out.text(),'demo')
 assert.equal(await storage('second',()=>true).read('movie','PS006'),undefined)
})

test('reels require both the designated account and its current server admin grant',async()=>{
 const {createHash,webcrypto}=require('node:crypto')
 const source=fs.readFileSync(require.resolve('../studio/sync.js'),'utf8')
 const body=source.slice(source.indexOf('async function reelsAdmin()'),source.indexOf('window.PSSync={reelsAdmin:'))
 const owner='test-owner',other='another-admin'
 const digest=createHash('sha256').update('ps-reels-owner/v1:'+owner).digest('hex')
 const fixture=body.replace(/key!=='[a-f0-9]{64}'/,"key!=='"+digest+"'")
 assert.notEqual(fixture,body)
 let id=other,unlocked=true,calls=0
 let grant=()=>[{uid:id,is_admin:true}]
 const gate=vm.runInNewContext(fixture+'\nreelsAdmin',{
  window:{crypto:webcrypto},TextEncoder,getSess:()=>id?{uid:id}:null,
  dataUnlocked:()=>unlocked,rpc:name=>{assert.equal(name,'ps_whoami');calls++;return grant()}
 })
 assert.equal(await gate(),false)
 assert.equal(calls,0,'other accounts do not need an admin lookup')
 id=owner
 assert.equal(await gate(),true)
 grant=()=>[{uid:other,is_admin:true}]
 assert.equal(await gate(),false)
 grant=()=>[{uid:id,is_admin:false}]
 assert.equal(await gate(),false)
 grant=()=>{throw Error('unavailable')}
 assert.equal(await gate(),false)
 grant=()=>{id=other;return [{uid:owner,is_admin:true}]}
 assert.equal(await gate(),false)
 id=owner
 grant=()=>{unlocked=false;return [{uid:owner,is_admin:true}]}
 assert.equal(await gate(),false)
 id=null
 assert.equal(await gate(),false)
})
