const assert=require('node:assert/strict')
const test=require('node:test')
const vm=require('node:vm')
const src=require('node:fs').readFileSync('studio/sync.js','utf8')
test('선수 초대 메시지 → 합류 대기, 주소 정리 및 잘못된 코드 형식 검사',()=>{
 const location={origin:'https://club.example',pathname:'/studio/app.html',hash:''}
 let pending,clean
 const context={location,URLSearchParams,wsList:()=>[{id:'team',name:'가상 팀'}],
  history:{replaceState:(_,__,url)=>clean=url},invWrite:(_,data)=>pending=data,INV_PENDING:'test'}
 context.window=context.top=context
 vm.runInNewContext(['inviteMessage','consumeInviteLink'].map(name=>{
   const start=src.indexOf('function '+name+'(')
   return src.slice(start,src.indexOf('\n}',start)+2)
 }).join('\n'),context)
 const msg=context.inviteMessage('team','ABC12345','선수')
 assert.match(msg,/가상 팀/)
 assert.ok(msg.includes(location.origin+'/start/install.html'))
 location.search=new URL(msg.match(/https:\/\/\S+/)[0]).search
 context.consumeInviteLink()
 assert.equal(pending.code,'ABC12345')
 assert.equal(pending.pid,'')
 assert.equal(clean,'/studio/app.html')
 pending=null
 location.search='?join=bad'
 context.consumeInviteLink()
 assert.equal(pending,null)
})
