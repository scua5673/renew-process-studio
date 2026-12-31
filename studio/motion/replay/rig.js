const profiles={
 GK:[191,85,2,1.01],LCB:[188,82,2,1.05],RCB:[186,81,2,1.035],
 LB:[176,71,0,1.025],RB:[179,74,1,1.04],DM:[181,77,1,1.065],
 LCM:[182,75,1,1],RCM:[177,70,0,1.02],LW:[175,69,0,1.04],ST:[185,81,2,1.03],RW:[178,72,1,1.035]
}
function profile(r){
 let [height,weight,build,leg]=profiles[r.pos]||profiles.LCM
 const n=r.num+(r.blue?0:5)
 return {kit:r.keeper?r.blue?3:4:r.blue?5:1,color:r.color||(r.keeper?r.blue?'#0092ac':'#f8b512':r.blue?'#112d51':'#ce2134'),
 shorts:r.keeper?r.blue?'#075379':'#ea9314':r.blue?'#e8eefb':'#fafafa',
 sock:r.keeper?r.blue?'#077ca2':'#f8b512':r.blue?'#132d53':'#b8092d',
 hair:[0,1,0,2,0,1,0,1][n%8],skin:[1,2,1,2,3,1,0,2][n%8],boot:[1,1,2,3,0,4][n%6],height:r.height||height+(r.blue?0:n%6-3),weight:r.weight||weight+(r.blue?0:n%4-2),build,leg}
}
const seq=p=>[p.body,p.hip,p.torso,p.head,...p.arms.flatMap(a=>[a.upper,a.fore]),...p.legs.flatMap(l=>[l.thigh,l.shin,l.foot])]
const group=()=>new T.Group(),dummy={body:group(),hip:group(),torso:group(),head:group(),
 arms:[0,1].map(()=>({upper:group(),fore:group()})),legs:[-1,1].map(s=>({s,thigh:group(),shin:group(),foot:group()}))}
const parts=seq(dummy),Y=V(0,1,0),down=V(0,-1,0)
function transfer(p,key,t,w,mirror=false){
 if(w<=0)return
 RotoMotion.solve(dummy,key,t)
 if(key==="kick")dummy.hip.quaternion.premultiply(Q().setFromAxisAngle(Y,-(PI+.19)))
 // Reflection across the sagittal plane also exchanges the limb pairs.
 const swap=[0,1,2,3,6,7,4,5,11,12,13,8,9,10]
 seq(p).forEach((o,i)=>{
   if(!i)return
   const q=parts[mirror?swap[i]:i].quaternion
   o.quaternion.slerp(mirror?Q().set(q.x,-q.y,-q.z,q.w):q,w*(key==='kick'&&i>=8?.52:1))
 })
}
function jointIK(p,i,target,yaw,w,ground=.087){
 if(w<=.0001)return
 const {thigh,shin,foot}=p.legs[i],hip=p.hip
 const toe=foot.getWorldPosition(V()),a=hip.worldToLocal(toe.lerp(target,w)).sub(thigh.position)
 const length=clamp(a.length(),.05,.87594),D=a.normalize()
 const knee=V(0,0,1)
 knee.addScaledVector(D,-D.dot(knee)).normalize()
 const hh=sqrt(.438**2-length*length*.25)
 const u=D.clone().multiplyScalar(length/2).addScaledVector(knee,hh),v=D.clone().multiplyScalar(length/2).addScaledVector(knee,-hh)
 const flat=typeof yaw==="number"?Q().setFromAxisAngle(Y,yaw):yaw,orig=foot.getWorldQuaternion(Q())
 thigh.quaternion.setFromUnitVectors(down,u.normalize())
 shin.quaternion.copy(thigh.quaternion).invert().multiply(Q().setFromUnitVectors(down,v.normalize()))
 foot.quaternion.copy(shin.getWorldQuaternion(Q())).invert().multiply(orig.slerp(flat,w))
}
function touch(p,k,t,root){
 const side=k.side,sg=side<0?0:1
 const move=t-k.hit,window=k.shot?.30:.21
 const support=ease((move+window)/.108)*ease((window-move)/.11)
 const active=ease(1-abs(move)/(move<0?.137:.15))
 const control=k.incoming?ease(1-abs(t-k.time)/.148):0
 const which=max(control,active)
 const yaw=k.aim,footQ=forward(yaw),lat=forward(yaw+PI/2)
 const s=p.body.scale.y
 const plant=k.body[k.player].clone().addScaledVector(lat,-.15*side).addScaledVector(footQ,.045)
 const height=.089*s;plant.y=height
 const aim=k.fix.clone().addScaledVector(footQ,-(.155*p.width+sqrt((.11+.055*p.width)**2-(.11-.056*s)**2)))
 aim.y=height
 if(support>.01){
  const dist=p.legs[1-sg].thigh.getWorldPosition(V()).distanceTo(plant)
  if(dist>.871*s)p.hip.position.y-=min(.047,(dist-.871*s)*1.14/s)*support
 }
 if(support>.01)jointIK(p,1-sg,plant,yaw-.105*side,support)
 if(which>.01)jointIK(p,sg,aim,yaw,which)
}
function prepare(plan,actors){
 const rate=min(50,Math.floor(48000/(plan.duration*actors.length)))
 if(rate<8)throw new RangeError('duration')
 const N=Math.ceil(plan.duration*rate)+1,step=1/rate
 const records=actors.map((p,j)=>{
  const id=plan.rows[j].id,r=plan.rows[j]
  for(const l of p.legs)l.anchor=l.trace=null
  return {actor:p,nodes:seq(p),keeper:r.keeper,root:{position:V()},offset:M.seed(id)*.9,cycle:1,
    poses:new Float32Array(N*62),history:plan.events[j],r}
 })
 let prev=plan.sample(0)
 for(let i=0;i<N;i++){
  const t=i*step,F=plan.sample(t),next=plan.sample(t+step)
  records.forEach((row,j)=>{
   const {actor:p,nodes,history,r}=row,root=F.body[j],from=prev.body[j],to=next.body[j]
   row.root.position.copy(root)
   const speed=d2(from,to)/(step*(i?2:1)),dir=heading(from,to)
   let pace=min(8.95,speed),yaw0=heading(root,F.ball)
   const save=plan.saves.find(s=>s.k===j&&t>=s.time-1&&t<=s.time+1.58)
   const focus=history.find(k=>t>=k.time-.95&&t<=k.hit+.60)
   let event=null,pre=0,side=0
   if(focus){
    const k=focus,rel=t-k.hit
    const open=turn(k.arrive,k.aim,.51)
    yaw0=turn(yaw0,open,ease((t-k.time+.88)/.55))
    yaw0=turn(yaw0,k.aim,ease((rel+.44)/.4))
    pre=k.incoming?ease((t-k.time+.75)/.44)*ease((k.time+.36-t)/.39):0
    side=k.side
    if(k.launch&&abs(rel)<.37)event={type:'strike',angle:k.aim,t:rel,side:k.side,short:!k.shot&&plan.segs[k.i].dist<20,target:k.fix.clone().sub(root)}
    else if(k.incoming&&abs(t-k.time)<.34)event={type:'cushion',angle:open,t:t-k.time,side:k.side,target:k.fix.clone().sub(root)}
   }else if(r.keeper)yaw0=turn(root.x<0?PI/2:-PI/2,yaw0,.68)
   row.cycle+=step*pace/M.stepLength(pace,180)
   for(const l of p.legs)l.shin.rotation.set(0,0,0)
   row.distributing=!!focus&&r.keeper
   let yaw=M.place(row,{dt:step,clock:t,pace,dir:pace>.06?dir:yaw0,bearing:yaw0,range:d2(root,F.ball),event,
    track:{start:row.cycle},opponent:!r.blue,series:plan,mv:{total:1}})
   p.body.rotation.y=yaw;p.body.position.add(root)
   if(plan.natural){
    const phase=(row.offset+row.cycle*1.8/p.meters)*PI*2
    const approach=focus?ease((abs(t-focus.time)-.18)/.26):1
    const run=ease((pace-.68)/4.6)*approach
    // A reaching touch opens one arm. The body then inclines into the next step.
    const push=focus&&focus.incoming?ease((t-focus.time+.04)/.22)*ease((focus.time+.56-t)/.32):0
    const gait=sin(phase)
    const rising=clamp((d2(root,next.body[j])-d2(root,from))*300)
    p.torso.rotation.x+=run*(.079+.042*rising)+.063*push
    p.torso.rotation.z+=.046*side*(pre-push)
    p.head.rotation.x+=.066*pre-.052*run
    for(const a of p.arms){
     const lead=a.s*side<0
     a.upper.rotation.z+=a.s*((lead?.29:.09)*pre+.09*push)
     a.upper.rotation.x+=a.s*(.135*gait*run+side*.22*(pre-push))
     a.fore.rotation.x-=run*(.16+.09*a.s*gait)+.065*pre
    }
    if(r.keeper&&!focus){
      const set=ease((34-d2(F.ball,root))/18)*(save?ease((save.time-.53-t)/.31):1)
      p.torso.rotation.x+=.12*set
      p.head.rotation.x-=.07*set
      for(const a of p.arms){a.upper.rotation.z+=a.s*.14*set;a.fore.rotation.x-=.23*set}
    }
    p.torso.rotation.y+=.104*sin(phase)*run
    p.torso.rotation.z+=.036*cos(phase)*run
    for(const a of p.arms){a.upper.rotation.x+=a.s*run*.125*cos(phase);a.upper.rotation.z+=a.s*(.165*pre+.05*run)}
    p.hip.position.y-=.026*pre
    p.torso.rotation.x+=pre*.064
    p.head.rotation.y+=.31*pre*side+.098*sin(1.98*t+row.offset*14)*(1-run)
    if(focus){
     const k=focus,dt=t-k.hit
     if(k.shot){
      const w=ease((dt+.52)/.32)*ease((.61-dt)/.30)
      transfer(p,'kick',10.96+dt,w)
      p.body.rotation.y=turn(p.body.rotation.y,k.aim-.08,w)
     }
     if(k.launch||k.incoming)touch(p,k,t,root)
    }
    if(save){
      const rel=t-save.time,w=ease((rel+.89)/.41)*ease((1.58-rel)/.53)
      if(w>0){
        const src=11.60+rel,raise=.81*Math.exp(-((rel/.254)**2))
        const mirror=save.side*save.dir>0
        transfer(p,'gk',src,w,mirror)
        const v=dummy.hip.position.clone().multiplyScalar(p.body.scale.y)
        p.body.rotation.y=turn(p.body.rotation.y,-save.dir*PI/2,w)
        p.hip.position.lerp(V(0,(v.y+raise)/p.body.scale.y,0),w)
        p.body.position.x-=save.dir*v.z*w;p.body.position.z+=(mirror?-1:1)*save.dir*v.x*w
        p.body.position.y*=1-w
      }
    }
   }
   if(plan.natural&&!(save&&t>save.time-.49)){
     if(F.hasBall)clearance(p,F.ball,root)
     let floor=0
     for(const leg of p.legs)for(const z of [-.024,.16,.17])floor=min(floor,leg.foot.localToWorld(V(0,-.088,z)).y)
     if(floor<0)p.body.position.y-=floor
   }
   let off=i*62
   for(const v of [p.body.position,p.hip.position]){v.toArray(row.poses,off);off+=3}
   for(const node of nodes){node.quaternion.toArray(row.poses,off);off+=4}
  })
  prev=F
 }
 const q=Q(),v=V()
 function sample(t){
  const u=clamp(t*rate,0,N-1),k=Math.floor(u),d=u-k
  for(const {actor:p,nodes,poses:a} of records){
   let lo=k*62,hi=min(k+1,N-1)*62
   for(const node of [p.body,p.hip]){node.position.fromArray(a,lo).lerp(v.fromArray(a,hi),d);lo+=3;hi+=3}
   for(const node of nodes){node.quaternion.fromArray(a,lo).slerp(q.fromArray(a,hi),d).normalize();lo+=4;hi+=4}
   if(plan.natural){
    let floor=0
    for(const l of p.legs)for(const z of [-.024,.17])floor=min(floor,l.foot.localToWorld(v.set(0,-.088,z)).y)
    if(floor<0)p.body.position.y-=floor
   }
  }
 }
 return {sample,records,N}
}
// Solve residual clipping after blending an open stance, a kick and the previous stride.
function clearance(p,ball,root){
 const nearby=d2(ball,root)<1.46
 for(let i=0;i<2;i++){
  const foot=p.legs[i].foot
  const loc=(y,z)=>foot.localToWorld(V(0,y,z))
  const h=min(loc(-.089,.17).y,loc(-.089,-.024).y)
  if(h>=-.00005&&!nearby)continue
  const delta=V(0,max(0,-h),0)
  if(nearby){
   const tip=new T.Line3(loc(-.032,-.018),loc(-.032,.155)).closestPointToPoint(ball,true,V())
   const radius=.11+.055*p.width
   if(tip.distanceTo(ball)<radius){
     let v=tip.clone().sub(ball);v.y=0
     if(v.length()<.002)v.copy(root).sub(ball).setY(0)
     const step=sqrt(max(0,radius**2-(tip.y+delta.y-ball.y)**2))-v.length()
     if(step>.0003)delta.addScaledVector(v.normalize(),min(.15,step))
   }
  }
  if(delta.length()>.00005){
   const q=foot.getWorldQuaternion(Q()),goal=foot.getWorldPosition(V()).add(delta)
   jointIK(p,i,goal,q,1)
  }
 }
}
