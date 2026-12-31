const {test}=require('node:test')
const {deepEqual,equal,ok}=require('node:assert/strict')
const {handPoint}=require('../studio/board-training-edit.js')
const grid={x0:-3,y0:4,sx:11.5,sy:9.5}
const toPoint=([x,y])=>({x:grid.x0+x*grid.sx,y:grid.y0+y*grid.sy})
const result=(p,peers=[],scale=1)=>handPoint(Object.freeze(toPoint(p)),grid,Object.freeze(peers.map(t=>Object.freeze(toPoint(t)))),scale,null,0)
const expect=(p,expected)=>deepEqual({x:p.x,y:p.y},toPoint(expected))
test('Place on an offset, non-square grid without editing neighbours',()=>{
  const p=result([3.33,8.66],[[3.2,6],[0,8.9]])
  expect(p,[3,9]);equal(p.gap,null)
})
test('Extend equal gaps on either axis and in either direction',()=>{
  for(const [a,b] of [[[2,5],[7,5]],[[5,2],[5,7]]]){
    for(const [r,s] of [[a,b],[b,a]]){
      const next=s.map((v,i)=>2*v-r[i])
      const p=result(next.map(v=>v+.6),[a,b])
      expect(p,next);ok(p.gap)
    }
  }
})
test('Fill the middle only if the gap divides into whole cells',()=>{
  const p=result([5.63,5.58],[[2,5],[8,5]])
  expect(p,[5,5]);ok(p.gap)
  const odd=result([5.3,5.58],[[2,5],[9,5]])
  expect(odd,[5,5]);equal(odd.gap,null)
})
test('At higher zoom, a distant row cannot pull a point away from its closest cell',()=>{
  const p=result([8.71,5.7],[[2,5],[5,5]],3)
  expect(p,[9,6]);equal(p.gap,null)
})
test('Keep within bounds without moving off the grid',()=>{
  const p=handPoint(toPoint([90,80]),grid,[],1,[-3,4,115,95],5)
  expect(p,[9,9]);equal(p.gap,null)
})
test('Only a signed-in editor in the owning Studio frame may open mobile tools',()=>{
  const frame={}, session={uid:'fixture'}, flags={unlocked:true,edit:true,role:'coach',player:false};
  const window={
    document:{addEventListener(){},getElementById:id=>id==='fBoard'?{contentWindow:frame}:null,
      body:{classList:{contains:name=>flags.player&&name==='ps-player-idp-only'}}},
    localStorage:{getItem:()=>null},
    PSSync:{dataUnlocked:()=>flags.unlocked,session:()=>session},
    PSPerms:{canEdit:key=>flags.edit&&key==='board',role:()=>flags.role}
  };
  const code=require('node:fs').readFileSync(require.resolve('../studio/mobile-editor-host.js'),'utf8')
  require('node:vm').runInNewContext(code,{window})
  const {canOpen}=window.PSMobileEditors
  equal(canOpen(frame),true)
  equal(canOpen({}),false)
  for(const [key,value] of Object.entries({unlocked:false,edit:false,role:'player',player:true})){
    const old=flags[key];flags[key]=value;equal(canOpen(frame),false,key);flags[key]=old
  }
  session.uid='';equal(canOpen(frame),false)
})
