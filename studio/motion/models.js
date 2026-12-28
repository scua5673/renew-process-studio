/* Geometry shared by the on-pitch renderer and the motion editor. World units are metres.
   The field profile uses fewer vertices and smaller kit textures for full squads. */
window.PSFootballModels=function(T,renderer,compact){
'use strict';
const kitColors=['#1b54d9','#e02d3d','#f1f4f9','#0b8463','#ffbd16','#18223c','#812ed0'];
const skinColors=['#f8c69d','#d59366','#b56b47','#80432e','#502b20'];
const bootColors=['#f04729','#f4f4f1','#152139','#c6f323','#3cbdff'];
const PI=Math.PI,tau=PI*2,sin=Math.sin,cos=Math.cos,sq=Math.sqrt;
const v3=(...a)=>new T.Vector3(...a);
let randomSeed=32817;
function rand(){randomSeed=(Math.imul(1664525,randomSeed)+1013904223)>>>0;return randomSeed/4294967296}
function canvas(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function texture(c,repeat=false){const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;return t}
const mat=(hex,opts)=>new T.MeshStandardMaterial({color:hex,roughness:.8,...opts}),unlit=(hex,opts)=>new T.MeshBasicMaterial({color:hex,...opts});
function group(host,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);host.add(g);return g}
function mesh(host,geo,m,x=0,y=0,z=0,shade=true){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=shade;host.add(o);return o}
const sphereGeo=new T.SphereGeometry(1,compact?8:14,compact?6:10);
function oval(host,m,x,y,z,w,h,d){const o=mesh(host,sphereGeo,m,x,y,z);o.scale.set(w,h,d);return o}
function loft(host,m,rings,seg=24,style=null){
 if(compact)seg=Math.max(8,Math.ceil(seg/2));
 const xyz=[],uv=[],ind=[],n=rings.length;
 rings.forEach(([y,w,d,z=0,x=0],j)=>{
   for(let i=0;i<=seg;i++){
     const a=(i/seg-.25)*tau,s=sin(a),c=cos(a);
     let p=[x+w*s,y,z+d*c];if(style)p=style(p,s,c,j);
     xyz.push(...p);uv.push(i/seg,(y-rings[0][0])/(rings[n-1][0]-rings[0][0]));
     if(j&&i){const a=(j-1)*(seg+1)+i-1,b=a+seg+1;ind.push(a,a+1,b,b,a+1,b+1)}
   }
 });
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ind);g.computeVertexNormals();
 const nor=g.attributes.normal;
 for(let j=0;j<n;j++){const a=j*(seg+1),b=a+seg,k=v3().fromBufferAttribute(nor,a).add(v3().fromBufferAttribute(nor,b)).normalize();nor.setXYZ(a,k.x,k.y,k.z);nor.setXYZ(b,k.x,k.y,k.z)}
 return mesh(host,g,m)
}
// Combine rigid parts of each limb once, leaving articulation at the joints.
const paint=mat(0xffffff,{vertexColors:true});
function batch(g){
 g.children.filter(k=>k.isGroup).forEach(batch);
 const parts=g.children.filter(k=>k.isMesh&&!k.material.map&&!k.material.transparent);
 if(!parts.length)return;
 const geo=new T.BufferGeometry(),v=[],ns=[],tint=[],ix=[];
 for(const o of parts){
   o.updateMatrix();const nm=new T.Matrix3().getNormalMatrix(o.matrix),src=o.geometry,k=src.attributes,base=v.length/3,pt=v3();
   for(let j=0;j<k.position.count;j++){
     v.push(...pt.fromBufferAttribute(k.position,j).applyMatrix4(o.matrix).toArray());
     ns.push(...pt.fromBufferAttribute(k.normal,j).applyNormalMatrix(nm).toArray());
     tint.push(...o.material.color.toArray());
   }
   if(src.index)for(let j=0;j<src.index.count;j++)ix.push(base+src.index.getX(j));
   else for(let j=0;j<k.position.count;j++)ix.push(base+j);
   g.remove(o);if(src!==sphereGeo)src.dispose()
 }
 for(const [key,vv] of [['position',v],['normal',ns],['color',tint]])geo.setAttribute(key,new T.Float32BufferAttribute(vv,3));
 geo.setIndex(ix);mesh(g,geo,paint)
}
function dispose(o){
 o.removeFromParent();o.traverse(x=>{if(!x.isMesh)return;x.geometry.dispose();if(x.material!==paint){x.material.map?.dispose();x.material.dispose()}})
}
function jersey(cfg,no){
 const c=compact?canvas(256,128):canvas(1024,512),g=c.getContext('2d'),base=(cfg.color||kitColors[cfg.kit]),ink=cfg.kit===2||cfg.kit===4?'#101c34':'#ffffff';
 if(compact)g.scale(.25,.25);
 g.fillStyle=base;g.fillRect(0,0,1024,512);
 for(let x=0;x<1024;x+=16){g.fillStyle=x%32?'#ffffff0d':'#040e3011';g.fillRect(x,0,7,512)}
 for(const x of [0,512,1024]){
   g.fillStyle='#06163866';g.beginPath();g.moveTo(x-57,450);g.lineTo(x-16,0);g.lineTo(x+38,0);g.lineTo(x+68,450);g.fill();
   g.strokeStyle=ink;g.lineWidth=7;g.beginPath();g.moveTo(x+65,455);g.lineTo(x+32,0);g.stroke()
 }
 g.textAlign='center';g.fillStyle=ink;g.font='bold 33px Arial';g.fillText('P R O C E S S',768,115);
 g.save();g.translate(768,379);g.scale(.83,1);g.font='1000 312px Arial';g.fillText(String(no),0,0);g.restore();
 g.font='900 45px Arial';g.fillText('PROCESS',256,218);
 g.font='bold 18px Arial';g.fillText('S T U D I O',256,245);
 g.font='900 81px Arial';g.fillText(String(no),256,345);
 g.fillStyle=ink;g.beginPath();g.moveTo(297,102);g.lineTo(337,102);g.lineTo(334,133);g.lineTo(317,145);g.lineTo(300,133);g.fill();
 g.fillStyle=base;g.font='bold 25px Arial';g.fillText('P',317,128);
 g.strokeStyle=ink;g.lineWidth=8;g.beginPath();g.moveTo(176,123);g.lineTo(193,106);g.lineTo(210,123);g.stroke();
 g.fillStyle='#ffffff25';g.fillRect(0,483,1024,7);
 for(let i=0;i<60;i++){g.fillStyle=i%2?'#ffffff05':'#00000003';g.fillRect(0,i*9,1024,3)}
 return mat(0xffffff,{map:texture(c),roughness:.92})
}
function makeHead(h,cfg){
 const skin=mat(skinColors[cfg.skin]),base=skin.color,lip=mat(base.clone().multiply(new T.Color(.75,.43,.44))),shadow=mat(base.clone().multiplyScalar(.65));
 const dark=mat('#17161c'),hair=mat(cfg.hair===1?'#261c1b':'#19151a'),light=mat(cfg.hair===1?'#382721':'#2a2120'),white=mat('#e4d8c6');
 // Tapered jaw, cheekbones and rounded cranium.
 loft(h,skin,[[-.11,.005,.014,.066],[-.106,.034,.034,.058],[-.089,.058,.065,.026],[-.062,.074,.083,.012],[-.026,.084,.096,0],[.006,.085,.099,0],[.04,.086,.097,-.003],[.075,.077,.087,-.008],[.107,.061,.067,-.009],[.133,.009,.011,-.01]],36,(p,s,c,j)=>{
  if(c>.38&&j<7)p[2]+=(j===5?-.005:.0015)*Math.pow(Math.abs(sin(s*3.6)),2)*c;
  return p;
 });
 for(const s of [-1,1]){
   oval(h,skin,s*.085,-.013,-.003,.013,.025,.014).rotation.z=-s*.19;
   oval(h,shadow,s*.094,-.012,.004,.005,.015,.009);
   const eye=group(h,s*.034,.001,.0878);eye.rotation.y=s*.32;
   oval(eye,white,0,0,.0004,.0144,.005,.0039);
   oval(eye,dark,0,.0005,.0034,.0057,.005,.0025);
   oval(eye,white,-.0012,.002,.0054,.0014,.0014,.0009);
   oval(eye,hair,.001,.005,.002,.016,.0016,.0026).rotation.z=s*.045;
   oval(eye,hair,-.001,.015,.005,.022,.0041,.0038).rotation.z=s*.105;
   oval(eye,shadow,0,-.007,.0002,.013,.0017,.002);
   oval(h,skin,s*.009,-.028,.096,.008,.006,.009);
   oval(h,shadow,s*.0065,-.032,.102,.003,.0017,.002);
 }
 loft(h,skin,[[-.034,.003,.004,.097],[-.027,.012,.013,.101],[-.017,.009,.011,.10],[.014,.006,.007,.093]],12);
 oval(h,lip,0,-.055,.094,.024,.004,.004);oval(h,shadow,0,-.053,.096,.023,.0015,.003);
 oval(h,skin,0,-.080,.086,.029,.016,.008);
 const style=cfg.hair;
 loft(h,hair,[[.014,.088,.103,-.004],[.056,.09,.104,-.006],[.095,.078,.088,-.007],[.124,.052,.068,-.005],[.138,.003,.005,-.005]],32,(p,s,c,j)=>{
   const fringe=c>.52?.042+(c-.52)*.041:.007;
   if(!j){
    p[1]=c<0?.003+c*.056:fringe+.003*sin(s*17);
    if(c<0)p[2]+=.01*c*c;
   }
   if(j>1)p[1]+=style===1?.019:style===2?.008:0;
   return p
 });
 if(style===1){
  for(let j=0;j<12;j++){
    const t=(j-6)*.011;
    const l=oval(h,j%4?hair:light,t,.105-5.6*t*t+.006*sin(j*.6),.022,.031,.039,.088-5.8*t*t);
    l.rotation.z=-.61;l.rotation.x=-.18;l.rotation.y=-.22
  }
  oval(h,hair,-.057,.073,.055,.026,.044,.043).rotation.z=-.64
 }else if(style===2){
  for(let r=0;r<4;r++)for(let j=0;j<15;j++){
   const a=tau*(j+.32*r)/15,s=cos(r*.39),off=sin(j*234+r*113);
   oval(h,(j+r)%4?hair:light,.077*s*sin(a),.061+.075*sin(r*.46)+.006*off,.088*s*cos(a),.031,.031+.006*off,.035)
  }
  oval(h,hair,0,.143,0,.052,.037,.061)
 }else{
  for(let j=0;j<8;j++)oval(h,hair,(j-3.5)*.017,.091,.031,.023,.046,.059)
 }
}
function athlete(i,cfg,no){
 const body= new T.Group(),hip=group(body),torso=group(hip),head=group(torso,0,.688,.022);
 const kit=mat((cfg.color||kitColors[cfg.kit])),navy=mat('#121f37'),white=mat('#f7f8fb'),trim=([2,4].includes(cfg.kit)?navy:white),skin=mat(skinColors[cfg.skin]),sock=cfg.sock?mat(cfg.sock):kit,shorts=cfg.shorts?mat(cfg.shorts):cfg.kit===2?navy:cfg.kit===4?navy:mat('#eef3fa'),sole=mat('#171d29'),boots=mat(bootColors[cfg.boot]),accent=mat('#ffd235');
 const breadth=[.91,1,1.095][cfg.build];
 const buildY=[.98,1,1.025][cfg.build];
 torso.scale.set(breadth,buildY,breadth);
 loft(hip,shorts,[[-.129,.069,.065],[-.095,.142,.11],[-.063,.182,.126],[-.023,.194,.134,0],[.032,.175,.121,0],[.061,.154,.111]],30);
 loft(torso,jersey(cfg,no),[[.015,.15,.112],[.044,.172,.13],[.078,.159,.12],[.115,.154,.115],[.16,.16,.116],[.215,.164,.115],[.32,.185,.119,.005],[.407,.211,.135,.012],[.463,.223,.122,.01],[.508,.225,.105,.005],[.533,.178,.094,0],[.559,.080,.072],[.557,.005,.004]],48,(p,s,c,j)=>{
  if(j<=1){p[0]*=.76;p[2]*=.74}
  else if(j<6){p[2]+=.005*sin(s*17+j*1.8)*c;p[0]+=.004*cos(c*13-j*2)*s}
  return p
 });
 loft(torso,skin,[[.521,.067,.071,.003],[.58,.057,.061,.011],[.665,.058,.066,.013]],20);
 loft(torso,trim,[[.548,.10,.082,0],[.566,.085,.073,.003],[.574,.068,.065,.004]],30,(p,s,c)=>{p[1]-=.041*Math.max(0,c)**3;return p});
 makeHead(head,cfg);
 const legs=[],arms=[];
 for(const s of [-1,1]){
   const upper=group(torso,s*.201,.474,.004),fore=group(upper,0,-.312,0);
   oval(upper,kit,0,-.015,0,.081,.083,.093);
   loft(upper,kit,[[-.163,.069,.076],[-.09,.073,.082],[-.035,.082,.09],[.012,.08,.088],[.06,.048,.057]],18);
   loft(upper,trim,[[-.166,.07,.077],[-.147,.071,.079]],18);
   if(i===0&&s>0)loft(upper,accent,[[-.136,.073,.079],[-.083,.076,.085]],18);
   loft(upper,skin,[[-.33,.032,.034],[-.293,.045,.044],[-.219,.058,.06,.004],[-.167,.059,.061],[-.135,.055,.052]],16);
   oval(fore,skin,0,-.004,0,.045,.04,.046);
   loft(fore,skin,[[-.252,.026,.03],[-.19,.031,.035],[-.078,.046,.048],[-.022,.045,.045],[.008,.04,.043]],16);
   if((i+s+2)%2===0)loft(fore,white,[[-.24,.03,.032],[-.205,.033,.036]],14);
   if(i===3){
     const foam=mat('#fafaf8'),grip=mat('#172342');
     loft(fore,grip,[[-.271,.044,.045],[-.213,.037,.036]],16);
     loft(fore,accent,[[-.244,.045,.046],[-.232,.044,.044]],16);
     oval(fore,foam,0,-.301,.007,.045,.074,.062);
     oval(fore,foam,-s*.031,-.293,.056,.026,.042,.021).rotation.x=-.51;
     oval(fore,grip,s*.04,-.293,.008,.008,.034,.046);
     for(let j=0;j<4;j++)oval(fore,foam,0,-.346,-.036+.027*j,.029,.046-.004*Math.abs(j-2),.016)
   }else{
     oval(fore,skin,0,-.282,.007,.028,.061,.041);
     oval(fore,skin,-s*.015,-.279,.042,.016,.034,.014).rotation.x=-.35
   }
   arms.push({upper,fore,s});
   const thigh=group(hip,.097*s,0,0),shin=group(thigh,0,-.438,0),foot=group(shin,0,-.438,0);
   loft(thigh,skin,[[-.45,.051,.052],[-.404,.059,.064],[-.335,.072,.082,.006],[-.269,.083,.095,.006],[-.145,.092,.098]],20);
   oval(shin,skin,0,0,.008,.056,.06,.065);
   loft(thigh,shorts,[[-.261,.097,.114],[-.19,.099,.12],[-.087,.098,.119],[-.022,.086,.103],[.024,.062,.086]],20);
   loft(thigh,kit,[[-.259,.098,.115],[-.248,.099,.116]],20);
   oval(thigh,kit,s*.096,-.142,.006,.006,.114,.018);
   loft(shin,skin,[[-.158,.055,.061],[-.084,.055,.058],[-.013,.055,.052]],20);
   loft(shin,sock,[[-.448,.037,.041],[-.388,.037,.042],[-.338,.041,.048],[-.24,.053,.062,-.01],[-.156,.061,.074,-.01],[-.082,.056,.06,0]],20);
   loft(shin,trim,[[-.118,.061,.068,-.005],[-.096,.06,.066,-.004]],20);
   loft(shin,trim,[[-.143,.062,.073,-.008],[-.136,.062,.072,-.008]],20);
   oval(foot,boots,0,-.025,.061,.056,.051,.135);
   oval(foot,boots,0,-.007,.008,.053,.058,.076);
   oval(foot,boots,0,-.044,.147,.057,.029,.067);
   oval(foot,sole,0,-.064,.071,.056,.016,.144);
   for(const k of [-1,1]){
     oval(foot,trim,k*.052,-.026,.086,.005,.011,.045).rotation.x=.52;
     for(const z of [-.024,.113,.17])oval(foot,sole,k*.032,-.079,z,.009,.009,.012)
   }
   for(let j=0;j<4;j++)oval(foot,white,0,.015-.005*j,.059+.016*j,.028,.004,.004);
   legs.push({s,thigh,shin,foot})
 }
 batch(body);return {body,hip,torso,head,arms,legs,i}
}

function neutral(p){
 p.body.rotation.set(0,0,0);p.body.position.set(0,0,0);
 p.hip.position.set(0,.964,0);p.hip.rotation.set(0,0,0);
 p.torso.rotation.set(0,0,0);p.head.rotation.set(0,0,0);
 for(const a of p.arms){a.upper.rotation.set(.055,0,.145*a.s);a.fore.rotation.set(-.16,0,-a.s*.04)}
 for(const l of p.legs){l.thigh.rotation.set(0,0,0);l.shin.rotation.set(0,0,0);l.foot.rotation.set(0,l.s*.11,0)}
}
// Standing envelope measured per rig, including the soles and the top of the hairstyle.
function calibrate(p,c){
 neutral(p);const bounds=new T.Box3().setFromObject(p.body,true);
 p.restHeight=bounds.max.y-bounds.min.y;p.sole=bounds.min.y;
 dimensions(p,c)
}
function dimensions(p,c){
 const meters=c.height*.01;
 const scale=meters/p.restHeight;
 // Body mass is a proxy for cross section. Avoid changing leg length, head size or standing height with mass.
 const massRatio=(c.weight/74)*(1.78/meters);
 const width=1.0*Math.exp(.74*Math.tanh(.5*Math.log(massRatio)/.74));
 p.body.scale.set(width,scale,width);
 const h=scale/width/[.91,1,1.095][c.build];
 p.head.scale.set(h,1,h);p.meters=meters;p.width=width;
 p.body.position.y=-p.sole*scale;
}

function create(i,cfg,no){
 const p=athlete(i,cfg,no);
 calibrate(p,cfg);
 return p
}
function plane(host,geo,m,x,y,z){
 const obj=mesh(host,geo,m,x,y,z,false);
 obj.rotation.x=-PI/2;return obj
}
// Closely mown turf. Keep the grain continuous between strips.
function turfTexture(match){
 const c=canvas(1024),g=c.getContext('2d'),d=g.createImageData(1024,1024),p=d.data;
 for(let y=0;y<1024;y++)for(let x=0;x<1024;x++){
   const i=(y*1024+x)*4;
   const band=match?(y<512?.05:-.05):(x<512?.055:-.055);
   const tone=rand() * .4+.76+band+.018*sin(x*.13+sin(y*.03))+.022*sin(y*.032)*cos(x*.024);
   p[i]=(match?98:57)*tone+rand()*(match?8:11);p[i+1]=(match?137:133)*tone;
   p[i+2]=(match?30:68)*tone+rand()*(match?6:7);p[i+3]=255
 }
 g.putImageData(d,0,0);
 for(const tone of ['#c9f28b48','#1c502158','#faf29b22','#082f242b']){
  g.fillStyle=tone;
  for(let i=0;i<32000;i++){const x=rand()*1024,y=rand()*1024;g.fillRect(x,y,rand()*1.5+.3,rand()*4)}
 }
 const map=texture(c,true);map.repeat.set(13,13);map.offset.x=.25;
 if(match){map.repeat.set(11,11);map.offset.y=.019}
 return map
}
function stadium(scene,match=false){
const fieldMat=mat(match?'#eef0ef':'#ffffff',{map:turfTexture(match),roughness:1});
const lawn=mesh(scene,new T.PlaneGeometry(143,143),fieldMat,0,0,0,false);
lawn.rotation.x=-PI/2;lawn.receiveShadow=true;
const stands=match?group(scene):mesh(scene,new T.CylinderGeometry(82,67,21,180,1,true),unlit('#ffffff',{map:stadiumTexture(),side:T.BackSide}),0,10.4,0,false);
const markings=group(scene);
let previous;
function pitch(spec){
 if(spec===previous)return;
 previous=spec;
 markings.traverse(o=>{if(o.geometry){o.geometry.dispose();if(o.material!==paint)o.material.dispose()}});
 markings.clear();
 stands.visible=!spec?.blank;
 if(!spec?.blank)lines(markings,spec)
}
pitch(null);
return {fieldMat,stands,pitch}
}
function lines(scene,spec){
const chalk=mat('#e4f2dd',{transparent:true,opacity:.84,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
function stripe(x,z,w,h){
 const line=plane(scene,new T.PlaneGeometry(w,h),chalk,x,.004,z);line.receiveShadow=true
}
// One world unit = one metre. Pitch displacements use the centre spot as origin.
const pitchSize={length:spec?.len||105,width:spec?.wid||68,centre:spec?.cc||9.15,goal:spec?.goal||7.32,bar:spec?.futsal?2:spec?.len===65?2.15:2.44};
const halfLength=pitchSize.length/2,halfWidth=pitchSize.width/2;
stripe(0,0,pitchSize.width,.105);
const arc=plane(scene,new T.RingGeometry(pitchSize.centre-.105,pitchSize.centre,200),chalk,0,.0045,0);arc.receiveShadow=true;
const netMaterial=new T.LineBasicMaterial({color:0xf9fff5,transparent:true,opacity:.32,depthWrite:false});
for(const s of [-1,1]){
 stripe(s*(halfWidth-.053),0,.106,pitchSize.length);stripe(0,s*(halfLength-.053),pitchSize.width,.106);
 const penalty=spec?.paD||16.5;
 if(spec?.futsal){
   const rad=spec.paR;
   stripe(0,s*(halfLength-rad),3.16,.105);
   for(const j of [-1,1])plane(scene,new T.RingGeometry(rad-.105,rad,48,1,Math.atan2(s,j)-PI/4,PI/2),chalk,j*1.58,.005,s*halfLength);
   plane(scene,new T.CircleGeometry(.105,24),chalk,0,.006,s*(halfLength-spec.pk2))
 }else for(const depth of [penalty,spec?.gaD||5.5]){
   const w=pitchSize.goal+2*depth;
   stripe(0,s*(halfLength-depth),w,.105);
   for(const j of [-1,1])stripe(j*w/2,s*(halfLength-depth/2),.105,depth)
 }
 const mark=s*(halfLength-(spec?.pk||11));
 plane(scene,new T.CircleGeometry(.135,24),chalk,0,.006,mark);
 const spread=Math.acos(Math.min(1,(penalty-(spec?.pk||11))/pitchSize.centre));
 if(!spec?.futsal)plane(scene,new T.RingGeometry(pitchSize.centre-.105,pitchSize.centre,64,1,s*PI/2-spread,2*spread),chalk,0,.0045,mark);
 for(const j of [-1,1])plane(scene,new T.RingGeometry((spec?.corner||1)-.105,spec?.corner||1,32,1,Math.atan2(s,-j)-PI/4,PI/2),chalk,j*halfWidth,.005,s*halfLength);
 const posts=group(scene,0,0,s*halfLength);posts.rotation.y=s===1?0:PI;
 posts.scale.set(pitchSize.goal/7.32,pitchSize.bar/2.44,(spec?.goalD||2)/2);
 const metal=mat('#edf1f5');
 const rod=(a,b,r,material=metal)=>{
  const obj=mesh(posts,new T.CylinderGeometry(r,r,b.distanceTo(a),12),material);
  obj.position.lerpVectors(a,b,.5);
  obj.quaternion.setFromUnitVectors(v3(0,1,0),b.clone().sub(a).normalize())
 };
 const postX=3.66+.058,barHeight=pitchSize.bar+.058;
 rod(v3(-postX-.055,barHeight,0),v3(postX+.055,barHeight,0),.058);
 for(const x of [-postX,postX]){
  rod(v3(x,0,0),v3(x,barHeight,0),.058);
  rod(v3(x,barHeight,0),v3(x,2.42,1.31),.024);
  rod(v3(x,0,1.98),v3(x,2.42,1.31),.024);
  rod(v3(x,0,0),v3(x,0,1.98),.037)
 }
 rod(v3(-3.66,0,1.98),v3(3.66,0,1.98),.037);
 batch(posts);
 const wires=[];
 for(let n=0;n<58;n++){
  const x=-3.66+7.32*n/57;
  wires.push(x,2.44,0,x,2.42,1.31,x,2.42,1.31,x,0,1.98)
 }
 for(let n=0;n<=19;n++){
  const y=2.42*n/19,z=1.98-.67*n/19;
  wires.push(-3.66,y,z,3.66,y,z);
  for(const x of [-3.66,3.66])wires.push(x,y,0,x,y,z)
 }
 for(let n=1;n<12;n++){
  const z=n/12;
  wires.push(-3.66,2.42,z*1.31,3.66,2.42,z*1.31);
  for(const x of [-3.66,3.66])wires.push(x,2.42,z*1.31,x,0,z*1.98)
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(wires,3));
 posts.add(new T.LineSegments(geo,netMaterial))
}
plane(scene,new T.CircleGeometry(.145,24),chalk,0,.005,0);
}
function stadiumTexture(){
 const c=canvas(4096,512),g=c.getContext('2d');
 function rect(x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
 const grad=g.createLinearGradient(0,0,0,512);
 grad.addColorStop(0,'#1a2639');grad.addColorStop(.72,'#33445d');grad.addColorStop(1,'#101d2c');rect(0,0,4096,512,grad);
 for(let i=0;i<16;i++){
   let x=256*i;
   rect(x,0,7,440,'#253443');
   for(let j=0;j<35;j++){
     const y=115+j*8+(j>13?37:0);
     rect(x,y+5,256,3,'#121d2c');rect(x+120,y,16,5,'#7a8898');
     for(let k=1;k<32;k++)if(k<15||k>17){
      const col=['#496685','#304762','#5b7a94','#28394b','#486081','#6486a0'][Math.floor(rand()*6)];
      rect(x+k*8,y-2,6,7,col);
      if(rand()>.83){
        rect(x+k*8+1,y-4,4,5,'#203040');rect(x+k*8,y,6,5,rand()<.16?'#a48c79':'#192637')
      }
     }
   }
   rect(x,230,256,29,'#152333');rect(x,229,256,3,'#95aac0');rect(x,256,256,3,'#577082');
   rect(x+95,375,67,53,'#142330');rect(x+91,374,75,4,'#b1babf');
   rect(x,423,256,8,'#778e9e');
   rect(x,440,256,62,i%2?'#16354b':'#13263d');
   rect(x,438,256,3,'#9cb6c5');rect(x,500,256,4,'#0f1f2c');
   g.textAlign='center';g.fillStyle=i%2?'#9ef2ce':'#eef6ff';g.font='800 19px Arial';
   g.fillText('PROCESS  STUDIO',x+128,477);
   for(let h of [15,25,224,234]){g.fillStyle='#87f1cb';g.beginPath();g.moveTo(x+h,481);g.lineTo(x+h+9,460);g.lineTo(x+h+15,460);g.lineTo(x+h+6,481);g.fill()}
   rect(x,0,256,82,'#182536');rect(x+5,0,243,75,'#263b51');
   for(let k=0;k<8;k++){rect(x+k*32,0,2,82,'#394d61');rect(x,10+k*8,256,1,'#1c3148')}
   rect(x,85,256,5,'#8092a2');
   for(let k=0;k<14;k++)rect(x+23+15*k,96,11,5,'#d3fbff')
 }
 const t=texture(c,true);t.wrapT=T.ClampToEdgeWrapping;t.repeat.set(-4,1);return t
}
function ballTexture(){
 const c=canvas(512,256),g=c.getContext('2d'),img=g.createImageData(512,256),a=img.data;
 const phi=(1+sq(5))/2,N=[];
 for(const u of [-1,1])for(const v of [-phi,phi])N.push(v3(0,u,v).normalize(),v3(v,0,u).normalize(),v3(u,v,0).normalize());
 for(let j=0;j<256;j++)for(let i=0;i<512;i++){
  const theta=PI*j/256,lon=tau*i/512,x=-cos(lon)*sin(theta),y=cos(theta),z=sin(lon)*sin(theta);
  let d=-2,e=-2,f=-2;
  for(const t of N){const v=x*t.x+y*t.y+z*t.z;if(v>d){f=e;e=d;d=v}else if(v>e){f=e;e=v}else if(v>f)f=v}
  const k=(j*512+i)*4,p=d-e,hex=e-f;
  let col=p>.196?[16,26,48]:p>.17?[44,93,175]:hex<.013?[136,151,162]:[255,255,253];
  a.set([...col,255],k)
 }
 g.putImageData(img,0,0);return texture(c)
}
const shadowCanvas=canvas(128),sc=shadowCanvas.getContext('2d'),rad=sc.createRadialGradient(64,64,0,64,64,63);
rad.addColorStop(0,'#000000cf');rad.addColorStop(.48,'#00000070');rad.addColorStop(1,'#00000000');sc.fillStyle=rad;sc.fillRect(0,0,128,128);
const ao=texture(shadowCanvas);

function shadow(scene,w,h){
 return plane(scene,new T.PlaneGeometry(w,h),unlit('#071b12',{transparent:true,depthWrite:false,map:ao}),0,.009,0)
}
function release(){paint.dispose();ao.dispose();sphereGeo.dispose()}
return {create,dimensions,dispose,neutral,stadium,ballTexture,shadow,group,mesh,plane,loft,batch,mat,unlit,release}
};
