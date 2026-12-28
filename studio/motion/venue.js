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
const crowd=cloth(4096,1024,g=>{
 const rec=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
 rec(0,0,4096,1024,'#15121b');
 for(let tier=0;tier<3;tier++){
  const y0=32+305*tier;
  for(let j=0;j<19;j++){
   const y=y0+j*13;
   rec(0,y+6,4096,4,'#341924');
   for(let x=0;x<4096;x+=12){
    if((x+3*j)%512<44){rec(x,y,12,10,'#8c7975');continue}
    let q=rnd(),tone=q<.38?'#241d25':q<.55?'#484753':q<.62?'#c8bec1':q<.75?'#bb2435':q<.84?'#726d71':'#121826';
    let u=x+2+rnd()*4,v=y+rnd()*6;
    rec(u-5,v,11,12,tone);rec(u-4,v,9,3,'#f1e0bc29');
    rec(u-2.7,v-5,6,6,rnd()<.5?'#c0927d':'#925d49');rec(u-3,v-6,6,3,rnd()<.85?'#1a1320':'#c2b39e');
    if(rnd()>.89)rec(u-6,v+4,12,2,'#d1cbcc99');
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
crowd.color.set('#d6c4bc');

function paintAds(g,text,color){
 g.textAlign='center';
 for(let i=0;i<8;i++){
   const x=i*512;g.fillStyle=i%2?'#232a56':color;g.fillRect(x,0,512,96);g.fillStyle='#ffffff';
   g.font='bold 37px Arial,sans-serif';g.fillText(text||(i%2?'PROCESS  STUDIO':'FOOTBALL   /   11'),x+256,63,462);
   for(let n=0;n<96;n+=3){g.fillStyle='#0004';g.fillRect(x,n,512,1)}
 }
}
const ad=cloth(4096,96,g=>paintAds(g,'','#7d1937'));
const base=lib.unlit('#231f2d',{side:T.DoubleSide});
function wall(x,z,angle,w){
 const stand=lib.group(seats,x,0,z),boards=lib.group(signs,x,0,z);
 stand.rotation.y=boards.rotation.y=angle;
 const tribune=new T.Mesh(new T.PlaneGeometry(w,37),crowd);
 tribune.position.set(0,14,-14);tribune.rotation.x=-.72;stand.add(tribune);
 lib.mesh(boards,new T.PlaneGeometry(w,1.15),ad,0,.57,0,false);
 lib.mesh(boards,new T.PlaneGeometry(w,2.3),base,0,1,-1.1,false)
}
wall(0,-38.5,0,167);wall(58.3,0,-PI/2,119);wall(-58.3,0,PI/2,119);
function line(x,z,w,d){lib.plane(sideline,new T.PlaneGeometry(w,d),lib.unlit('#cdd8be'),x,.009,z)}
for(let k=-1;k<=1;k+=2){
  line(17*k,36.85,21,.08);line(6.5*k,36.1,.08,1.55);line(27.5*k,36.1,.08,1.55);
}
for(const side of [-1,1]){
 const g=lib.group(sideline,side*9.2,0,35.65);g.rotation.y=2.78;
 const kit=lib.mat('#181c26'),face=lib.mat('#a97a64');
 const tube=(x,y,z,top,base,h,mat=kit)=>lib.mesh(g,new T.CylinderGeometry(top,base,h,10),mat,x,y,z);
 tube(0,1.21,0,.262,.22,.731);tube(0,1.696,0,.121,.103,.24,face);tube(0,1.793,0,.112,.126,.124);
 for(const j of [-1,1]){
  tube(j*.145,.493,0,.107,.073,.93).rotation.z=.088*j;
  tube(j*.27,1.24,0,.102,.073,.597).rotation.z=-.069*j;
  tube(j*.281,.938,0,.061,.056,.14,face)
 }
 lib.batch(g);const sh=lib.shadow(sideline,1.48,.82);sh.position.set(g.position.x,.011,g.position.z)
}

let lastText='',lastColor='#7d1937';
function update(spec,deco,text,color){
 pitch.pitch(spec);
 ends.visible=!spec.blank&&deco!=='grass';
 seats.visible=deco==='full';
 sideline.visible=ends.visible&&!spec.futsal;
 const x=spec.len/105,z=spec.wid/68;
 ends.scale.set(x,1,z);sideline.scale.set(x,1,z);
 color=/^#[0-9a-f]{6}$/i.test(color)?color:'#7d1937';
 if(lastText!==text||lastColor!==color){
   lastText=text;lastColor=color;
   paintAds(ad.map.image.getContext('2d'),text,color);
   ad.map.needsUpdate=true
 }
}
return {update}
};
