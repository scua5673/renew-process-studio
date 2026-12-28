/* Touchline scenery in metres, facing the broadcast camera. Assets are local and
   generated only once per active field. Decorations never enter a board snapshot. */
window.PSMatchVenue=function(T,lib,host,doc){
'use strict';
const PI=Math.PI;
const ground=lib.group(host),pitch=lib.stadium(ground,true);
ground.rotation.y=-PI/2;
const ends=lib.group(host),sideline=lib.group(host),seats=lib.group(ends),signs=lib.group(ends);
seats.name='grandstand';signs.name='sideline-ads';sideline.name='technical-areas';
let seed=81;function rnd(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
function cloth(w,h,draw){
 const c=doc.createElement('canvas');c.width=w;c.height=h;
 draw(c.getContext('2d'));
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 return new T.MeshBasicMaterial({map,side:T.DoubleSide})
}
function makeCrowd(){
 const crowd=cloth(4096,1024,g=>{
 const rec=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
 rec(0,0,4096,1024,'#15121b');
 for(let tier=0;tier<3;tier++){
  const y0=32+305*tier;
  for(let j=0;j<19;j++){
   const y=y0+j*13;
   rec(0,y+6,4096,4,'#15121b');
   for(let x=0;x<4096;x+=10){
    if((x+2*j)%512<39){rec(x,y,13,10,'#625b61');continue}
    const u=x+1+rnd()*6,v=y+rnd()*6;
    const tones=['#444458','#81adce','#eee6e0','#a43238','#d1dfe4','#5e7178','#abcbe4','#859caf','#b5b1b6','#28303d'];
    const tone=rnd()<.26?['#eeeeea','#576c6b','#d9dce7','#4d575c'][Math.floor(rnd()*4)]:tones[Math.floor(tones.length*rnd())];
    g.fillStyle=tone;g.beginPath();g.ellipse(u,v+7,5.6,8,rnd()*.34-.17,0,2*PI);g.fill();
    rec(u-5,v+2,10,2,'#f1e0bc26');
    g.fillStyle=rnd()>.45?'#b88069':'#845643';
    g.beginPath();g.arc(u,v-1.5,2.6,0,2*PI);g.fill();
    rec(u-2.7,v-4.6,5.5,2.6,rnd()<.85?'#191524':'#90715c');
    if(rnd()>.82){
      g.lineWidth=2;g.strokeStyle=tone;g.beginPath();g.moveTo(u,v+5);
      g.lineTo(u+7,v-6);g.stroke();rec(u+6,v-7,2,2,'#bc856e')
    }
    if(rnd()>.84)rec(u-5,v+4,10,1.7,'#e1e6eea3');
   }
  }
  rec(0,y0+252,4096,20,'#0c0c15');rec(0,y0+272,4096,27,'#161a34');rec(0,y0+275,4096,2,'#6f87bc');
  for(let j=0;j<13;j++){
   let x=j*320;g.fillStyle='#d9ecff';g.font='bold 17px Arial';g.fillText('PROCESS    /    FOOTBALL',x+42,y0+293);
   if(tier===2){rec(x+240,y0+160,65,87,'#16131f');rec(x+240,y0+150,65,10,'#ababbd');rec(x+269,y0+161,16,6,'#4da293')}
  }
 }
 for(let i=0;i<3;i++){
  rec(0,i*300,4096,300,['#090a19a4','#180f1e56','#14122519'][i]);
 }
 rec(0,956,4096,68,'#29212b');
 for(let j=0;j<16;j++)rec(j*256,945,8,40,'#b6bec5');
});
 crowd.color.set('#fffaf6');
 return crowd
}

// The lower tier is close to the goal camera. Use seated upper bodies, hair,
// sleeves and cheering arms. Four shared geometries per stand, no per-person draws.
const people=Array.from({length:4},(_,variant)=>{
 const positions=[],colors=[],indices=[];
 // Joined elliptical sections around an arbitrary centreline. Colours are
 // baked into the cloth and heads in the cool skylight beneath the roof.
 function form(color,sections,seg=7){
   const base=positions.length/3;
   const col=new T.Color(color);
   sections.forEach(([x,y,z,w,d,ao=1],j)=>{
     for(let n=0;n<seg;n++){
       const a=2*Math.PI*n/seg,u=Math.sin(a),v=Math.cos(a);
       const tint=ao*(.74-.12*u+.14*v);
       positions.push(x+w*u,y,z+d*v);
       colors.push(col.r*tint,col.g*tint,col.b*tint);
       if(j){
         const i=base+(j-1)*seg+n,k=base+(j-1)*seg+(n+1)%seg;
         indices.push(i,k,i+seg,i+seg,k,k+seg)
       }
     }
   })
 }
 const skin=['#986857','#795544','#ad7f69','#8b5942'][variant],hair=['#151220','#201a21','#271b19','#191422'][variant];
 // White sections inherit instance-specific club colours in the shader.
 form('#ffffff',[[0,-.38,0,.166,.133,.12],[0,-.07,.02,.161,.119,.54],[0,.126,.062,.22,.145,.8],[0,.195,.064,.192,.112,1],[0,.226,.073,.08,.086,.72],[0,.228,.071,.006,.008,.64]],9);
 form(skin,[[0,.193,.071,.048,.061,.48],[0,.253,.106,.053,.055,.74],[0,.281,.109,.074,.083,.88],[0,.373,.079,.088,.1,1],[0,.422,.066,.068,.081,1]]);
 form(hair,[[0,.355,.054,.091,.096,.68],[0,.417,.062,.096,.112],[0,.47,.059,.063,.068],[0,.482,.061,.003,.005]]);
 for(const s of [-1,1]){
   const cheer=variant===3||variant===2&&s===1;
   const elbow=cheer?.34:-.071;
   const ex=s*(cheer?.296:.218),ez=cheer?.131:.17;
   form('#ffffff',[[ex,elbow,ez,.063,.067,.55],[(ex+.209*s)/2,(elbow+.15)/2,.115,.073,.074,.76],[.187*s,.16,.055,.073,.085,.98],[.178*s,.19,.05,.013,.027]],6);
   const x=cheer?s*.365:s*(variant===1?.036:.147),h=cheer?.615:variant===1?.166:-.16;
   form(skin,[[ex,elbow,ez,.058,.063,.71],[x,h-.044,.244,.037,.043,.85],[x,h,.251,.045,.04],[x,h+.062,.257,.012,.014]],6)
 }
 const geo=new T.BufferGeometry();geo.setIndex(indices);
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 return geo
});
const fanCloth=lib.unlit('#ffffff',{vertexColors:true,side:T.DoubleSide});
fanCloth.onBeforeCompile=shader=>{
 shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
 #include <color_vertex>
 #ifdef USE_INSTANCING_COLOR
   if(abs(color.r-color.b)>.0001) vColor.xyz=color;
 #endif
 `)
};
function frontRows(host,span){
 const columns=Math.floor(span/.52),rows=7,count=columns*rows;
 const batches=people.map(geo=>{
   const group=new T.InstancedMesh(geo,fanCloth,count);
   group.count=0;host.add(group);return group
 });
 const matrix=new T.Matrix4(),color=new T.Color(),scale=new T.Vector3();
 const shirts=['#578fae','#cbbec4','#ebe2dc','#364760','#6f95bc','#f8f6f4','#dce6ed','#284367','#bd4247','#7097a6','#d3ecf9'];
 const steps=lib.group(host),concrete=lib.mat('#34323b'),metal=lib.mat('#72778a');
 for(let r=0;r<rows;r++){
   const base=2.43+.37*r,depth=-1.78-r*.61;
   lib.mesh(steps,new T.BoxGeometry(span,.53,.69),concrete,0,base-.46,depth);
   for(let j=0;j<columns;j++){
     if(j%27<3)continue;
     const x=(j-columns*.5)*.52+rnd()*.106+.06*(r%2);
     const y=base+rnd()*.15,z=depth+rnd()*.09;
     const group=batches[rnd()>.91?3:rnd()>.81?2:rnd()>.75?1:0],n=group.count++;
     matrix.makeRotationY(.62*(rnd()-.5));matrix.scale(scale.set(.84+rnd()*.24,.86+rnd()*.23,1));matrix.setPosition(x,y,z);
     group.setMatrixAt(n,matrix);
     group.setColorAt(n,color.set(shirts[Math.floor(rnd()*shirts.length)]).multiplyScalar(.58+.55*rnd()))
   }
 }
 for(const y of [1.31,1.54])lib.mesh(steps,new T.BoxGeometry(span,.026,.035),metal,0,y,-.87);
 for(let x=-span/2;x<span/2;x+=1.65)lib.mesh(steps,new T.BoxGeometry(.028,.71,.05),metal,x,1.23,-.87);
 const vest=lib.mat("#cadb28"),skin=lib.mat("#996353"),ink=lib.mat("#171c29");
 for(let i=-span/2+.9;i<span/2;i+=1.72+rnd()*.44){
   const x=i,z=-.63,y=1.9+rnd()*.15;
   lib.mesh(steps,new T.CylinderGeometry(.177,.128,.58,6),vest,x,y,z);
   lib.mesh(steps,new T.SphereGeometry(.107,7,5),skin,x,y+.403,z);
   for(const side of [-1,1])lib.mesh(steps,new T.CylinderGeometry(.083,.051,.834,5),ink,x+side*.083,y-.68,z);
 }
 lib.batch(steps);
 steps.children[0].castShadow=false
}

function paintAds(g,text,color){
 g.textAlign='center';
 for(let i=0;i<8;i++){
   const x=i*512;g.fillStyle=!text&&i===6?'#137454':color;g.fillRect(x,0,512,96);g.fillStyle='#ffffff';
   g.font='bold 48px Arial,sans-serif';g.fillText(text||(i%2?'PROCESS  STUDIO':'FOOTBALL'),x+256,67,402);
   for(let n=0;n<96;n+=3){g.fillStyle='#0004';g.fillRect(x,n,512,1)}
 }
}
const ad=cloth(4096,96,g=>paintAds(g,'','#068bc3'));
const base=lib.unlit('#12254d',{side:T.DoubleSide});
let crowd;
function wall(x,z,angle,w){
 const stand=lib.group(seats,x,0,z),boards=lib.group(signs,x,0,z);
 stand.rotation.y=boards.rotation.y=angle;
 const span=x===0?116.6:77;
 stand.userData.populate=()=>{
   crowd??=makeCrowd();
   const tribune=new T.Mesh(new T.PlaneGeometry(w,37),crowd);
   tribune.position.set(0,15.1,-15.6);tribune.rotation.x=-.61;stand.add(tribune);
   frontRows(stand,span);
   stand.userData.populate=null
 };
 lib.mesh(boards,new T.PlaneGeometry(span,.92),ad,0,.47,0,false);
 lib.mesh(boards,new T.PlaneGeometry(span,2.39),base,0,1.175,-1.1,false)
}
wall(0,-38.5,0,167);wall(58.3,0,-PI/2,119);wall(-58.3,0,PI/2,119);wall(0,38.5,PI,167);
// Hide the stand behind the lens. Small pitches use scaled touchlines too.
function view(eye){
 if(!ends.visible)return;
 for(let i=0;i<seats.children.length;i++){
   const stand=seats.children[i],p=stand.position;
   const visible=p.x?eye.x*Math.sign(p.x)<58*ends.scale.x:eye.z*Math.sign(p.z)<38*ends.scale.z;
   stand.visible=signs.children[i].visible=visible;
   if(visible&&seats.visible)stand.userData.populate?.()
 }
}
function line(x,z,w,d){lib.plane(sideline,new T.PlaneGeometry(w,d),lib.unlit('#cdd8be'),x,.009,z)}
for(let k=-1;k<=1;k+=2){
 for(let x=4.5;x<31;x+=1.08)line(x*k,34.83,.58,.065);
 for(let z=35;z<=38;z+=.78)line(3.88*k,z,.07,.49);
}
{
 const g=lib.group(sideline,-8.28,0,36.08);g.rotation.y=3.0;
 const kit=lib.mat('#181c26'),face=lib.mat('#a97a64');
 const tube=(x,y,z,top,base,h,mat=kit)=>lib.mesh(g,new T.CylinderGeometry(top,base,h,10),mat,x,y,z);
 tube(0,1.21,0,.235,.19,.731);tube(0,1.696,0,.121,.103,.24,face);tube(0,1.793,0,.088,.119,.079,face);
 for(const j of [-1,1]){
  tube(j*.145,.493,0,.107,.073,.93).rotation.z=.088*j;
  tube(j*.239,1.24,0,.081,.060,.597).rotation.z=-.069*j;
  tube(j*.281,.938,0,.061,.056,.14,face)
 }
 lib.batch(g);const sh=lib.shadow(sideline,1.48,.82);sh.position.set(g.position.x,.011,g.position.z)
}

const crew=lib.group(sideline);
function broadcastCrew(){
 const edge=lib.group(crew);
 const prism=(x,y,z,l,h,d,color,slant=0)=>{
   const m=lib.mesh(edge,new T.BoxGeometry(l,h,d),lib.mat(color),x,y,z,false);
   m.rotation.z=slant;return m
 };
 const tube=(x,y,z,r,h,color,a=0)=>{
   const m=lib.mesh(edge,new T.CylinderGeometry(r,r,h,12),lib.mat(color),x,y,z,false);
   m.rotation.x=a;return m
 };
 const ink='#131923',alloy='#9b9da3';
 function operator(x,z,shirt,standing=false){
   const h=standing?1.65:1.04;
   tube(x,h,z,.108,.21,'#9b6d59');tube(x,h+.078,z,.117,.115,ink);
   tube(x,h-.415,z,.211,.584,shirt);
   for(const k of [-1,1]){
     prism(x+k*.244,h-.423,z-.075,.112,.418,.145,shirt,k*.18);
     prism(x+k*.227,h-.523,z-.247,.097,.109,.298,ink);
     prism(x+k*.119,.27,z-.31,.149,.41,.15,ink);
     prism(x+k*.12,.081,z-.37,.135,.084,.258,'#0c0f18');
     if(standing)prism(x+k*.12,h-.91,z-.156,.166,.578,.174,ink).rotation.x=.58;
     else prism(x+k*.12,h-.651,z-.145,.166,.159,.384,ink)
   }
   if(!standing){
     prism(x,.311,z,.41,.132,.387,ink);
     prism(x,.14,z,.048,.273,.049,alloy)
   }
 }
 function cameraRig(x,z){
   tube(x,.448,z,.074,.822,alloy);
   for(let i=0;i<3;i++){
     const t=i*2.094;
     prism(x+.31*Math.sin(t),.13,z+.31*Math.cos(t),.10,.10,.70,ink).rotation.y=t;
     tube(x+.63*Math.sin(t),.075,z+.63*Math.cos(t),.084,.12,ink)
   }
   prism(x,.95,z,.352,.357,.839,'#263044');
   prism(x,.975,z-.45,.393,.341,.134,alloy);
   tube(x,1.001,z-.57,.164,.201,ink,Math.PI/2);
   prism(x,.944,z+.37,.427,.317,.143,ink);
   tube(x,1.177,z-.202,.063,.417,'#6b7385',Math.PI/2)
 }
 cameraRig(0,36.57);operator(-.525,36.943,'#142c48');
 for(const side of [-1,1]){
   const c=side*12.15,z=47.37;
   prism(c,.46,z,16,.37,1.31,'#15294c');
   for(let k=0;k<23;k++){
     const x=c-7.46+k*.68;
     prism(x,.96,z+.31,.601,.9,.15,'#972635');
     if(k%8!==4)operator(x,z,k%4===0?ink:'#caaf31')
   }
   for(let k=-8;k<=8;k+=2){
     prism(c+k,1.07,z+.724,.052,2.16,.059,alloy);
     prism(c+k,2.12,z-.12,.055,.061,1.634,alloy);
   }
   const hood=lib.mesh(crew,new T.CylinderGeometry(1.09,1.09,16.1,24,1,true,0,Math.PI*.88),lib.mat('#ced7dc',{transparent:true,opacity:.33,side:T.DoubleSide}),c,1.15,z,false);
   hood.rotation.z=Math.PI/2;
   prism(c,2.2,z,16.16,.055,.053,'#d5dbdb')
 }
 for(let i=0;i<11;i++){
   const x=-32+.71*i+Math.sin(i*8)*.13;
   operator(x,40.27+Math.sin(i*3)*.27,i%3?'#595b64':'#1f3250');
   tube(x,1.06,39.89,.083,.414,i%3?alloy:ink,Math.PI/2)
 }
 prism(-28.17,.43,39.62,8.3,.76,.099,'#083558');
 operator(-23.15,41.62,'#bbc42a',true);
 operator(-21.31,41.64,alloy);operator(-20.66,41.89,alloy);
 cameraRig(-21,41.03);
 lib.batch(edge);
 edge.children.forEach(o=>o.castShadow=false);
}
// A full-size match can have an assistant behind the far touchline. This rig
// is scenery, never a board token, a follow target or part of the roster.
let assistant=null;
function touchline(motion,actors,ball,dt,clock,reset){
 const show=crewReady&&crew.visible&&sideline.visible&&ends.scale.x===1&&actors.length>=20;
 if(!show){if(assistant)assistant.root.visible=false;return}
 if(!assistant){
   const root=lib.group(host);
   const actor=lib.create(2,{kit:2,height:177,weight:72,skin:2,hair:1,build:1,boot:2,
     color:'#11baba',shorts:'#121d35',sock:'#141d2a'},'');
   root.add(actor.body);
   const hand=actor.arms[1].fore;
   lib.mesh(hand,new T.CylinderGeometry(.012,.012,.47,6),lib.mat('#212636'),0,-.46,0);
   lib.mesh(hand,new T.BoxGeometry(.23,.27,.016),lib.mat('#ffae0c'),.115,-.57,0);
   assistant={root,actor,offset:.31,track:{start:0}};
   reset=true
 }
 const {root,track,actor}=assistant;
 const line=actors.filter(a=>!a.item.coach&&a.item.pos!=='REF').map(a=>a.row.root.position.x).sort((a,b)=>a-b);
 const target=Math.min(0,Math.max(-52.5,Math.min(line[1]??0,ball?.x??0)));
 if(!root.visible||reset){
   root.position.set(target,0,-34.6);root.visible=true;
   assistant.yaw=0;track.start=0;
   for(const leg of actor.legs)leg.anchor=null
 }
 if(!dt)return;
 const dx=target-root.position.x;
 const velocity=Math.sign(dx)*Math.min(7,Math.abs(dx)*(1-Math.exp(-dt*6))/dt);
 const pace=Math.abs(velocity);
 root.position.x+=velocity*dt;
 track.start+=pace*dt/motion.stepLength(pace,177);
 root.rotation.y=motion.place(assistant,{dt,clock,pace,track,dir:Math.sign(velocity)*PI/2,
   mv:{total:1},bearing:0,range:18,opponent:true});
 actor.flex()
}
let crewReady=false;
let lastText='',lastColor='#068bc3';
function update(spec,deco,text,color){
 pitch.pitch(spec);
 ends.visible=!spec.blank&&deco!=='grass';
 seats.visible=deco==='full';
 sideline.visible=ends.visible&&!spec.futsal;
 crew.visible=seats.visible;
 if(sideline.visible&&crew.visible&&!crewReady){broadcastCrew();crewReady=true}
 const x=spec.len/105,z=spec.wid/68;
 pitch.boundary.set(x,z,sideline.visible?(seats.visible?2:1):0);
 ends.scale.set(x,1,z);sideline.scale.set(x,1,z);
 color=/^#[0-9a-f]{6}$/i.test(color)?color:'#068bc3';
 if(lastText!==text||lastColor!==color){
   lastText=text;lastColor=color;
   paintAds(ad.map.image.getContext('2d'),text,color);
   ad.map.needsUpdate=true
 }
}
return {update,view,touchline,netImpact:pitch.netImpact}
};
