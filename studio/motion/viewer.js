window.mountMotion=function(T,session){
'use strict';
const root=document.getElementById('ps-four'),q=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s)),id=s=>q('#p-'+s);
const icons={
 people:'<circle cx="9" cy="8" r="3.4"/><path d="M2 20c.5-8 13-8 14 0M16 5q6 3 0 6m2 3q4 1 4 6"/>',
 arrow:'<path d="M3 12h18m-7-7 7 7-7 7"/>',hash:'<path d="M10 3 6 21m12-18-4 18M4 9h17M3 15h17"/>',
 route:'<circle cx="5" cy="18" r="2.6"/><circle cx="18" cy="5" r="2.6"/><path d="M9 18h9a3 3 0 0 0 0-6H6a3.5 3.5 0 0 1 0-7h8" stroke-dasharray="2.5 3.5"/>',
 video:'<rect x="2.5" y="5" width="13" height="14" rx="3"/><path d="M16 10l6-3v10l-6-3Z"/>',
 expand:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',shrink:'<path d="M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',
 focus:'<path d="M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4m0 6v4a2 2 0 0 1-2 2h-4m-6 0H5a2 2 0 0 1-2-2v-4"/><circle cx="12" cy="12" r="3"/>',
 prev:'<path fill="currentColor" d="M18 5 8 12l10 7Z"/><path d="M5 5v14" stroke-width="2.5"/>',
 next:'<path fill="currentColor" d="M6 5l10 7-10 7Z"/><path d="M19 5v14" stroke-width="2.5"/>',
 pause:'<path stroke-width="4" d="M8 5.5v13m8-13v13"/>',play:'<path fill="currentColor" d="M6 4l14 8-14 8z"/>',
 loop:'<path d="M17 2l4 4-4 4m4-4H7a4 4 0 0 0-4 4v1m4 11-4-4 4-4m-4 4h14a4 4 0 0 0 4-4v-1"/>',
 turn:'<path d="m7 6 4 3-4 3M10 9C0 9-1 17 11 17c15 0 14-8 4-8"/><path d="M12 14v6"/>',
 reset:'<path d="M3 5v5h5M3 10a9 9 0 1 1 1.5 7"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.3 1.3m11.4 11.4L19 19M5 19l1.3-1.3M18 6l1.3-1.3"/>',
 moon:'<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/>'
};
function icon(k){return '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">'+icons[k]+'</svg>'}
all('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i));
const kitColors=['#1b54d9','#e02d3d','#f1f4f9','#0b8463','#ffbd16','#18223c','#812ed0'],kits=['로열 블루','레드','화이트','딥그린','옐로','네이비','바이올렛'];
const skinColors=['#f8c69d','#d59366','#b56b47','#80432e','#502b20'],skins=['밝은 베이지','베이지','구릿빛','갈색','짙은 갈색'];
const bootColors=['#f04729','#f4f4f1','#152139','#c6f323','#3cbdff'],boots=['오렌지','화이트','블랙','라임','하늘'];
const num=[7,10,8,6],initial=[
 {kit:0,skin:1,hair:1,build:1,boot:0},{kit:0,skin:3,hair:2,build:2,boot:3},
 {kit:0,skin:0,hair:0,build:0,boot:1},{kit:0,skin:2,hair:0,build:1,boot:4}];
const physical=[[178,73],[188,85],[169,61],[182,78]];
initial.forEach((o,i)=>{[o.height,o.weight]=physical[i]});
initial[3].kit=4;initial[2].kit=1;
const presets=[[22,0,1],[77,0,1],[6,0,1],[14,0,1],[89,-90,1]];
const defaults={tab:0,player:0,view:0,elev:22,orbit:0,magnify:1,guide:true,tags:true,loop:true,sequence:0,pace:2,loft:0,reverse:false,touch:0,foot:0,lighting:0,rate:1};
Object.assign(defaults,{tab:1,player:3,elev:11,orbit:0,mirror:0,advance:0,rate:.75,reaction:0});
const state={...defaults,angleIndex:0},looks=initial.map(x=>({...x})),look=()=>looks[state.player];
let startClip='diveHigh';

let comparing=false;
const PI=Math.PI,tau=PI*2,R=PI/180,sin=Math.sin,cos=Math.cos,sq=Math.sqrt;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,mod=(n,l)=>((n%l)+l)%l;
const smooth=t=>clamp(t)**2*(3-2*clamp(t)),ease=(a,b,v)=>smooth((v-a)/(b-a)),wrap=a=>mod(a+PI,tau)-PI,turn=(a,b,t)=>a+wrap(b-a)*t;
const v3=(...a)=>new T.Vector3(...a),color=s=>new T.Color(s);
let randomSeed=32817;
function rand(){randomSeed=(Math.imul(1664525,randomSeed)+1013904223)>>>0;return randomSeed/4294967296}
const field=q('.p-field'),pitch=id('pitch'),bust=id('bust');
let W=0,H=0,pixel=1,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,phase=.046,dirty=true,portraitDirty=true,bustYaw=-.35;
function usingSaved(x){
  if(!x||!x.choices)return;
  if(typeof x.clip==='string')startClip=x.clip;
  for(const k of Object.keys(defaults)){
    const v=x.choices[k];
    if(typeof defaults[k]==='boolean'&&typeof v==='boolean')state[k]=v;
    const range={tab:[0,2],player:[0,3],view:[0,4],elev:[4,89],orbit:[-180,180],magnify:[.7,2.4],pace:[0,3],rate:[.25,2],reaction:[0,6]}[k]||[0,1];
    if(typeof defaults[k]==='number'&&Number.isFinite(v)&&v>=range[0]&&v<=range[1]&&(['rate','magnify'].includes(k)||Number.isInteger(v)))state[k]=v;
  }
  looks.forEach((o,i)=>{for(const k in o){
    const n=x.looks?.[i]?.[k];if(!Number.isFinite(n))continue;
    if(k==='height'&&n>=80&&n<=240||k==='weight'&&n>=10&&n<=220)o[k]=n;
    else if(Number.isInteger(n)&&n>=0&&n<({kit:7,hair:3,skin:5,build:3,boot:5})[k])o[k]=n
  }});
}

const {byId,groups,clips,blank}=window.PSMotionEngine;
startClip=session.clip;
const anchor=byId(startClip);
const tracks=new Map([[anchor.id,session.tracks]]);
usingSaved({choices:session.choices,looks:session.looks});
session.looks.forEach((look,i)=>{if(look.color)looks[i].color=look.color});
state.player=anchor.owner;
state.elev=anchor.kind==='save'?11:16;
for(let i=0;i<4;i++)num[i]=session.numbers[i];
function remember(){dirty=true}
let renderer;
try{renderer=new T.WebGLRenderer({canvas:pitch,antialias:true,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})}catch{ id('error').hidden=false;return }
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.setPixelRatio(1);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,1,.2,520);
const studioScene=new T.Scene(),studioCam=new T.PerspectiveCamera(25,1,.1,12);
const hemi=new T.HemisphereLight(0xeaf5ff,0xe7d9bd,1.83);
scene.add(hemi);
const sun=new T.DirectionalLight(0xfff2dd,2.17);
sun.position.set(-7,10,5.5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-8,right:8,top:7,bottom:-7,near:.2,far:32});sun.shadow.camera.updateProjectionMatrix();
sun.shadow.bias=-.00035;sun.shadow.normalBias=.009;scene.add(sun);
const glow=new T.DirectionalLight(0xc9deff,1);glow.position.set(3,5,-6);scene.add(glow);
studioScene.add(new T.HemisphereLight(0xfffaff,0xffddc3,1.45));
for(const [c,b,x,y,z] of [[0xfff3e1,2.2,-3,5,4],[0xb7dcff,2.55,3,3,-4],[0xd8e6ff,.65,2,1,3]]){
 const l=new T.DirectionalLight(c,b);l.position.set(x,y,z);studioScene.add(l)
}
function canvas(w,h=w){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function texture(c,repeat=false){const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;return t}
const mat=(hex,opts)=>new T.MeshStandardMaterial({color:hex,roughness:.8,...opts}),unlit=(hex,opts)=>new T.MeshBasicMaterial({color:hex,...opts});
function group(host,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);host.add(g);return g}
function mesh(host,geo,m,x=0,y=0,z=0,shade=true){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=shade;host.add(o);return o}
const sphereGeo=new T.SphereGeometry(1,14,10);
function oval(host,m,x,y,z,w,h,d){const o=mesh(host,sphereGeo,m,x,y,z);o.scale.set(w,h,d);return o}
function loft(host,m,rings,seg=24,style=null){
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
 const c=canvas(1024,512),g=c.getContext('2d'),base=(cfg.color||kitColors[cfg.kit]),ink=cfg.kit===2||cfg.kit===4?'#101c34':'#ffffff';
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
function athlete(i){
 const cfg=looks[i],no=num[i],body= new T.Group(),hip=group(body),torso=group(hip),head=group(torso,0,.688,.022);
 const kit=mat((cfg.color||kitColors[cfg.kit])),navy=mat('#121f37'),white=mat('#f7f8fb'),trim=([2,4].includes(cfg.kit)?navy:white),skin=mat(skinColors[cfg.skin]),shorts=cfg.kit===2?navy:cfg.kit===4?navy:mat('#eef3fa'),sole=mat('#171d29'),boots=mat(bootColors[cfg.boot]),accent=mat('#ffd235');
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
   loft(shin,kit,[[-.448,.037,.041],[-.388,.037,.042],[-.338,.041,.048],[-.24,.053,.062,-.01],[-.156,.061,.074,-.01],[-.082,.056,.06,0]],20);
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
const players=[];
function neutral(p){
 p.body.rotation.set(0,0,0);p.body.position.set(0,0,0);
 p.hip.position.set(0,.964,0);p.hip.rotation.set(0,0,0);
 p.torso.rotation.set(0,0,0);p.head.rotation.set(0,0,0);
 for(const a of p.arms){a.upper.rotation.set(.055,0,.145*a.s);a.fore.rotation.set(-.16,0,-a.s*.04)}
 for(const l of p.legs){l.thigh.rotation.set(0,0,0);l.shin.rotation.set(0,0,0);l.foot.rotation.set(0,l.s*.11,0)}
}
// Standing envelope measured per rig, including the soles and the top of the hairstyle.
function calibrate(p){
 neutral(p);const bounds=new T.Box3().setFromObject(p.body,true);
 p.restHeight=bounds.max.y-bounds.min.y;p.sole=bounds.min.y;
 dimensions(p)
}
function dimensions(p){
 const c=looks[p.i],meters=c.height*.01;
 const scale=meters/p.restHeight;
 // Body mass is a proxy for cross section. Avoid changing leg length, head size or standing height with mass.
 const massRatio=(c.weight/74)*(1.78/meters);
 const width=1.0*Math.exp(.74*Math.tanh(.5*Math.log(massRatio)/.74));
 p.body.scale.set(width,scale,width);
 const h=scale/width/[.91,1,1.095][c.build];
 p.head.scale.set(h,1,h);p.meters=meters;p.width=width;
 p.body.position.y=-p.sole*scale;
 dirty=portraitDirty=true
}
function rebuild(i){
 const r=players[i];if(r)dispose(r.body);
 players[i]=athlete(i);calibrate(players[i]);scene.add(players[i].body);dirty=portraitDirty=true
}
for(let i=0;i<4;i++)rebuild(i);
const bctx=bust.getContext('2d');
function portrait(){
 if(state.tab!==0||root.classList.contains('wide'))return;
 const p=players[state.player],a=bust.clientWidth/bust.clientHeight;
 if(!isFinite(a)||a<=0)return;
 const h=Math.floor(Math.min(pitch.height,pitch.width/a,405)),w=Math.floor(h*a);
 const x=0,y=0;
 renderer.setViewport(x,y,w,h);
 renderer.setScissor(x,y,w,h);renderer.setScissorTest(true);
 const scale=p.body.scale.y,dist=Math.max(1.78*scale,.91*p.width/a/.4434);
 studioCam.aspect=a;studioCam.position.set(0,1.55*scale,dist);
 studioCam.lookAt(0,1.488*scale,0);studioCam.updateProjectionMatrix();
 studioScene.add(p.body);p.body.position.set(.038,0,0);p.body.rotation.set(0,bustYaw,0);
 p.hip.position.set(0,.924,0);p.hip.rotation.set(0,0,0);p.torso.rotation.set(0,0,0);p.head.rotation.set(.035,.18,-.035);
 for(const a of p.arms){a.upper.rotation.set(.08,0,.155*a.s);a.fore.rotation.x=-.16}
 renderer.setClearColor(0,0);renderer.render(studioScene,studioCam);
 bust.width=w;bust.height=h;bctx.drawImage(pitch,0,pitch.height-h,w,h,0,0,w,h);
 scene.add(p.body);renderer.setScissorTest(false);renderer.setViewport(0,0,pitch.width,pitch.height);
 q('.p-portrait').style.setProperty('--p-glow',kitColors[look().kit]+'aa')
}
// Closely mown turf. Keep the grain continuous between strips.
function turfTexture(){
 const c=canvas(1024),g=c.getContext('2d'),d=g.createImageData(1024,1024),p=d.data;
 for(let y=0;y<1024;y++)for(let x=0;x<1024;x++){
   const i=(y*1024+x)*4;
   const tone=rand() * .4+.76+(x<512?.055:-.055)+.018*sin(x*.13+sin(y*.03))+.022*sin(y*.032)*cos(x*.024);
   p[i]=57*tone+rand()*11;p[i+1]=133*tone;p[i+2]=68*tone+rand()*7;p[i+3]=255
 }
 g.putImageData(d,0,0);
 for(const tone of ['#c9f28b48','#1c502158','#faf29b22','#082f242b']){
  g.fillStyle=tone;
  for(let i=0;i<32000;i++){const x=rand()*1024,y=rand()*1024;g.fillRect(x,y,rand()*1.5+.3,rand()*4)}
 }
 const map=texture(c,true);map.repeat.set(13,13);map.offset.x=.25;return map
}
const fieldMat=mat('#ffffff',{map:turfTexture(),roughness:1});
const lawn=mesh(scene,new T.PlaneGeometry(143,143),fieldMat,0,0,0,false);
lawn.rotation.x=-PI/2;lawn.receiveShadow=true;
const chalk=mat('#e4f2dd',{transparent:true,opacity:.84,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
function plane(host,geo,m,x,y,z){
 const obj=mesh(host,geo,m,x,y,z,false);
 obj.rotation.x=-PI/2;return obj
}
function stripe(x,z,w,h){
 const line=plane(scene,new T.PlaneGeometry(w,h),chalk,x,.004,z);line.receiveShadow=true
}
// One world unit = one metre. Pitch displacements use the centre spot as origin.
const pitchSize={length:105,width:68,centre:9.15,goal:7.32,bar:2.44};
const halfLength=pitchSize.length/2,halfWidth=pitchSize.width/2;
stripe(0,0,pitchSize.width,.105);
const arc=plane(scene,new T.RingGeometry(9.045,pitchSize.centre,200),chalk,0,.0045,0);arc.receiveShadow=true;
const netMaterial=new T.LineBasicMaterial({color:0xf9fff5,transparent:true,opacity:.32,depthWrite:false});
for(const s of [-1,1]){
 stripe(s*(halfWidth-.053),0,.106,pitchSize.length);stripe(0,s*(halfLength-.053),pitchSize.width,.106);
 for(const depth of [16.5,5.5]){
   const w=pitchSize.goal+2*depth;
   stripe(0,s*(halfLength-depth),w,.105);
   for(const j of [-1,1])stripe(j*w/2,s*(halfLength-depth/2),.105,depth)
 }
 const mark=s*(halfLength-11);
 plane(scene,new T.CircleGeometry(.135,24),chalk,0,.006,mark);
 const spread=Math.acos(5.5/pitchSize.centre);
 plane(scene,new T.RingGeometry(9.045,pitchSize.centre,64,1,s*PI/2-spread,2*spread),chalk,0,.0045,mark);
 for(const j of [-1,1])plane(scene,new T.RingGeometry(.895,1,32,1,Math.atan2(s,-j)-PI/4,PI/2),chalk,j*halfWidth,.005,s*halfLength);
 const posts=group(scene,0,0,s*halfLength);posts.rotation.y=s===1?0:PI;
 const metal=mat('#edf1f5');
 const rod=(a,b,r,material=metal)=>{
  const obj=mesh(posts,new T.CylinderGeometry(r,r,b.distanceTo(a),12),material);
  obj.position.lerpVectors(a,b,.5);
  obj.quaternion.setFromUnitVectors(v3(0,1,0),b.clone().sub(a).normalize())
 };
 const postX=pitchSize.goal/2+.058,barHeight=pitchSize.bar+.058;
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
// Low training markers at the four corners of the exercise.
const markerSet=group(scene);
for(const x of [-4.95,4.95])for(const z of [-3.7,3.7]){
 const m=group(markerSet,x,0,z);
 loft(m,mat('#ff6622'),[[.003,.151,.151],[.021,.145,.145],[.046,.083,.083],[.088,.045,.045],[.088,.03,.03],[.035,.02,.02]],24);
 loft(m,mat('#fff1d2'),[[.049,.082,.082],[.064,.069,.069]],24)
}
batch(markerSet);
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
const stands=mesh(scene,new T.CylinderGeometry(82,67,21,180,1,true),unlit('#ffffff',{map:stadiumTexture(),side:T.BackSide}),0,10.4,0,false);
scene.fog=new T.FogExp2(0xc4d9e4,.007);
function light(){
 const night=!!state.lighting;
 scene.background=color(night?'#091327':'#b2d6f0');scene.fog.color.set(night?'#10253e':'#d6e6eb');
 hemi.intensity=night?1.08:1.83;sun.intensity=night?1.68:2.33;
 sun.color.set(night?'#d3e6ff':'#fff1dd');glow.intensity=night?2.45:1.05;
 fieldMat.color.set(night?'#78a7ce':'#ffffff');
 stands.material.color.set(night?'#617299':'#ffffff')
}
light();
// A stitched truncated icosahedron projected onto one continuous rolling sphere.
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
const radius=.69/tau,ball=mesh(scene,new T.SphereGeometry(radius,36,24),mat('#ffffff',{map:ballTexture(),roughness:.54}));
const shadowCanvas=canvas(128),sc=shadowCanvas.getContext('2d'),rad=sc.createRadialGradient(64,64,0,64,64,63);
rad.addColorStop(0,'#000000cf');rad.addColorStop(.48,'#00000070');rad.addColorStop(1,'#00000000');sc.fillStyle=rad;sc.fillRect(0,0,128,128);
const ao=texture(shadowCanvas);
function shadow(w,h){return plane(scene,new T.PlaneGeometry(w,h),unlit('#071b12',{transparent:true,depthWrite:false,map:ao}),0,.009,0)}
const shadows=players.map(()=>shadow(1.07,.78)),ballShadow=shadow(.45,.38);
const selected=group(scene);
plane(selected,new T.RingGeometry(.475,.507,72),unlit('#c5ff7e'),0,.016,0);
plane(selected,new T.CircleGeometry(.475,72),unlit('#a2ef60',{opacity:.15,transparent:true,depthWrite:false}),0,.017,0);
const pathGuide=group(scene),pathMat=unlit('#f7ffe6',{transparent:true,opacity:.85,depthWrite:false}),dashes=[];
for(let i=0;i<34;i++)dashes.push(plane(pathGuide,new T.PlaneGeometry(.034,.17),pathMat,0,.022,0));
for(let s of [-1,1]){
 const o=plane(pathGuide,new T.PlaneGeometry(.043,.26),pathMat,s*.065,.023,0);
 o.rotation.order='YXZ';o.rotation.y=-s*.55;o.name='tip'
}
function route(a,b){
 pathGuide.visible=state.guide;
 if(!state.guide)return;
 pathGuide.position.set(a.x,0,a.z);pathGuide.rotation.y=angle(a,b);
 const len=a.distanceTo(b)-.48;
 dashes.forEach((o,i)=>{o.position.z=i*.325+.35;o.visible=o.position.z<len-.25});
 for(const o of pathGuide.children)if(o.name==='tip')o.position.z=len-.1
}
const pins=num.map((n,i)=>{
 const el=document.createElement('button');el.type='button';el.className='p-pin';el.textContent=n;
 el.setAttribute('aria-label',n+'번 선수 선택');el.dataset.pin=i;
 field.insertBefore(el,q('.p-onfield'));return el
});
function project(v){
 const p=v.clone().project(camera);return [(p.x+1)*W/2,(1-p.y)*H/2,p.z]
}
const focus=v3(),eye=v3();
let animateCam=0;
function cameraFrame(dt){
 const ar=W/H,tilt=state.elev*R,tracking=state.view===3,full=state.view===4;
 scene.fog.density=full?.0006:.007;
 const focusPlayer=players[state.player],p=part(focusPlayer,focusPlayer.hip);
 let a=state.orbit*R;
 const aim=v3(0,.88,0);
 const frameRadius=Math.max((6.26+(W<530?.45:0))/ar,3.43+2.39*sin(tilt)+1.0*Math.abs(sin(a))*sin(tilt));
 let distance=frameRadius/Math.tan(camera.fov*.5*R);
 if(full){
   aim.y=0;
   distance=Math.max(34.5/(1-131/H),59/ar)/Math.tan(camera.fov*.5*R)
 }else if(tracking){
  const [x,z]=home[state.player];a+=drill()?Math.atan2(x,z):state.player===3?.32:-.64;
  aim.set(p.x-.45*sin(a),Math.max(.68,p.y),p.z-.45*cos(a));
  distance=5.43*Math.max(.8,focusPlayer.body.scale.y)
 }else if(!drill()){
   aim.copy(camInfo.center);a+=camInfo.azimuth;
   const h=Math.max(camInfo.width/ar,2.74+(camInfo.depth+.85)*sin(tilt));
   distance=h/Math.tan(camera.fov*.5*R)+.94
   if(state.view===0){
    const d=ball.position.clone().sub(aim),f=d.x*sin(a)+d.z*cos(a);
    const x=d.x*cos(a)-d.z*sin(a),y=d.y*cos(tilt)-f*sin(tilt);
    const safe=f*cos(tilt)+d.y*sin(tilt)+Math.max(Math.abs(x)/ar/.91,Math.abs(y)/.76)/Math.tan(camera.fov*.5*R);
    distance=Math.max(distance,safe)
   }
 }
 distance/=state.magnify;
 const loc=v3(sin(a)*cos(tilt),sin(tilt),cos(a)).multiplyScalar(distance).add(aim);
 if(animateCam){
   const t=1-Math.exp(-14*dt);
   eye.lerp(loc,t);focus.lerp(aim,t);animateCam=Math.max(0,animateCam-dt)
 }else {eye.copy(loc);focus.copy(aim)}
 camera.position.copy(eye);camera.lookAt(focus);camera.updateMatrixWorld();
 const heads=players.map(p=>project(p.head.localToWorld(v3(0,.18,0))));
 const placed=[project(ball.position)];
 for(const p of [focusPlayer,...players.filter(p=>p!==focusPlayer)]){
  const pin=pins[p.i],[x,y,z]=heads[p.i],ty=y-18-9*sin(tilt)-(p.i===3&&!drill()?16:0);
  pin.hidden=!state.tags||full||z>1||z<0||x<13||x>W-13||ty<13||ty>H-13;
  if(pin.hidden)continue;
  let tx=x;
  for(const sign of [0,-1,1,-2,2]){
   const candidate=x+sign*30;
   if(candidate<14||candidate>W-14)continue;
   if(placed.some(([sx,sy])=>Math.hypot(sx-candidate,sy-ty)<28))continue;
   if(heads.some(([hx,hy,hz],j)=>j!==p.i&&hz<1&&ty>hy-14&&ty<hy+52&&Math.abs(hx-candidate)<26))continue;
   tx=candidate;break
  }
  placed.push([tx,ty]);
  pin.style.transform='translate3d('+Math.round(tx-13)+'px,'+Math.round(ty-13)+'px,0)'
 }
}
function pickAt(x,y){
 const box=pitch.getBoundingClientRect();x-=box.left;y-=box.top;
 let best=Infinity,n=-1;
 for(const p of players){
  const foot=project(part(p,p.legs[0].foot)),head=project(part(p,p.head));
  if(foot[2]>1)continue;
  const segment=v3(head[0]-foot[0],head[1]-foot[1],0),rel=v3(x-foot[0],y-foot[1],0),t=clamp(rel.dot(segment)/(segment.lengthSq()||1));
  const d=rel.distanceTo(segment.clone().multiplyScalar(t));
  if(d<Math.max(17,segment.length()*.21)&&d<best){n=p.i;best=d}
 }
 if(n!==-1){choose(n);if(editing){actor=n;joint=0;initEditor()}}
}
const rulerCam=new T.OrthographicCamera(-3,3,2.5,-.4,.1,24);
const rules=[],labels=[];
for(let n=0;n<=24;n++){
 const mark=document.createElement('div');mark.className='p-rule'+(n%5===0?' p-major':'');
 if(n%5===0)mark.innerHTML='<span>'+n*10+'</span>';
 id('measure').append(mark);rules.push(mark)
}
num.forEach((n,i)=>{
 const b=document.createElement('button');b.type='button';b.dataset.pin=i;
 b.innerHTML='<b>'+n+'번</b><span></span><small></small>';b.setAttribute('aria-label',n+'번 신체 정보');
 id('caption').append(b);labels.push(b)
});
function setCompare(on){
 comparing=on;
 root.classList.toggle('comparing',on);
 for(const o of [id('caption'),id('measure'),id('comptitle'),q('.p-comparebar')])o.hidden=!on;
 id('compare').setAttribute('aria-pressed',on);q('#p-compare span').textContent=on?'비교 닫기':'나란히 비교';
 id('pitch').setAttribute('aria-label',on?'동일한 축척에서 비교하는 네 선수와 축구공':'필드 선수와 골키퍼 동작. 선수 선택, 카메라 회전과 확대 가능');
 if(on)animateCam=0;
 dirty=portraitDirty=true
}
function compareFrame(){
 const sm=W<530,under=sm?68:62,above=sm?41:50;
 const unit=Math.min((H-under-above)/2.43,(W-44)/4.12);
 const baseY=(H-under+above+2.4*unit)/2;
 const gap=Math.min((W-40)*.25,1.47*unit);
 Object.assign(rulerCam,{left:-W/(2*unit),right:W/(2*unit),top:baseY/unit,bottom:(baseY-H)/unit});
 rulerCam.position.set(0,0,6);rulerCam.lookAt(0,0,0);rulerCam.updateProjectionMatrix();
 for(const [n,mark] of rules.entries())mark.style.top=(baseY-n*unit*.1)+'px';
 players.forEach((p,i)=>{
  neutral(p);
  const x=(i-1.5)*gap+17;
  p.body.position.set(x/unit,-p.sole*p.body.scale.y,0);p.body.rotation.y=state.angleIndex*PI/2;
  studioScene.add(p.body);
  const b=labels[i];b.style.left=(W/2+x)+'px';b.style.top=(baseY+7)+'px';
  b.style.setProperty('--player-h',(unit*p.meters+12)+'px');
  b.setAttribute('aria-pressed',i===state.player);
  b.querySelector('span').textContent=looks[i].height+' cm';
  b.querySelector('small').textContent=looks[i].weight+' kg'
 });
 studioScene.add(ball);ball.position.set((17-gap)/unit,radius,.52);
 renderer.setClearColor(0,0);renderer.render(studioScene,rulerCam);
 scene.add(ball);for(const p of players)scene.add(p.body)
}
function loadInputs(){
 id('id-label').textContent=num[state.player]+'번 신체 정보';id('origin').textContent=session.origin(state.player,look());
 for(const k of ['height','weight']){
   const input=id(k);
   if(input.valueAsNumber!==look()[k])input.value=look()[k];
   input.removeAttribute('aria-invalid')
 }
}
for(const k of ['height','weight']){
 const el=id(k);
 function update(commit){
   if(!Number.isFinite(el.valueAsNumber)||!el.validity.valid){
     if(commit){
       el.value=look()[k];el.removeAttribute('aria-invalid');
       toast(k==='height'?'키는 80~240 cm, 소수 첫째 자리까지 입력하세요':'몸무게는 10~220 kg, 소수 첫째 자리까지 입력하세요')
     }else el.setAttribute('aria-invalid','true');
     return
   }
   el.removeAttribute('aria-invalid');look()[k]=el.valueAsNumber;dimensions(players[state.player]);
   id('origin').textContent=session.origin(state.player,look());
   if(commit)remember()
 }
 el.addEventListener('input',()=>update(false));
 el.addEventListener('blur',()=>update(true));
 el.addEventListener('keydown',e=>{if(e.key==='Enter')el.blur()});
 el.addEventListener('focus',()=>el.select())
}

const engine=window.PSMotionEngine.create(T,{players,state,ball,tracks,id,num,neutral,shadows,ballShadow,selected,route,pathGuide});
const {home,camInfo,part,interpolateKeys}=engine;
const angle=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const seconds=()=>state.touch?1.15:2;
let active=byId(startClip)||byId('diveHigh'),editing=false;
const drill=()=>active.kind==='drill';
const duration=()=>drill()?seconds()*8:active.duration;
const msTime=()=>phase/8*duration();
const match=(...ids)=>ids.includes(active.id);
const reactions=['','basket','diveLow','diveMid','diveHigh','parry','tip'];
const canReact=()=>['air','shot'].includes(active.kind)&&active.id!=='clear';
const paired=()=>canReact()&&state.reaction!==0;
const shotDuration=()=>match('free')?1.07:match('clear')?1.78:match('chip')?1.19:match('penalty')?.52:.62;


function syncActors(){
 const swapped=session.assign(active,looks,num);
 if(swapped)for(let i=0;i<4;i++)rebuild(i);
 for(let i=0;i<4;i++){
  const label=num[i]+'번';
  pins[i].textContent=i===3?'GK':num[i];
  pins[i].setAttribute('aria-label',label+' 선수 선택');
  const btn=id('pick').children[i];
  btn.setAttribute('aria-label',label+' 선수');
  btn.querySelector('text').textContent=num[i];
  id('track').children[i].textContent=label;
  labels[i].querySelector('b').textContent=label;
  labels[i].setAttribute('aria-label',label+' 신체 정보')
 }
 refresh()
}
function sceneFrame(){
 markerSet.visible=drill();pathGuide.visible=state.guide;
 engine.step(active,phase/8);
 if(drill())scene.fog.density=.007;
 else id('action').textContent=active.name;
 const pos=camInfo.center;
 sun.target.position.set(pos.x,0,pos.z);sun.position.set(pos.x-7,10,pos.z+5.5);sun.target.updateMatrixWorld();
 updateStages()
}
const parts=['위치','몸 방향','골반','상체','머리','오른쪽 어깨','오른쪽 팔꿈치','왼쪽 어깨','왼쪽 팔꿈치','오른쪽 허벅지','오른쪽 무릎','오른발','왼쪽 허벅지','왼쪽 무릎','왼발'];
const newButton=(host,txt,fn,pressed)=>{
 const b=document.createElement('button');b.type='button';b.textContent=txt;
 b.addEventListener('click',e=>{e.stopPropagation();fn()});host.append(b);
 if(pressed!==undefined)b.setAttribute('aria-pressed',pressed);return b
};
let actor=state.player,joint=0,editStamp='';
const atKey=()=>Math.round(phase*125);
function clipData(){
 if(!tracks.has(active.id))tracks.set(active.id,{});
 return tracks.get(active.id)
}
const channel=()=>actor+'-'+joint;
function recordKey(remove=false){
 const rows=clipData()[channel()]||[],time=atKey();
 const filtered=rows.filter(r=>r[0]!==time);
 if(!remove){
  if(filtered.length>=64){toast('이 관절에 64개까지 기록할 수 있어요');return}
  filtered.push([time,...all('#p-axes input').map(x=>Number(x.value))])
 }
 if(filtered.length)clipData()[channel()]=filtered.sort((a,b)=>a[0]-b[0]);else delete clipData()[channel()];
 playing=false;playButton();editStamp='';syncEdit()
}
function syncEdit(){
 if(!editing)return;
 const t=atKey(),key=channel(),sig=key+'@'+t;
 if(editStamp===sig)return;editStamp=sig;
 const keys=clipData()[key]||[],delta=interpolateKeys(keys,t);
 const host=id('keys');host.replaceChildren();
 const label=t=>(t*duration()/1000).toFixed(2)+'초';
 keys.forEach(([stamp])=>newButton(host,label(stamp),()=>seekTo(stamp/125),stamp===t));
 if(!keys.length){const b=document.createElement('span');b.textContent='기록된 지점 없음';host.append(b)}
 id('at').textContent=label(t);id('keydelete').disabled=!keys.some(r=>r[0]===t);
 delta.forEach((v,i)=>{
  const k='edit'+i;progress(k,v);
  id(k+'o').textContent=Number(id(k).value).toFixed(joint?0:2)+(joint?'°':' m')
 })
}
function initAxes(){
 id('axes').replaceChildren();editStamp='';
 const names=joint?['앞뒤 기울기','좌우 회전','옆으로 기울기']:['좌우 이동','높이','앞뒤 이동'];
 names.forEach((name,i)=>{
  const b=document.createElement('label'),k='edit'+i;b.htmlFor='p-'+k;b.textContent=name;
  const value=document.createElement('output');value.id='p-'+k+'o';b.append(value);
  const input=document.createElement('input');input.id='p-'+k;input.type='range';input.max=joint?180:i===1?4:12;input.min=-input.max;input.step=joint?1:.01;
  input.addEventListener('input',()=>recordKey());id('axes').append(b,input)
 });
 syncEdit()
}
function initEditor(){
 const host=id('targets');host.replaceChildren();
 [...num.map((n,i)=>i===3?n+'번 GK':n+'번'),'공'].forEach((name,i)=>newButton(host,name,()=>{
   actor=i;joint=0;if(i!==4)choose(i);initEditor()
 },i===actor));
 const el=id('part');el.replaceChildren();
 (actor===4?['공 위치']:parts).forEach((txt,i)=>el.add(new Option(txt,i)));el.value=joint;
 initAxes()
}
function setEditor(on){
 editing=on;id('library').hidden=on;id('editor').hidden=!on;
 if(on){playing=false;actor=state.player;joint=0;playButton();initEditor()}
 else renderLibrary()
}
id('keyadd').onclick=()=>recordKey();
id('keydelete').onclick=()=>recordKey(true);
id('part').onchange=e=>{joint=+e.target.value;initAxes()};
for(const key of ['agree','cancel'])id(key).onclick=e=>id('confirm').close(e.currentTarget.value);
function askReplace(message){
 const popup=id('confirm');id('question').textContent=message;popup.returnValue='';
 return new Promise(resolve=>{
   popup.addEventListener('close',()=>resolve(popup.returnValue==='confirm'),{once:true});
   popup.showModal()
 })
}
id('export').onclick=()=>{
 const data={format:'process-move-1',clip:active.id,mirror:state.mirror,reaction:state.reaction,tracks:clipData()};
 const a=document.createElement('a');a.download='studio-'+active.id+'.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200)
};
id('import').onclick=()=>id('load').click();
id('load').onchange=async e=>{
 const f=e.target.files?.[0];e.target.value='';if(!f)return;
 await loadMove(f)
};
async function loadMove(f){
 try{
  if(f.size>250000)throw Error();
  const data=JSON.parse(await f.text()),clip=byId(data.clip);
  if(data.format!=='process-move-1'||!clip||clip.kind==='drill'||!data.tracks)throw Error();
  const parsed={};
  for(const [key,rows] of Object.entries(data.tracks)){
    if(!/^(?:[0-3]-(?:[0-9]|1[0-4])|4-0)$/.test(key)||!Array.isArray(rows)||rows.length>64)throw Error();
    let last=-1;
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==4||!row.every(Number.isFinite)||!Number.isInteger(row[0])||row[0]<=last||row[0]>1000||row.slice(1).some((v,i)=>Math.abs(v)>(key.endsWith('-0')?(i===1?4:12):180)))throw Error();
      last=row[0]
    }
    parsed[key]=rows
  }
  if(Object.keys(tracks.get(clip.id)||{}).length&&!await askReplace('이 동작의 편집 기록을 저장한 내용으로 교체할까요?'))return;
  tracks.set(clip.id,parsed);
  state.mirror=data.mirror===1?1:0;
  state.reaction=Number.isInteger(data.reaction)&&reactions[data.reaction]?data.reaction:0;
  selectClip(clip,false);setEditor(true);seekTo(0);toast('저장한 동작을 불러왔어요')
 }catch{toast('3D 동작에서 저장한 동작 파일을 선택해 주세요')}
};
function seekTo(n){
 playing=false;phase=clamp(n,0,8);timeline();playButton();syncEdit()
}
function bookmarks(){
 if(active===blank)return [['시작',0],['2초',2],['4초',4],['끝',6]];
 if(drill())return [['준비',0],['패스',2],['이동',4],['복귀',6]];
 const label=({save:'선방',shot:'슈팅',defence:'저지',run:'이동',trap:'터치',skill:'전환',air:'접촉',pass:'패스',set:'재개',distribute:'배급'})[active.kind];
 const peak=active.peak;
 return [['준비',.14],['직전',peak-.22],[label,peak],paired()?['선방',peak+shotDuration()]:[active.kind==='save'?'후속 동작':'마무리',peak+.58]]
}
function makeStages(){
 const root=id('stops');root.replaceChildren();
 for(const [label,t] of bookmarks())newButton(root,label,()=>seekTo(drill()?t:8*t/duration()),false);
 id('title').textContent=active.name;id('role').textContent=(active.group.side?'골키퍼':'필드')+' · '+active.group.name;
 id('prev').title=id('prev').ariaLabel=drill()?'이전 패스':'이전 동작';
 id('next').title=id('next').ariaLabel=drill()?'다음 패스':'다음 동작'
}
function updateStages(){
 const points=bookmarks();const time=drill()?phase:msTime();
 let cur=0;points.forEach((p,j)=>{if(time+.013>=p[1])cur=j});
 Array.from(id('stops').children).forEach((b,j)=>{if(b.getAttribute('aria-pressed')!==String(cur===j))b.setAttribute('aria-pressed',cur===j)});
 syncEdit()
}
const roleArt=[
 '<circle cx="15" cy="4" r="2"/><path d="M4 10 9 7l4 1-3 6 4 2-1 5M10 14l-4 5H2M13 8l3 4h5"/><circle cx="20" cy="19" r="2.5"/>',
 '<path d="M7 21h11l.5-4 2-5V5a1.5 1.5 0 0 0-3 0v5-7a1.5 1.5 0 0 0-3 0v7-8a1.5 1.5 0 0 0-3 0v8-6a1.5 1.5 0 0 0-3 0l-.2 8-3-3a1.6 1.6 0 0 0-2.3 2.2L7 17Z M7 17h11"/>'
];
function renderLibrary(){
 root.classList.toggle('is-drill',drill());
 const g=active.group;id('family').textContent=g.name;id('count').textContent=g.clips.length+'개 동작';
 for(const n of ['roles','families','list'])id(n).replaceChildren();
 ['필드 선수','골키퍼'].forEach((title,i)=>{
  const b=newButton(id('roles'),title,()=>selectClip(i?byId('diveHigh'):byId('inside')),i===g.side);
  b.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+roleArt[i]+'</svg>')
 });
 for(const group of groups.filter(x=>x.side===g.side))newButton(id('families'),group.name,()=>selectClip(group.clips[0]),g===group);
 for(const clip of g.clips)newButton(id('list'),clip.name,()=>selectClip(clip),active===clip);
 id('detail').hidden=drill();id('drill').hidden=!drill();
 id('reaction-row').hidden=!canReact();id('reaction').value=state.reaction;
 id('new').textContent=active===blank?'새로 만들기':Object.keys(tracks.get(blank.id)||{}).length?'자유 제작 이어서':'+ 자유 제작';
 makeStages()
}
function selectClip(clip,auto=true){
 if(!clip)return;
 editing=false;id('library').hidden=false;id('editor').hidden=true;
 active=clip;startClip=clip.id;state.player=clip.owner;syncActors();
 if(state.view===0){state.elev=drill()?22:clip.kind==='save'?11:16;state.orbit=0;state.magnify=1}
 animateCam=0;phase=0;playing=auto;
 renderLibrary();refresh();timeline();remember()
}
function advanceClip(d){
 if(active===blank){seekTo(phase+d*.1);return}
 const list=clips.filter(c=>c.group.side===active.group.side&&c.kind!=='drill');
 selectClip(list[mod(list.indexOf(active)+d,list.length)])
}
id('peak').onclick=()=>seekTo(8*active.peak/duration());
id('replay').onclick=()=>{phase=0;playing=true;playButton()};
id('edit').onclick=()=>setEditor(true);
id('new').onclick=async()=>{
 if(active===blank&&Object.keys(clipData()).length){
   if(!await askReplace('저장하지 않은 자유 제작 동작이 지워집니다. 새로 만들까요?'))return;
   tracks.delete(blank.id)
 }
 selectClip(blank,false);setEditor(true);seekTo(0)
};
id('reaction').onchange=e=>{state.reaction=+e.target.value;makeStages();phase=0;playing=true;playButton();remember()};
id('done').onclick=()=>setEditor(false);
pins[3].classList.add('gk');pins[3].textContent='GK';
renderLibrary();phase=drill()?0:active.peak*8/duration();
for(const [key,palette,names] of [['kit',kitColors,kits],['skin',skinColors,skins],['boot',bootColors,boots]]){
 const row=q('[data-set="'+key+'"]');
 palette.forEach((tone,i)=>{
  const b=document.createElement('button');b.type='button';b.dataset.v=i;
  b.style.setProperty('--chip',tone);b.style.setProperty('--tick',color(tone).getHSL({}).l>.43?'#12213a':'#ffffff');
  b.setAttribute('aria-label',names[i]);b.title=names[i];row.append(b)
 })
}
num.forEach((n,i)=>{
 const b=document.createElement('button');b.type='button';b.dataset.v=i;b.setAttribute('aria-label',n+'번 선수');
 b.innerHTML='<svg viewBox="0 0 40 36" aria-hidden="true"><path fill="var(--kit)" stroke="#172a4819" d="M13 2Q20 8 27 2L33 4 39 13 32 17 30 14V33H10V14L8 17 1 13 7 4Z"/><path stroke="var(--print)" opacity=".7" stroke-width="1.4" d="M13 3Q20 13 27 3M3 11L9 14M37 11L31 14" fill="none"/><text x="20" y="25" text-anchor="middle" fill="var(--print)" font-family="Arial" font-size="15" font-weight="bold">'+n+'</text></svg>';
 id('pick').append(b);const t=document.createElement('button');t.type='button';t.dataset.v=i;t.textContent=n+'번';id('track').append(t)
});
for(const svg of all('.p-options svg'))for(const [x,y] of [[12,28],[46,8],[80,28],[46,48]]){
 const node=document.createElementNS('http://www.w3.org/2000/svg','circle');node.setAttribute('cx',x);node.setAttribute('cy',y);node.setAttribute('r',4.7);svg.append(node)
}
function progress(key,v){
 const el=id(key);el.value=v;
 el.style.setProperty('--progress',100*(v-Number(el.min))/(Number(el.max)-Number(el.min))+'%')
}
function cameraControls(){
 for(const k of ['orbit','elev','magnify']){
  progress(k,state[k]);id(k+'-o').textContent=k==='magnify'?state[k].toFixed(2)+'×':state[k]+'°'
 }
 const a=state.elev*R,x=103+62*cos(a),y=76-62*sin(a);
 id('cam-icon').setAttribute('transform','translate('+x+' '+y+') rotate('+(-state.elev)+')');
 const span=19/state.magnify;
 id('cone').setAttribute('d','M'+x+' '+y+' L'+(103+span*sin(a))+' '+(65+span*cos(a))+' L'+(103-span*sin(a))+' '+(65-span*cos(a))+' Z');
 id('track-note').textContent=state.view===3?num[state.player]+'번 추적 중':'선택 시 추적 시작';
 dirty=true
}
function playButton(){
 id('play').setAttribute('aria-label',playing?'일시 정지':'재생');
 id('play').firstElementChild.innerHTML=icon(playing?'pause':'play');
 id('dot').style.background=playing?'#71f0b7':'#fbd17e';
 dirty=true
}
function refresh(){
 root.classList.toggle('fullpitch',state.view===4);
 loadInputs();
 if(comparing&&state.tab!==0)setCompare(false);
 all('[data-pane]').forEach(p=>p.hidden=Number(p.dataset.pane)!==state.tab);
 all('[data-set]').forEach(row=>{
   const key=row.dataset.set,v=key==='kit'&&look().color?kitColors.indexOf(look().color):key in look()?look()[key]:state[key];
   row.querySelectorAll('[data-v]').forEach(b=>b.setAttribute('aria-pressed',v===Number(b.dataset.v)))
 });
 all('[data-switch]').forEach(b=>b.setAttribute('aria-pressed',!!state[b.dataset.switch]));
 Array.from(id('pick').children).forEach((b,i)=>{
   b.style.setProperty('--kit',looks[i].color||kitColors[looks[i].kit]);b.style.setProperty('--print',[2,4].includes(looks[i].kit)?'#102144':'white');
   pins[i].setAttribute('aria-pressed',state.player===i)
 });
 id('big').textContent=state.player===3?'GK':String(num[state.player]).padStart(2,'0');
 id('rate').value=String(state.rate).replace(/^0/,'');
 cameraControls();playButton();portraitDirty=true
}
function view(n){
 const fromFull=state.view===4;
 state.view=n;[state.elev,state.orbit,state.magnify]=presets[n];
 if(n===0&&!drill())state.elev=active.kind==='save'?11:16;
 root.classList.toggle('fullpitch',n===4);
 animateCam=fromFull||n===4||matchMedia('(prefers-reduced-motion: reduce)').matches?0:.48;
 dirty=true
}
function choose(n,tracking=false){
 state.player=n;bustYaw=-.35;
 if(tracking)view(3);
 else if(state.view===3)animateCam=.45;
 refresh();remember()
}
let toastTimer;
function toast(msg){
 const t=q('.p-toast');clearTimeout(toastTimer);t.hidden=false;t.textContent=msg;toastTimer=setTimeout(()=>{t.hidden=true},1550)
}
function widen(){
 const wide=root.classList.toggle('wide');
 id('expand').firstElementChild.innerHTML=icon(wide?'shrink':'expand');
 id('expand').setAttribute('aria-label',wide?'패널 열기':'넓게 보기');id('expand').title=wide?'패널 열기':'넓게 보기';portraitDirty=dirty=true
}
function play(){
 if(phase>=8&&!playing)phase=0;playing=!playing;playButton()
}
function go(d){
 if(editing){seekTo(phase+d*.08);return}
 if(!drill()){advanceClip(d);return}
 playing=false;phase=mod((d<0?Math.ceil(phase-.0001):Math.floor(phase+.0001))+d,8);playButton();timeline()
}
function zoom(n){
 state.magnify=+clamp(n,.7,2.4).toFixed(2);cameraControls()
}
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const row=b.closest('[data-set]'),key=row?.dataset.set,val=Number(b.dataset.v),toggle=b.dataset.switch;
 if('pin' in b.dataset){
  if(b.classList.contains('p-pin')&&movement&&e.detail>0)return;
  choose(Number(b.dataset.pin));if(editing){actor=state.player;joint=0;initEditor()}return
 }
 if(key==='player'){choose(val,row===id('track'));return}
 if(key){
  if(key==='tab'&&val!==1&&editing){setEditor(false);state.tab=val}
  else if(key==='view')view(val);
  else if(key in look()){
    if(look()[key]===val)return;
    if(key==='kit')delete look().color;look()[key]=val;rebuild(state.player)
  }else{
    state[key]=val;
    if(key==='lighting')light()
  }
 }else if(toggle)state[toggle]=!state[toggle];
 else switch(b.id){
  case 'p-apply':
   looks.forEach((x,i)=>{if(x.kit!==look().kit||x.color!==look().color){x.kit=look().kit;x.color=look().color;rebuild(i)}});
   toast('네 선수의 유니폼을 '+kits[look().kit]+' 색상으로 맞췄어요');break;
  case 'p-turn':bustYaw+=PI;break;
  case 'p-compare':setCompare(!comparing);return;
  case 'p-return':setCompare(false);return;
  case 'p-play':play();return;
  case 'p-prev':go(-1);return;
  case 'p-next':go(1);return;
  case 'p-center':case 'p-reset':view(state.view);break;
  case 'p-plus':zoom(state.magnify+.15);break;
  case 'p-minus':zoom(state.magnify-.15);break;
  case 'p-expand':widen();return
 }
 refresh();remember()
});
root.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&comparing)setCompare(false);
 if(e.key==='Escape'&&root.classList.contains('wide'))widen()
});
id('rate').addEventListener('change',e=>{state.rate=Number(e.target.value);remember()});
id('seek').addEventListener('input',e=>seekTo(Number(e.target.value)*.008));
for(const k of ['elev','orbit','magnify']){
 id(k).addEventListener('input',e=>{state[k]=Number(e.target.value);animateCam=0;cameraControls()});
 id(k).addEventListener('change',remember)
}
let grab=null;
bust.addEventListener('pointerdown',e=>{grab={x:e.clientX,yaw:bustYaw};bust.setPointerCapture(e.pointerId)});
bust.addEventListener('pointermove',e=>{if(!grab)return;bustYaw=grab.yaw+(e.clientX-grab.x)*.025;portraitDirty=dirty=true});
bust.addEventListener('lostpointercapture',()=>grab=null);
const pointers=new Map();
let movement=false,start=null;
function begin(){
 const list=Array.from(pointers.values()),a=list[0],b=list[1];
 start=a?{x:a.x,y:a.y,angle:state.orbit,height:state.elev,m:state.magnify,gap:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0}:null
}
field.addEventListener('pointerdown',e=>{
 if(comparing||!(e.target===pitch||e.target.classList.contains('p-pin')))return;
 if(e.button!==0)return;
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});e.target.setPointerCapture(e.pointerId);
 movement=pointers.size>1;begin()
});
field.addEventListener('pointermove',e=>{
 if(!pointers.has(e.pointerId)||!start)return;
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 const [a,b]=Array.from(pointers.values());
 if(b){movement=true;zoom(start.m*Math.hypot(a.x-b.x,a.y-b.y)/start.gap);return}
 const dx=a.x-start.x,dy=a.y-start.y;
 if(!movement&&Math.hypot(dx,dy)<4)return;
 movement=true;animateCam=0;state.orbit=Math.round(mod(start.angle-210*dx/W+180,360)-180);
 state.elev=Math.round(clamp(start.height+dy*104/H,4,89));cameraControls()
});
function endDrag(e){
 if(!pointers.delete(e.pointerId))return;
 if(!movement&&e.type==='pointerup'&&e.target===pitch)pickAt(e.clientX,e.clientY);
 if(movement&&!pointers.size)remember();begin()
}
for(const t of ['pointerup','pointercancel','lostpointercapture'])field.addEventListener(t,endDrag);
let wheelTimer;
pitch.addEventListener('wheel',e=>{
 if(comparing)return;
 if(Math.abs(e.deltaY)<1)return;
 e.preventDefault();zoom(state.magnify*Math.exp(clamp(-e.deltaY*.0018,-.23,.23)));clearTimeout(wheelTimer);wheelTimer=setTimeout(remember,280)
},{passive:false});
function time(t){return drill()?'0:'+String(Math.floor(t)).padStart(2,'0'):t.toFixed(1)+'초'}
function timeline(){
 progress('seek',Math.round(phase*125));id('now').textContent=time(msTime());id('total').textContent=' / '+time(duration());
 id('seek').setAttribute('aria-valuetext',time(msTime())+' / '+time(duration()))
}
function resize(){
 W=field.clientWidth;H=field.clientHeight;if(!W||!H)return;
 pixel=Math.min(2,Math.max(1.3,window.devicePixelRatio||1),Math.sqrt(2200000/(W*H)));
 renderer.setSize(Math.floor(W*pixel),Math.floor(H*pixel),false);
 camera.aspect=W/H;camera.updateProjectionMatrix();dirty=portraitDirty=true
}
let then=performance.now(),visible=true;
function render(now){
 const dt=clamp((now-then)*.001,0,.08);then=now;
 if(!root.isConnected)return;
 requestAnimationFrame(render);
 if(!W||!H||document.hidden||!visible||!((playing&&!comparing)||dirty||animateCam))return;
 if(playing&&!comparing){
  phase+=dt*state.rate*8/duration();
  if(phase>=8){
   if(!editing&&!drill()&&active!==blank&&state.advance&&(state.loop||active!==clips.filter(c=>c.group.side===active.group.side).at(-1)))advanceClip(1);
   else if(state.loop)phase%=8;
   else{phase=8;playing=false;playButton()}
  }
 }
 if(portraitDirty){portrait();portraitDirty=false}
 if(comparing)compareFrame();
 else{sceneFrame();cameraFrame(dt);timeline();renderer.render(scene,camera)}
 dirty=false
}
refresh();resize();new ResizeObserver(resize).observe(field);
if('IntersectionObserver' in window)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;dirty=true}).observe(root);
render(performance.now());

syncActors();
return {read:()=>({clip:active.id,owner:active.owner,name:active.name,phase:phase/8,tracks:tracks.get(active.id)||{},looks,choices:state,linked:paired()}),
 dispose(){playing=false;root.remove();renderer.dispose();renderer.forceContextLoss()}};
};
