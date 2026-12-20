/* Reel drafts are independent of the shared library and its autosave. */
(function(root){
'use strict'
const parts=d=>d.trainings?.length?d.trainings:[d]
const copy=d=>JSON.parse(JSON.stringify(d))
function timeline(d,times) {
 let base=3
 return parts(d).map((part,j)=>{
  const frames=part.frames,ref=times.sections[j]
  if(!frames?.length)throw Error('훈련 장면을 찾을 수 없어요.')
  const same=ref&&ref.length===frames.length+1&&!part.reelsTiming
  let ticks=[base]
  frames.forEach((f,i)=>{
   const period=Math.max(.3,Number(f.dur)||1)/(Number(f.moveSpeed)||1)+(+frames[0].__hold||0)
   ticks.push(ticks[i]+(same?(ref[i+1]-ref[i])/24:period))
  })
  base=ticks.at(-1)
  return {frames,ticks}
 })
}
function normalize(d){
 for(const part of parts(d))part.snap=copy(part.frames[0].snap)
 if(d.trainings?.length){d.frames=copy(d.trainings[0].frames);d.snap=copy(d.frames[0].snap)}
 return d
}
function object(s,o){
 if(o.kind==='ball')return s.ball
 if(o.kind==='line')return s.drawings[o.index]
 return (o.kind==='shirt'?s.players:s.equipment).find(x=>x.id===o.id)
}
function apply(d,section,i,scope,o,fn){
 const rows=parts(d),train=rows[section],one=train.frames[i],line=object(one.snap,o)
 const target=scope==='all'?rows.flatMap(x=>x.frames):scope==='part'?train.frames:[one]
 for(const f of target){
  const entry=object(f.snap,o)
  if(!entry)continue
  if(o.kind==='line'&&f!==one){
   if(line.id!=null&&entry.id!==line.id)continue
   if(line.id==null&&(entry.id!=null||entry.type!==line.type||entry.pts.length!==line.pts.length||!!entry.closed!==!!line.closed))continue
  }
  fn(entry,f.snap,f)
 }
}
function move(d,section,i,scope,o,dx,dy,vertex=-1){
 apply(d,section,i,scope,o,(entry,s)=>{
  const pts=o.kind==='line'?(vertex>=0?[entry.pts[vertex]]:entry.pts):[entry]
  if(o.kind==='shirt'&&Math.hypot(s.ball.x-entry.x,s.ball.y-entry.y)<19)pts.push(s.ball)
  for(const pt of pts)if(pt){pt.x=Math.round((pt.x+dx)*100)/100;pt.y=Math.round((pt.y+dy)*100)/100}
 })
}
function remove(d,part,i,scope,o){
 if(!['line','tool'].includes(o.kind))throw Error('선 또는 도구를 먼저 선택하세요.')
 apply(d,part,i,scope,o,(item,s)=>{
  const arr=o.kind==='line'?s.drawings:s.equipment
  arr.splice(arr.indexOf(item),1)
 })
}
function angle(f,g,t,curve){
 if(!g||t<=0)return f.snap
 const a=f.snap,b=g.snap
 function blend(p,q,id){return q?{...p,...curve(p.x,p.y,q.x,q.y,f.curves?.[id],t)}:p}
 return {...a,players:a.players.map(p=>blend(p,b.players.find(x=>x.id===p.id),p.id)),
 equipment:a.equipment.map(p=>blend(p,b.equipment.find(x=>x.id===p.id),p.id)),ball:blend(a.ball,b.ball,'ball')}
}
function storage(owner,check){
 let db,opening
 function connect(){
  if(!check())throw Error('로그인 상태를 다시 확인하세요.')
  if(!opening)opening=new Promise((ok,fail)=>{
   const r=indexedDB.open('ps-reels-private-v1',1)
   r.onupgradeneeded=()=>{for(const k of ['draft','status','movie'])r.result.createObjectStore(k)}
   r.onerror=()=>fail(r.error)
   r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();ok(db)}
  })
  return opening
 }
 const key=id=>owner+'/'+id
 async function read(table,id){
  const db=await connect()
  return new Promise((ok,fail)=>{
   const tx=db.transaction(table,'readonly'),r=tx.objectStore(table)
   const request=table==='status'?r.getAll(IDBKeyRange.bound(key(''),key('\uffff'))):r.get(key(id))
   request.onsuccess=()=>{
    if(!check())return fail(Error('계정이 변경됐어요.'))
    const data=request.result
    if(table==='movie'&&data?.bytes instanceof ArrayBuffer){
     try{ok(new File([data.bytes],data.name,{type:data.type,lastModified:data.lastModified}))}catch(e){fail(e)}
    }else ok(data)
   }
   request.onerror=()=>fail(request.error)
  })
 }
 async function write(id,draft,movie){
  try{return await persist(id,draft,movie)}
  catch(e){
   // WebKit may reject a file-backed Blob inside IndexedDB. Preserve its name for reel cropping.
   if(!movie||e.name==='QuotaExceededError'||!check())throw e
   const bytes=await movie.arrayBuffer()
   return persist(id,null,{bytes,name:movie.name,type:movie.type,lastModified:movie.lastModified})
  }
 }
 async function persist(id,draft,movie){
  const db=await connect()
  return new Promise((ok,fail)=>{
   if(!check())return fail(Error('계정이 변경됐어요.'))
   const tx=db.transaction(movie?['movie']:['draft','status'],'readwrite')
   let error,rev
   tx.onabort=()=>fail(error||tx.error||Error('저장을 중단했어요.'))
   tx.oncomplete=()=>ok(rev)
   if(movie){tx.objectStore('movie').put(movie,key(id));return}
   const store=tx.objectStore('draft'),req=store.get(key(id))
   req.onsuccess=()=>{
    if(!check()||(req.result?.rev||0)!==draft.rev){
     error=Error('다른 창의 변경을 보호했어요. 파일을 내보낸 뒤 다시 열어 주세요.');tx.abort();return
    }
    rev=draft.rev+1
    store.put({...draft,rev},key(id))
    tx.objectStore('status').put({id,state:draft.state,at:Date.now()},key(id))
   }
  })
 }
 return {read,write,close(){db?.close()}}
}
const api={parts,copy,timeline,normalize,object,apply,move,remove,angle,storage}
if(typeof module==='object')module.exports=api
else root.PSReelsCore=api
})(typeof window==='undefined'?null:window)
