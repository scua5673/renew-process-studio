// Ground contact in metres. Transform from boot local coordinates through the
// calibrated skeleton, never through the screen-space label or camera.
window.PSFootPlant=function(G){
 'use strict';
 const V=(x=0,y=0,z=0)=>new G.Vector3(x,y,z)
 const {hypot,abs}=Math,cl=x=>Math.min(1,Math.max(0,x)),soft=x=>cl(x)**2*(3-2*cl(x))
 const up=V(0,1,0)
 function cues(plans){
   const by=new Map()
   function add(t,id,type,side){
     if(id==null)return
     if(!by.has(id))by.set(id,[])
     by.get(id).push({t,type,id,side})
   }
   for(const p of plans){
     const a=p.pass
     if(p.cut||a?.air||p.curves?.acts?.[a?.kicker]==='none')continue
     if(p.carry!=null){
       const d=p.paths.get(p.carry)?.drive
       for(const k of d?.spans||[])if(k.to.speed)add(p.begin+k.to.u*p.duration,p.carry,'tap',d.side)
     }else if(a){
       add(p.begin+p.duration*PSBroadcast.KICK.contact,a.kicker,'strike',a.kp?.foot==='L'?-1:1)
       if(p.paths.get(a.receiver)?.trap)add(p.begin+p.duration,a.receiver,'cushion',a.rp?.foot==='L'?-1:1)
     }
   }
   for(const p of plans)p.contacts=by
   return by
 }
 function correct(r,frame,id){
   const {actor:p}=r,hip=p.hip,scale=p.body.scale,origin=r.root.position
   if(!frame.plan||r.source!=='run'||r.lastTouch?.event?.type==='dive')return
   const heading=V(0,0,1).applyQuaternion(hip.quaternion)
   const yaw=r.yaw+Math.atan2(heading.x,heading.z)
   const base=hip.position.clone().multiply(scale).add(p.body.position).applyAxisAngle(up,r.yaw).add(origin)
   const local=v=>v.clone().sub(base).applyAxisAngle(up,-yaw).divide(scale)
   const world=v=>v.clone().multiply(scale).applyAxisAngle(up,yaw).add(base)
   const stamps=frame.plan.contacts.get(id)||[]
   const t=frame.t
   let near
   for(const c of stamps)if(abs(c.t-t)<.128&&(!near||abs(c.t-t)<abs(near.t-t)))near=c
   const ball=frame.ball?V(frame.ball.x/frame.m,.11,frame.ball.y/frame.m):null
   const targets=[]
   for(const l of p.legs){
     const {thigh,shin,foot,s}=l
     const rot=thigh.quaternion.clone().multiply(shin.quaternion).multiply(foot.quaternion)
     const pos=foot.position.clone().applyQuaternion(shin.quaternion).add(shin.position).applyQuaternion(thigh.quaternion).add(thigh.position)
     const boot=world(pos)
     const offset=(z,y=-.088)=>V(0,y,z).applyQuaternion(rot).multiply(scale).applyAxisAngle(up,yaw)
     const toe=offset(.17),heel=offset(-.024)
     const sole=Math.min(toe.y,heel.y)
     let hit=near&&ball&&near.side===s?soft(1-abs(t-near.t)/(near.type==='tap'?.112:.097)):0
     if(near&&t>near.t&&near.type==='tap')hit*=cl(1-(t-near.t)/.04)
     const loaded=l.anchor!=null
     let lock=0
     const goal=boot.clone()
     if(loaded){
       if(l.pin?.anchor!==l.anchor){
         const tip=boot.clone().add(toe)
         const track=frame.plan.paths.get(id)
         if(Number.isFinite(l.anchor.step)&&track?.path&&track.gait){
           // A foot placed at the rear edge of reach at touchdown cannot stay
           // planted as the hips travel over it. Reserve room for push-off.
           const d=frame.plan.duration,u=frame.plan.progress
           const now=track.path(u),tangent=track.path(Math.min(1,u+.012))
           const speed=hypot(tangent.x-now.x,tangent.y-now.y)/frame.m/(.012*d)
           const end=track.path(Math.min(1,u+.72/(Math.max(.28,speed)*d)))
           const dx=(end.x-now.x)/frame.m,dz=(end.y-now.y)/frame.m
           const reach=.37*Math.min(scale.x,scale.y)
           const root=world(thigh.position).add(toe)
           const fraction=Math.min(.5,reach/Math.max(.001,hypot(dx,dz)))
           const mid=root.clone().add(V(dx*fraction,0,dz*fraction))
           // Retain lateral placement when it fits both reach disks.
           const margin=Math.max(.01,reach-hypot(dx,dz)*fraction)
           const diff=hypot(tip.x-mid.x,tip.z-mid.z)
           if(diff>margin)tip.lerp(mid,1-margin/diff)
         }
         l.pin={anchor:l.anchor,tip,last:t}
       }
       const pin=l.pin
       pin.last=t
       const stop=pin.tip.clone().sub(toe)
       const spread=hypot(stop.x-base.x,stop.z-base.z)
       lock=soft((.72-spread)/.18)*(1-hit)
       goal.lerp(stop,lock);goal.y=boot.y+(Math.max(-sole,0)-boot.y)*lock
     }else if(l.pin&&t-l.pin.last<.067){
       const prev=l.pin.tip.clone().sub(toe)
       const k=soft(1-(t-l.pin.last)/.067)*soft((.58-prev.distanceTo(boot))/.29)*(1-hit)
       goal.x+=(prev.x-goal.x)*k;goal.z+=(prev.z-goal.z)*k
     }else l.pin=null
     // Keep the receiving instep on the inside of a through pass until
     // the ball rolls clear. A nearest-point normal alone reverses direction
     // when the incoming ball travels through an uncorrected shoe.
     if(ball&&hit&&near.type==='cushion'&&t>=near.t-.055&&t<=near.t+.11){
       const normal=origin.clone().sub(ball);normal.y=0
       const dist=normal.length()
       if(dist>.15){
         normal.normalize()
         const a=offset(-.018,-.032).add(goal).sub(ball)
         const b=offset(.156,-.032).add(goal).sub(ball)
         const margin=Math.min(normal.dot(a),normal.dot(b))
         const amount=soft((t-near.t+.055)/.055)*soft((near.t+.11-t)/.038)
         const proximity=soft((.42-Math.min(a.length(),b.length()))/.18)
         goal.addScaledVector(normal,Math.min(.27,Math.max(0,.17-margin))*amount*proximity)
       }
     }
     if(ball&&ball.distanceTo(goal)<(hit?.92:.57)){
       // Boot upper represented by a capsule, front and back in boot space.
       // Translate the ankle radially to the ball's surface. No ball snapping.
       const a=offset(-.018,-.032),ab=offset(.156,-.032).sub(a)
       const center=a.add(goal)
       center.addScaledVector(ab,cl(ball.clone().sub(center).dot(ab)/ab.lengthSq()))
       const ray=center.clone().sub(ball),d=ray.length(),err=.165-d
       if(d>.00001&&(hit||err>0)){
         const k=err>0?Math.max(hit,soft(err/.009)*(1-lock)):hit
         // Limit attraction to a rolling ball while it is still far from the shoe.
         const pull=near?.type==='tap'?.47:Math.max(.03,.18*hit)
         goal.addScaledVector(ray,Math.max(-pull,err)*k/d)
       }
     }
     goal.y=Math.max(goal.y,-sole)
     // Near the ground reproject in the horizontal plane. Simply lifting a
     // clamped sole can put the boot back inside the bottom of the ball.
     if(ball&&lock<.999&&ball.distanceTo(goal)<.5){
       for(let i=0;i<3;i++){
         const a=offset(-.018,-.032).add(goal),b=offset(.156,-.032).add(goal)
         const delta=new G.Line3(a,b).closestPointToPoint(ball,true,V()).sub(ball)
         const release=hit&&near?.type==='tap'?soft((t-near.t)/.012)*soft((near.t+.038-t)/.017):0
         const span=hypot(delta.x,delta.z),r=Math.sqrt(Math.max(0,(.173-.008*hit+.014*release)**2-delta.y**2))
         if(span>=r||span<.0001)break
         goal.x+=delta.x*(r/span-1);goal.z+=delta.z*(r/span-1)
       }
     }
     targets.push({l,goal,rot,lock,hit})
   }
   if(!targets.length)return
   // A short pelvic drop gives the stance leg room without lengthening bones.
   let drop=0
   for(const {l,goal,lock,hit} of targets){
     const v=local(goal).sub(l.thigh.position)
     const room=Math.sqrt(Math.max(0,.865**2-v.x*v.x-v.z*v.z))
     drop=Math.max(drop,Math.min(.083,-v.y-room)*Math.max(lock,hit))
   }
   const prev=r.drop??drop
   drop=r.drop=Math.min(prev+.018,Math.max(prev-.009,drop))
   hip.position.y-=drop;base.y-=drop*scale.y
   for(const {l,goal,rot} of targets){
     const {thigh,shin,foot}=l
     const v=local(goal).sub(thigh.position)
     const spread=Math.atan2(v.x,-v.y),dy=hypot(v.x,v.y)
     const knee=2*Math.acos(Math.min(.998,Math.max(.21,v.length()/.876)))
     thigh.rotation.set(-Math.atan2(v.z,dy)-knee/2,0,spread,'ZXY')
     shin.rotation.set(knee,0,0)
     foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(rot)
   }
 }
 return {correct,cues}
};
