// Deterministic pitch-space adapter for the existing PSFootballModels rig.
// Traced targets use video seconds. The interaction clock never writes to the board.
window.RotoMotion=(function(T,src){
'use strict'
const V=(...v)=>new T.Vector3(...v),Q=()=>new T.Quaternion(),pi=Math.PI
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),rad=pi/180,down=V(0,-1,0)
function spline(xs,ys,t){
 if(t<=xs[0])return ys[0].slice()
 let k=xs.findIndex(x=>x>=t)
 if(k<0)return ys.at(-1).slice()
 const i=k-1,d=xs[k]-xs[i],u=(t-xs[i])/d
 return ys[i].map((v,j)=>{
  function slope(l){
   if(l===0||l===xs.length-1)return 0
   const a=(ys[l][j]-ys[l-1][j])/(xs[l]-xs[l-1]),b=(ys[l+1][j]-ys[l][j])/(xs[l+1]-xs[l])
   return a*b>0?2*a*b/(a+b):0
  }
  return v+(ys[k][j]-v)*u*u*(3-2*u)+d*u*(1-u)*((1-u)*slope(i)-u*slope(k))
 })
}
function curve(table,t){return spline(table.map(r=>r[0]),table.map(r=>r.slice(1)),t)}
const kframes=Object.fromEntries(['kick','gk'].map(k=>[k,src[k].points.map(x=>x.flat())]))
function rotation([z,y,x]){return Q().setFromEuler(new T.Euler(x,y,z,'ZYX'))}
function orient(dir,base){
 const q=Q().setFromUnitVectors(down.clone().applyQuaternion(base),dir.clone().normalize())
 return q.multiply(base)
}
function local(node,parent,world){
 node.quaternion.copy(parent).invert().multiply(world)
}
function trace(key,t){
 const data=src[key],r=spline(data.times,kframes[key],t),points=[]
 for(let i=0;i<12;i++)points.push(V(...r.slice(3*i,3*i+3)))
 // Carry the pelvis and shoulder through the reaching hand, then release into the roll.
 if(key==='gk'&&t>11.41&&t<11.83){
  const w=curve([[11.41,0],[11.60,1],[11.83,0]],t)[0]
  for(const v of points){v.x-=.053*w;v.y+=.011*w}
  points[4].z-=.023*w
 }
 return {points,hip:rotation(spline(data.times,data.hips,t)),torso:rotation(spline(data.times,data.chest,t)),s:data.scale}
}
// Positions beyond the goal line describe a visual net rebound, not a collision simulation.
const rebound=[[11.60,-1.95,.675,.75],[11.66,-2.24,.62,-.10],[11.76,-2.27,.47,-1.27],
 [11.88,-2.06,.29,-1.65],[12.04,-1.77,.114,-1.76],[12.15,-1.64,.43,-1.44],[12.29,-1.59,.62,-1.20],[12.48,-1.56,.44,-.97],[12.62,-1.53,.11,-.89],[12.8,-1.43,.32,-.86]]
function ball(t){
 if(t<10.96)return V(0,.11,11)
 if(t>11.60)return V(...curve(rebound,t))
 let u=(t-10.96)/.64
 return V(-1.95*u+.13*4*u*(1-u),.11+.565*u+1.02*u*(1-u),11-10.25*u-.91*u*(1-u))
}
const footAngles=[
 [[10.24,131,0],[10.50,131,0],[10.64,135,32],[10.8,140,67],[10.89,146,51],[10.96,187,0],[11.05,189,-20],[11.14,170,-17],[11.28,174,-6],[11.44,183,0],[12,183,0],[12.32,193,29],[12.64,210,0]],
 [[10.24,142,29],[10.52,146,56],[10.72,162,5],[10.82,164,-8],[10.84,164,0],[11.36,164,0],[11.56,191,22],[11.75,197,27],[12,197,0],[12.4,197,0],[12.64,214,15]]
]
function solve(p,key,t){
 const keeper=key==='gk',data=trace(key,t),{hip,torso,s,points:P}=data
 const root=P[0].clone()
 const legs=p.legs.map(({s:sign},i)=>{
  const target=P[9+2*i].clone(),base=V(sign*.097*s,0,0).applyQuaternion(hip)
  let locked=false
  const pin=(a,b,x,y,z)=>{
   const w=clamp(1-Math.max(0,a-t,t-b)/.076,0,1)
   target.lerp(V(x,y,z),w*w*(3-2*w));locked||=w>.999999
  }
  if(keeper){
   if(i===0){pin(10,11.16,-.15,.085,.08);pin(11.36,11.72,-.368,.09,.42)}
   else pin(10,11.36,.29,.086,.03)
  }else if(!i){pin(10.24,10.52,-1.43,.082,11.91);pin(11.48,12,-.635,.080,10.67)}
  else{pin(10.84,11.36,-.278,.081,11.08);pin(12,12.4,-1.12,.08,10.53)}
  let angles=keeper?[i?14:-27,0]:curve(footAngles[i],t)
  const pitch=angles[1]*rad
  const q=Q().setFromEuler(new T.Euler(pitch,angles[0]*rad,0,'YXZ'))
  if(!locked)target.y=Math.max(target.y,s*(.091*Math.cos(pitch)+Math.max(.17*Math.sin(pitch),-.024*Math.sin(pitch))))
  return {target,base,locked,q}
 })
 for(let j=0;j<3;j++)for(const {target,base,locked} of legs){
  const d=target.clone().sub(root).sub(base),r=d.length(),ex=r-.8759*s
  if(ex>0&&(locked||target.y<.093))root.addScaledVector(d,ex/r)
 }
 p.body.scale.setScalar(s);p.body.position.set(0,0,0);p.body.quaternion.identity()
 p.hip.position.copy(root).multiplyScalar(1/s);p.hip.quaternion.copy(hip)
 local(p.torso,hip,torso)
 let gaze=keeper?curve([[10.24,-13,-15],[10.96,-14,-18],[11.48,-23,-10],[11.74,-22,-6],[11.96,-16,0],[12.64,-13,4]],t):
 curve([[10.24,23,-8],[10.8,18,14],[10.96,22,26],[11.17,34,19],[11.40,16,4],[11.8,1,1],[12.64,-5,5]],t)
 p.head.rotation.set(gaze[1]*rad,gaze[0]*rad,0,'YXZ')
 p.arms.forEach(({upper,fore},i)=>{
  let sh=P[2+i*3].clone().add(root).sub(P[0]),el=P[3+i*3],hand=P[4+i*3]
  // The far hand passes behind the elbow in projection during the backswing.
  if(!keeper&&i===1&&t>10.36&&t<10.8){
   const a=clamp((t-10.435)/.238,0,1)*pi,w=clamp(Math.min((t-10.36)/.12,(10.8-t)/.08),0,1)
   const pole=V(Math.cos(a),-.55-.56*Math.sin(a),-.33*Math.sin(a)).normalize()
   hand=hand.clone().lerp(el.clone().addScaledVector(pole,.262),w*w*(3-2*w))
  }
  const up=orient(el.clone().sub(sh),torso),low=orient(hand.clone().sub(el),up)
  local(upper,torso,up);local(fore,up,low)
 })
 p.legs.forEach(({thigh,shin,foot},i)=>{
  const {base,target,q,locked}=legs[i],start=root.clone().add(base)
  const d=target.clone().sub(start),len=clamp(d.length(),.044,.87599*s),dir=d.normalize()
  const knee=P[8+2*i].clone().sub(start)
  knee.addScaledVector(dir,-dir.dot(knee))
  if(keeper&&i===1&&t>12.32){
   const w=clamp((t-12.32)/.22,0,1),pole=V(0,1,.5)
   pole.addScaledVector(dir,-dir.dot(pole))
   knee.lerp(pole.normalize().multiplyScalar(.19),w*w*(3-2*w))
  }
  const forward=V(0,0,1).applyQuaternion(hip)
  forward.addScaledVector(dir,-dir.dot(forward)).normalize()
  // Stabilise the bend when the leg passes through full extension.
  const weight=keeper&&t>11.7?.004:.024
  knee.addScaledVector(forward,weight)
  if(knee.length()<.001)knee.copy(forward)
  knee.normalize().multiplyScalar(Math.sqrt(Math.max(0,(.438*s)**2-len*len/4)))
  const u=dir.clone().multiplyScalar(len*.5).add(knee),v=dir.clone().multiplyScalar(len*.5).sub(knee)
  const hi=orient(u,hip),lo=orient(v,hi)
  local(thigh,hip,hi);local(shin,hi,lo)
  if(keeper&&!locked){
   const blend=clamp((target.y-.09)/.16,0,1)
   q.slerp(lo.clone().multiply(Q().setFromAxisAngle(V(1,0,0),.36)),blend)
  }
  local(foot,lo,q)
 })
 p.flex?.()
}
return {solve}
})(THREE,TRACE)
