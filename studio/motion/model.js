/* A board uses its own pitch coordinates. Project the mobile joints from the same
   3D solver used by the inspection camera into a standing SVG at the token's feet.
   This retains the original hit targets, drawings, paths and vector export. */
(function(root){
'use strict';
const valid=(v,min,max)=>Number.isFinite(+v)&&+v>=min&&+v<=max?Math.round(+v*10)/10:null;
function body(token,profile={}){
  const edits=token.motionBody||{};
  const h=valid(profile.height,80,240),w=valid(profile.weight,10,220);
  const height=valid(edits.height,80,240)||h||178,weight=valid(edits.weight,10,220)||w||74;
  const width=Math.exp(.74*Math.tanh(.5*Math.log((weight/74)*(178/height))/.74));
  return {height,weight,width,sourceH:h,sourceW:w};
}
function options(c={}){
  const props={};
  for(const k of ['mirror','touch','sequence','foot','loft','lighting'])props[k]=Number(c[k]===1);
  props.reverse=c.reverse===true;
  props.pace=[0,1,2,3].includes(c.pace)?c.pace:2;
  props.reaction=Number.isInteger(c.reaction)&&c.reaction>0&&c.reaction<=6?c.reaction:0;
  return props
}
// Incoming board documents and motion files are untrusted. Restrict the size, type and units of each track.
function keys(map){
  if(!map||typeof map!=='object')return {};
  const result={};let total=0;
  for(const [key,rows] of Object.entries(map)){
    if(!/^(?:[0-3]-(?:[0-9]|1[0-4])|4-0)$/.test(key)||!Array.isArray(rows)||rows.length>64)return null;
    let last=-1;
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==4||!row.every(Number.isFinite)||!Number.isInteger(row[0])||row[0]<=last||row[0]>1000||row.slice(1).some((v,i)=>Math.abs(v)>(key.endsWith('-0')?(i===1?4:12):180)))return null;
      if(++total>3904)return null;
      last=row[0]
    }
    result[key]=rows.map(r=>r.slice())
  }
  return result
}
function rig(T,i){
  function joint(parent,x=0,y=0,z=0){
    const node=new T.Group();node.position.set(x,y,z);
    if(parent)parent.add(node);
    return node
  }
  const body=joint(),hip=joint(body),torso=joint(hip),head=joint(torso,0,.688,.022);
  const arms=[],legs=[];
  for(const s of [-1,1]){
    const upper=joint(torso,s*.201,.474,.004),fore=joint(upper,0,-.312,0);
    const thigh=joint(hip,s*.097),shin=joint(thigh,0,-.438),foot=joint(shin,0,-.438);
    arms.push({s,upper,fore});legs.push({s,thigh,shin,foot})
  }
  return {body,hip,torso,head,arms,legs,i,sole:-.002}
}
function neutral(p){
  p.body.traverse(n=>n.rotation.set(0,0,0,'XYZ'));
  p.body.position.set(0,0,0);p.hip.position.set(0,.964,0);
  for(const a of p.arms){a.upper.rotation.set(.055,0,.145*a.s);a.fore.rotation.set(-.16,0,-a.s*.04)}
  for(const l of p.legs)l.foot.rotation.y=l.s*.11;
}
function sampler(T,catalog){
  const players=[0,1,2,3].map(i=>rig(T,i)),state={},tracks=new Map(),ball=new T.Group();
  const core=catalog.create(T,{players,ball,tracks,state,neutral});
  function sample(clip,m,size,progress){
    const index=Number.isInteger(m.slot)&&m.slot>=0&&m.slot<=3?m.slot:clip.owner;
    Object.assign(state,options(m),{player:index});
    tracks.clear();if(m.tracks)tracks.set(clip.id,keys(m.tracks)||{});
    for(const p of players){
      neutral(p);
      p.meters=p.i===index?size.height/100:1.78;p.width=p.i===index?size.width:1;
      p.body.scale.set(p.width,p.meters/1.8,p.width)
    }
    core.step(clip,progress);
    return {p:players[index],core,ball}
  }
  // Locomotion uses the same foot IK as the editor, with travel supplied by the board.
  const origin=new T.Vector3();
  sample.stride=(keeper,size,time,power,travel)=>{
    const i=keeper?3:0,p=players[i];
    p.meters=size.height/100;p.width=size.width;
    p.body.scale.set(p.width,p.meters/1.8,p.width);
    return core.place(i,origin,0,time,power,travel,keeper?.35*(1-power):0)
  };
  return sample
}
function draw(sample,fig,opts){
  const {p,core}=sample,{kit,shorts,sock,yaw,skin,hair,boots}=opts;
  // Keep the athlete's feet on the existing route while preserving jumps, dives, and weight shift.
  const base=p.body.position,angle=(90-yaw)*Math.PI/180-(p.i===3?0:Math.PI);
  const c=Math.cos(angle),s=Math.sin(angle),items=[];
  function point(node,x=0,y=0,z=0){
    if(opts.project)return opts.project(node,x,y,z);
    const v=core.part(p,node,x,y,z),dx=v.x-base.x,dz=v.z-base.z;
    return [(c*dx+s*dz)*84,(-v.y+.17*(c*dz-s*dx))*84,c*dz-s*dx]
  }
  const n=v=>Number(v.toFixed(2));
  function add(tag,d,attrs,text){
    const el=fig.ownerDocument.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    if(text!=null)el.textContent=text;
    items.push([d,el])
  }
  function link(a,b,w,fill,layer=0){
    add('line',(a[2]+b[2])/2+layer,{x1:n(a[0]),y1:n(a[1]),x2:n(b[0]),y2:n(b[1]),stroke:fill,'stroke-width':n(w*p.width),'stroke-linecap':'round'})
  }
  function disc(a,r,fill,layer=0){
    add('circle',a[2]+layer,{cx:n(a[0]),cy:n(a[1]),r:n(r),fill})
  }
  const chest=point(p.torso,0,.44),hip=point(p.hip),neck=point(p.torso,0,.57),head=point(p.head);
  link(neck,head,10,skin);link(hip,chest,29*opts.build,kit);link(chest,neck,17,kit);disc(hip,13*p.width,shorts);
  for(const l of p.legs){
    const thigh=point(l.thigh),split=point(l.thigh,0,-.218),knee=point(l.shin),ankle=point(l.foot);
    link(knee,split,12,skin);link(thigh,split,16,shorts,.015);
    link(knee,ankle,9,sock);link(ankle,point(l.foot,0,-.05,.16),9,boots,.02)
  }
  for(const a of p.arms){
    const shoulder=point(a.upper),elbow=point(a.fore),hand=point(a.fore,0,-.287);
    link(shoulder,elbow,9,skin);link(elbow,hand,7,skin);
    link(chest,shoulder,12,kit);link(shoulder,point(a.upper,0,-.13),13,kit,.02);
    disc(hand,(p.i===3?5.7:3.55)*p.width,p.i===3?'#f8fafc':skin,.02)
  }
  disc(head,9*p.meters/1.78,skin,.07);disc(point(p.head,0,.056,-.025),7.9*p.meters/1.78,hair,.09);
  fig.setAttribute('data-motion',opts.clip);
  for(const pair of items.sort((a,b)=>a[0]-b[0]))fig.appendChild(pair[1]);
  return fig
}
const api={body,options,keys,sampler,draw,rig,neutral};
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.PSMotionModel=api;
})(typeof window==='undefined'?null:window);
