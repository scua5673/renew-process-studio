// Match space. Metres relative to midfield, goals at either end.
const T=THREE, M=PSMatchMotion, V=(...a)=>new T.Vector3(...a), Q=()=>new T.Quaternion()
const {sin,cos,PI,hypot,atan2,abs,min,max,sqrt}=Math
const clamp=(x,a=0,b=1)=>min(b,max(a,x)),ease=x=>clamp(x)**2*(3-2*clamp(x))
const mix=(a,b,u)=>a+(b-a)*u,wrap=a=>atan2(sin(a),cos(a)),turn=(a,b,u)=>a+wrap(b-a)*u
const heading=(a,b)=>atan2(b.x-a.x,b.z-a.z),d2=(a,b)=>hypot(b.x-a.x,b.z-a.z)
const point=(x,z,h=0)=>V((x-555)/10,h,(z-370)/10),forward=a=>V(sin(a),0,cos(a))
function arc(a,b,offset,u){
 const v=a.clone().lerp(b,u),k=.4*u*(1-u)
 v.x+=k*(offset?.mx||0);v.z+=k*(offset?.my||0);return v
}
function length(a,b,o){
 let p=a,s=0
 for(let i=1;i<=30;i++){const q=arc(a,b,o,i/30);s+=d2(p,q);p=q}
 return s
}
function ramp(u,r){
 u=clamp(u)
 if(u>1-r)return 1-ramp(1-u,r)
 return (u<r?u*u/(2*r):u-.5*r)/(1-r)
}
function makePlan(page,natural,recovery=0){
 const {pitch,frames}=page,roster=new Map()
 for(const f of frames)for(const p of f.p)if(!roster.has(p[0]))roster.set(p[0],p)
 const rows=Array.from(roster.values(),([id,team,num,pos,x,z,uniform,height,weight])=>
   ({id,team,num,pos,blue:team==='blue',keeper:pos==='GK',uniform,color:uniform.color,height,weight,initial:point(x,z)}))
 const previous=rows.map(r=>r.initial)
 const keys=frames.map((f,i)=>{
  const map=new Map(f.p.map(p=>[p[0],p])),present=rows.map(r=>map.has(r.id))
  const body=rows.map((r,j)=>{
    const m=map.get(r.id)
    if(m)previous[j]=point(m[4],m[5])
    return previous[j].clone()
  })
  const ball=f.b?point(...f.b,.11):body.reduce((v,b,j)=>present[j]?v.add(b):v,V()).divideScalar(max(1,map.size))
  let player=-1,near=Infinity
  if(f.b)body.forEach((v,j)=>{
    const distance=d2(v,ball)
    if(present[j]&&distance<near){near=distance;player=j}
  })
  // In corrected playback the ball may be drawn a stride or two ahead
  // of its receiver. Do not pull an unclaimed stationary ball to a player.
  const waiting=f.b&&frames[i+1]?.b&&d2(ball,point(...frames[i+1].b))<.015
  const radius=natural?(waiting?4.1:5.15):3
  if(near>radius)player=-1
  return {i,f,body,present,ball,goal:false,player,near,c:f.curves}
 })
 const last=keys.length-1
 // Resolve possession before testing the goal line. Never turn a return to
 // a teammate into a shot, including a keeper standing on the line.
 for(let i=1;i<=last;i++){
  const a=keys[i-1],b=keys[i],kicker=rows[a.player],receiver=rows[b.player]
  const dir=Math.sign(b.ball.x)
  b.backpass=!!(kicker&&receiver?.keeper&&kicker.team===receiver.team&&a.player!==b.player&&d2(a.ball,b.ball)>.3)
  b.goal=!!(!pitch.blank&&a.f.b&&b.f.b&&kicker&&receiver?.team!==kicker.team&&
   abs(b.ball.x)>=pitch.len/2-.1&&abs(b.ball.z)<=pitch.goal/2&&(b.ball.x-a.ball.x)*dir>.3)
  if(b.goal)b.player=-1
 }
 for(const [i,k] of keys.entries()){
  const before=keys[i-1],next=keys[i+1]
  const owns=k.player>=0,p=owns?k.body[k.player]:k.ball
  k.launch=!!(owns&&next?.f.b&&d2(k.ball,next.ball)>.3)
  k.shot=!!(k.launch&&next.goal)
  k.incoming=!!(owns&&before?.f.b&&d2(before.ball,k.ball)>.3)
  k.aim=k.launch?heading(p,next.ball):k.incoming?heading(p,before.ball):heading(p,k.ball)
  k.arrive=k.incoming?heading(p,before.ball):k.aim
  k.side=k.shot?-1:sin(heading(p,k.ball)-k.aim)<0?-1:1
  k.fix=k.ball.clone()
  if(natural&&owns){
   // A board ball is often drawn metres out in front. Let the controlling
   // foot receive it on the half turn. Preserve the authored centre of the player.
   k.fix.copy(p).addScaledVector(forward(k.aim),k.shot?.47:.40).addScaledVector(forward(k.aim+PI/2),.172*k.side)
   k.fix.y=.11
  }
  if(natural&&k.goal){k.fix.x=Math.sign(k.ball.x)*min(pitch.len/2+1.52,abs(k.ball.x));k.fix.y=.68}
 }
 const segs=[];let now=0
 for(let i=0;i<last;i++){
  const a=keys[i],b=keys[i+1],paths=rows.map((r,j)=>length(a.body[j],b.body[j],a.c[r.id]))
  const travel=max(...paths),dist=length(a.fix,b.fix,a.c.ball)
  const v=dist>30?18.9:dist>18?16:13.8
  const strike=a.shot,still=!a.f.b||!b.f.b||d2(a.ball,b.ball)<.03
  const setup=natural?(a.launch?(i===0?.37:strike?.44:.32):0):0
  const carry=a.player>=0&&a.player===b.player&&!still
  if(carry){a.launch=false;b.incoming=false}
  const flight=still?0:dist/(strike?23.5:v)
  const run=travel<.25?0:max(travel/6.5+.43,sqrt(travel/3.4)*1.24)
  // Limit peak derivative on curved routes, including the acceleration ramp.
  const maxSlope=max(...rows.map((r,j)=>{
   const v=b.body[j].clone().sub(a.body[j]),o=a.c[r.id],bow=V((o?.mx||0)*.4,0,(o?.my||0)*.4)
   return max(v.clone().add(bow).length(),v.sub(bow).length())
  }))
  const dur=natural?Math.ceil(max(setup+flight,run,maxSlope/7.25+.52,still?.9:.67)*50)/50:a.f.dur
  const lead=natural&&!still?max(setup,dur-max(flight,dist/10.5>dur?dur*.82:min(dur-setup,dist/12.6))):0
  const leave=natural?Math.round((!a.launch?0:paths[a.player]>.1?min(.32,lead):lead)*50)/50:0
  const air=still?0:a.c.ball?.air||0
  const lift=air?[0,1.4,3.5,6.8][air]:strike&&natural?.46:0
  a.time=now;a.hit=now+leave
  const s={i,a,b,dur,start:now,end:now+dur,leave,dist,paths,travel,still,lift,carry,flight:dur-leave}
  segs.push(s);now+=dur
 }
 keys[last].time=now;keys[last].hit=now
 const tail=natural&&keys[last].goal?1.24:page.hold
 // Optional coaching scenario. No writes to any of the authored coordinates.
 const anchor=segs.find(s=>s.a.player>=0&&s.b.incoming&&!s.carry&&
   rows[s.a.player].team===rows[s.b.player].team&&!s.b.backpass)
 const candidates=[]
 if(anchor&&natural){
   const {a,b}=anchor,target=b.body[b.player]
   rows.forEach((r,j)=>{
     if(r.keeper||r.team===rows[b.player].team||!a.present[j])return
     if(keys.slice(a.i).some(k=>!k.present[j]||d2(k.body[j],a.body[j])>.05||k.c[r.id]||k.player===j))return
     const dist=d2(a.body[j],target)
     if(dist>2&&dist<28)candidates.push({j,dist,from:a.body[j],end:target.clone().lerp(a.body[j],1.6/dist)})
   })
 }
 recovery=candidates.length&&[.2,1].includes(recovery)?recovery:0
 const runs=recovery?candidates.sort((a,b)=>a.dist-b.dist).slice(0,2).map(c=>({
   ...c,start:anchor.a.hit+recovery,d:(c.dist-1.6)/6.4+.7,r:.33
 })):[]
 function sample(t){
  const seg=segs.find(s=>s.end>t)||segs.at(-1),{a,b,dur,start,leave,lift}=seg
  const u=clamp((t-start)/dur),s=natural?ramp(u,min(.28,.51/dur)):u
  const body=rows.map((r,j)=>arc(a.body[j],b.body[j],a.c[r.id],s))
  if(natural){
   for(const run of runs)if(t>=run.start){
    body[run.j].copy(run.from).lerp(run.end,ramp((t-run.start)/run.d,run.r/run.d))
   }
  }
  let q=clamp((t-start-leave)/(dur-leave))
  if(natural)q+=.11*q*(1-q)
  const ball=arc(a.fix,b.fix,a.c.ball,q)
  if(natural&&seg.carry){
   ball.copy(body[a.player]).addScaledVector(forward(heading(a.body[a.player],b.body[a.player])),.42+.62*sin(PI*u)**2*sin(PI*dur*u*1.65)**2)
   ball.lerp(a.fix,1-ease(u/.15)).lerp(b.fix,ease((u-.85)/.15));ball.y=.11
  }
  ball.y+=4*lift*q*(1-q)
  if(natural&&b.goal&&t>seg.end){
   const f=clamp((t-seg.end)/.67)
   ball.x-=Math.sign(b.ball.x)*.94*(1-(1-f)**2);ball.y=.11+(b.fix.y-.11)*(1-f*f)+.16*sin(PI*clamp((t-seg.end-.67)/.27))
  }
  const frame=u<1?a:b
  if(!a.f.b||!b.f.b)ball.copy(frame.fix)
  return {seg,u,q,t,ball,body,hasBall:!!frame.f.b,present:frame.present}
 }
 // Only the first reachable point of an opposing shot may trigger a save.
 const saves=[]
 if(natural)for(const {a,b,end} of segs){
  if(!b.goal)continue
  const dir=Math.sign(b.ball.x)
  let best=null
  rows.forEach((r,k)=>{
   if(!r.keeper||r.team===rows[a.player].team||!a.present[k]||!b.present[k])return
   if(d2(b.body[k],b.ball)>8||(b.body[k].x-a.ball.x)*dir<=0)return
   let lo=a.hit,hi=end
   for(let j=0;j<18;j++){
     const t=(lo+hi)/2,f=sample(t)
     if((f.ball.x-f.body[k].x)*dir<-.78)lo=t;else hi=t
   }
   const f=sample(hi),side=f.ball.z-f.body[k].z
   if(abs(side)>3.5||f.ball.y>2.6||d2(f.ball,f.body[k])>3.7)return
   if(!best||hi<best.time)best={k,time:hi,dir,side}
  })
  if(best){b.save=best;saves.push(best)}
 }
 const events=rows.map((r,j)=>keys.filter(k=>k.player===j))
 return {rows,keys,last,segs,recovery,runs,anchor,canRecover:candidates.length>0,duration:now+tail,saves,sample,natural,events,page}
}
