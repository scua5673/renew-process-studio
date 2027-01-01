function buildStage(canvas){
 const gl=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:false,powerPreference:'high-performance'})
 gl.setPixelRatio(1);gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(32,1,.05,410)
 scene.background=new T.Color(0xb7cee4);scene.fog=new T.FogExp2(0xb6d2e2,.0045)
 const lib=PSFootballModels(T,gl,true),host=lib.group(scene)
 const venue=PSMatchVenue(T,lib,host,document)
 const sun=new T.DirectionalLight(0xfff1da,1.82),rim=new T.DirectionalLight(0xd4e1ff,.57)
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-26,right:26,bottom:-26,top:26,near:1,far:115})
 sun.shadow.bias=-.00008;sun.shadow.normalBias=.018;rim.position.set(6,14,-12)
 scene.add(new T.HemisphereLight(0xf3faff,0xc7d4b4,2),sun,sun.target,rim)
 const ball=lib.mesh(scene,new T.SphereGeometry(.11,28,16),lib.mat('#fff',{map:lib.ballTexture(),emissive:0x3c3803})),spot=lib.shadow(scene,.53,.39)
 const actors=[],shadows=[],kits=[]
 const tapes=new Map()
 let plan,tape,clock,mode,focused,angle=0,zoom=1
 function load(index,natural,recovery=0){
  plan=makePlan(BUILD[index],natural,recovery)
  venue.update(plan.page.pitch,'full','PROCESS    /    FOOTBALL','#0b1e3c')
  const code=JSON.stringify(plan.rows.map(r=>[r.team,r.num,r.pos,r.uniform,r.height,r.weight]))
  if(code!==load.code){
   for(const p of actors)lib.dispose(p.body)
   for(const group of shadows)for(const o of group)o.visible=false
   actors.length=kits.length=0
   for(const [i,r] of plan.rows.entries()){
    const kit=profile(r),p=lib.create(r.keeper?3:r.blue?1:2,kit,r.num)
    actors.push(p);kits.push(kit);scene.add(p.body)
    if(!shadows[i])shadows.push([lib.shadow(scene,1.40,.94),lib.shadow(scene,.43,.37),lib.shadow(scene,.43,.37)])
   }
   load.code=code;tapes.clear()
  }
  const key=index+':'+natural+':'+plan.recovery
  if(!tapes.has(key)){
    if(tapes.size>=3)tapes.delete(tapes.keys().next().value)
    tapes.set(key,prepare(plan,actors))
  }
  tape=tapes.get(key);return plan
 }
 const px=v=>{const p=v.clone().project(cam);return [(p.x+1)*canvas.width/2,(1-p.y)*canvas.height/2,p.z]}
 function orient(aim,pitch,az,dist,fov){
   cam.fov=fov
   cam.position.copy(aim).addScaledVector(V(sin(az)*cos(pitch),sin(pitch),cos(az)*cos(pitch)),dist/zoom)
   cam.lookAt(aim)
 }
 // Pick a fixed player when requested. Otherwise the detail camera cuts at mid-pass.
 function owner(f){
  const {a,b}=f.seg
  if(focused>=0&&f.present[focused])return focused
  if(b.save&&f.q>.45)return b.save.k
  if(f.q>=.48&&f.present[b.player])return b.player
  if(f.present[a.player])return a.player
  if(f.present[b.player])return b.player
  return f.body.map((p,j)=>[f.present[j]?d2(p,f.ball):Infinity,j]).sort((a,b)=>a[0]-b[0])[0][1]
 }
 function lens(f){
  scene.fog.density=mode==="all"?.00036:mode==="live"?.0014:mode==="wide"?.00132:.0042
  const ar=cam.aspect=canvas.width/canvas.height,{seg,ball:b,body}=f
  const r=owner(f),who=plan.rows[r],p=actors[r]
  for(const a of actors)a.body.visible=true
  if(mode==='all'){
   const ph=1.272,di=208,h=max(74,116/ar)
   orient(V(0,0,1.9),ph,angle,di,360/PI*Math.atan(h/di/2))
  }else if(mode==='live'){
   // Approximate a fixed elevated gantry panning along the pitch. Smoothed
   // aim and zoom are a pure function of the timeline, including when seeking.
   const target=V(),future=plan.sample(f.t+.75).ball,past=plan.sample(f.t-.65).ball
   for(let i=-10;i<=10;i++)target.addScaledVector(plan.sample(f.t+.16+i*.088).ball,(11-abs(i))/121)
   const transition=ease((d2(past,future)-3)/19)
   const pull=ease((abs(target.x)-28)/24)
   const aim=V(clamp(.968*target.x,-45.5,45.5),.58+.22*b.y,.745*target.z)
   const az=angle-atan2(aim.x*.94,55-aim.z*.84)
   const pitch=clamp(atan2(13.6,hypot(54-aim.z*.7,aim.x*.75)),.166,.316)
   const height=16.25-2.45*pull+transition*3.8
   const distance=max(67,hypot(57-aim.z,aim.x,14))
   orient(aim,pitch,az,distance*max(1,1.70/ar),360/PI*Math.atan(height/(distance*2)))
  }else if(mode==='wide'){
   // Around 30% of the screen width across the circle, shallow sideline sightline.
   // Look slightly ahead, with the same composition after a seek or a reverse step.
   const smooth=V()
   for(let i=-10;i<=10;i++){
     const v=plan.sample(f.t+.14+i*.112).ball
     smooth.addScaledVector(v,(11-abs(i))/121)
   }
   const az=angle-clamp(.0015*smooth.x,-.05,.05)
   const tx=clamp(smooth.x,-34.2,34.2)
   const aim=V(tx,0,smooth.z*.28)
   const z=min(1,abs(smooth.z)/34)
   orient(aim,.303-.009*z,az,108*max(1,1.69/ar),17.6-.42*z+.32*abs(tx)/34)
  }else if(mode==='tactic'){
   let target=V(),spread=0
   for(let i=-8;i<=8;i++){
     const v=plan.sample(f.t+i*.105).ball
     target.addScaledVector(v,(9-abs(i))/81)
     spread=max(spread,d2(v,b))
   }
   target.lerp(b,.32);target.x=clamp(target.x,-44,44);target.z=clamp(target.z,-29,30);target.y=.6
   const range=max(1,1.6/ar)
   orient(target,.489,angle+target.x*.0058,(40+min(9,spread*.34))*range,32)
  }else if(mode==='eye'){
   const eye=p.head.getWorldPosition(V()),dir=p.head.getWorldQuaternion(Q())
   const look=V(0,0,1).applyQuaternion(dir);look.y=0;look.normalize()
   const az=atan2(look.x,look.z)+angle
   cam.position.copy(eye);cam.position.y=max(.54,eye.y+.016);cam.fov=72/zoom
   cam.lookAt(cam.position.clone().add(forward(az)).add(V(0,-.195,0)))
   p.body.visible=false
  }else{
   const center=body[r].clone().setY(.84)
   if(who.keeper&&seg.b.goal){center.z-=1.04;center.y=1.16}
   const near=mode==='study',h=near?(who.keeper?3.35:2.69):4.1
   const az=(who.keeper&&!who.blue?-1.35:near?.4:.44)+angle
   if(!near)center.lerp(b.clone().setY(.82),min(.32,1.2/max(.1,d2(center,b))))
   orient(center,near?.113:.19,az,(near?6.7:8.9)*max(1,1.22/ar),360/PI*Math.atan(h/(near?13.4:17.8)))
  }
  cam.updateProjectionMatrix();cam.updateMatrixWorld();venue.view(cam.position)
 }
 function tick(t){
   const f=plan.sample(t)
   tape.sample(t)
   ball.visible=spot.visible=f.hasBall
   ball.position.copy(f.ball);ball.rotation.set(t*.31,t*1.3,-t*7.2)
   spot.position.set(f.ball.x,.013,f.ball.z);spot.material.opacity=.86/max(1,f.ball.y*2.8)
   return f
 }
 const useDepth=gl.capabilities.isWebGL2
 const screenCam=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const buf=new T.WebGLRenderTarget(1,1,{samples:Math.min(2,gl.capabilities.maxSamples||0)})
 buf.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
 const lightbox=new T.Scene()
 const uniforms={image:{value:buf.texture},depth:{value:buf.depthTexture},focus:{value:6},size:{value:new T.Vector2(1,1)},blur:{value:1.7}}
 lightbox.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
   vertexShader:'varying vec2 p; void main(){ p=uv; gl_Position=vec4(position.xy,0.,1.); }',
   fragmentShader:`uniform sampler2D image,depth;
   uniform vec2 size;
   uniform float focus,blur;
   varying vec2 p;
   void main(){
     float z=texture2D(depth,p).r;
     float dist=(.05*410.)/(410.-z*(410.-.05));
     float coc=clamp((dist-focus-1.0)/6.,0.,1.);
     vec3 rgb=texture2D(image,p).rgb;
     if(coc>.01){
       vec2 v=vec2(1.,0.);vec3 avg=rgb;
       for(int i=1;i<15;i++){
         v=mat2(-.73737,.67549,-.67549,-.73737)*v;
         vec2 q=p+v*sqrt(float(i)/14.)*blur*coc/size;
         avg+=texture2D(image,q).rgb;
       }
       rgb=mix(rgb,avg/15.,smoothstep(.01,.35,coc));
     }
     vec2 d=(p-.5);
     rgb=mix(rgb,rgb*vec3(.55,.64,.72),coc*(focus>35.?.12:.68));rgb*=1.-.53*dot(d,d);
     rgb=rgb*(1.+.035*(1.-coc))-vec3(.0025);
     gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
     #include <colorspace_fragment>
   }`
 })))
 function draw(t,view='live',follow=-1,az=0,z=1){
   mode=view;focused=follow;angle=az;zoom=z
   const f=tick(t);clock=f
   lens(f)
   const center=mode==='live'||mode==='wide'||mode==='tactic'||mode==='all'?f.ball:f.body[owner(f)]
   const lit=mode!=='all'
   sun.castShadow=lit
   sun.position.copy(center).add(V(-29,45,23));sun.target.position.copy(center);sun.target.updateMatrixWorld()
   sun.shadow.camera.updateProjectionMatrix()
   const fr=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
   actors.forEach((p,j)=>{
    const hip=p.hip.getWorldPosition(V())
    const visible=f.present[j]&&fr.intersectsSphere(new T.Sphere(hip,1.6))
    p.body.visible=p.body.visible&&visible
    shadows[j].forEach((o,k)=>{
      o.visible=visible
      if(!visible)return
      const part=k?p.legs[k-1].foot.getWorldPosition(V()):hip
      o.position.set(part.x,.017,part.z)
      o.material.opacity=(k?.78:.42)/max(1,(part.y-(k?.07:.75))*4+1)
    })
    if(visible)p.flex()
   })
   const end=plan.segs.at(-1)
   venue.netImpact(null,0,true)
   if(f.seg.b.goal&&t>end.end-.10)venue.netImpact(V(Math.sign(f.seg.b.fix.x)*(plan.page.pitch.len/2+1.6),f.seg.b.fix.y,f.seg.b.fix.z),max(.01,t-end.end+.1),false)
   if(useDepth&&(mode==='close'||mode==='study'||mode==='live')){
     if(buf.width!==canvas.width||buf.height!==canvas.height)buf.setSize(canvas.width,canvas.height)
     uniforms.size.value.set(canvas.width,canvas.height)
     uniforms.focus.value=cam.position.distanceTo(actors[owner(f)].hip.getWorldPosition(V()))
     uniforms.blur.value=max(3.8,canvas.height*.014)
     if(mode==='live'){
       uniforms.focus.value=cam.position.distanceTo(f.ball)+13
       uniforms.blur.value=max(1.45,canvas.height*.003)
     }
     gl.setRenderTarget(buf);gl.render(scene,cam);gl.setRenderTarget(null)
     gl.render(lightbox,screenCam)
   }else gl.render(scene,cam)
   return f
 }
 function size(w,h){if(canvas.width!==w||canvas.height!==h)gl.setSize(w,h,false)}
 return {gl,scene,cam,actors,kits,load,tick,draw,owner,px,size,get plan(){return plan},get tape(){return tape}}
}
