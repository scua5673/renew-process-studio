/* Shared by the editor's athletes and the isolated replay. Resolve team settings
 * in the board document. Only the paint values are passed to the replay. */
(function(root){
'use strict';
const node=typeof module==='object'&&module.exports;
const teams=node?require('../board-teams.js'):root.PSTeams;
const kit=node?require('../board-kit.js'):root.PSKit;
const jersey=node?require('../board-jersey.js'):root.PSJersey;
const personal=['#1b54d9','#e02d3d','#f1f4f9','#0b8463','#ffbd16','#18223c','#812ed0'];
const light=h=>.2126*parseInt(h.slice(1,3),16)+.7152*parseInt(h.slice(3,5),16)+.0722*parseInt(h.slice(5),16)>153;
function teamKey(v){
  if(teams.KEYS.includes(v)||v==='neutral'||v==='target')return v;
  return v==='home'?'blue':v==='away'?'red':'other'
}
function resolve(s,p,keeper){
  const team=teamKey(p.team),prefix=keeper?'gk':'team',hex=kit.hex;
  const read=k=>s[prefix+k]?.[p.team]??s[prefix+k]?.[team];
  const parts=s.teamKit?.[kit.keyOf(p.team,keeper)]||s.teamKit?.[kit.keyOf(team,keeper)]||{};
  const preset=p.motion3d?.kit;
  const own=Number.isInteger(preset)&&personal[preset]||hex(p.color);
  const color=own||hex(read('Colors'))||(keeper?teams.GK:teams.COL)[team]||'#d4a017';
  const accent=hex(read('Color2'))||'#ffffff';
  const pattern=read('Pattern');
  const pat=!own&&kit.PATS.some(([key])=>key===pattern)?pattern:'solid';
  const {trim,collar}=jersey.palette({main:color,acc:accent,pat,trim:hex(parts.trim),collar:parts.collar});
  return {
    color,pattern:pat,accent,collar,trim:hex(parts.trim)||trim,
    sleeve:hex(parts.sleeve)||color,shorts:hex(parts.shorts)||kit.auto('shorts',color),
    sock:hex(parts.socks)||kit.auto('socks',color),ink:hex(read('TxtC'))||(light(color)?'#101c34':'#ffffff')
  }
}
// Each half of the cylindrical UV map is a 512 square. Reflect the back
// so a diagonal sash or split shirt continues across the side seams.
function panel(g,pattern,a){
  g.fillStyle=a;
  const rect=(x,y,w,h)=>g.fillRect(x*512,y*512,w*512,h*512);
  switch(pattern){
    case 'v':case 'h':
      for(const t of [.2,.6])pattern==='v'?rect(t,0,.2,1):rect(0,t,1,.2);
      break;
    case 'thinv':for(const t of [.12,.45,.78])rect(t,0,.1,1);break;
    case 'half':rect(.5,0,.5,1);break;
    case 'quarters':rect(.5,0,.5,.5);rect(0,.5,.5,.5);break;
    case 'band':rect(.36,0,.28,1);break;
    case 'hoop':rect(0,.36,1,.28);break;
    case 'chest':rect(0,.30,1,.15);break;
    case 'check':
      for(let x=0;x<5;x++)for(let y=0;y<5;y++)if((x+y)%2)rect(x/5,y/5,.2,.2);
      break;
    case 'sash':case 'diag':{
      const bands=pattern==='sash'?[[.36,.64]]:[[.2,.4],[.6,.8]];
      for(const [l,r] of bands){
        g.beginPath();g.moveTo(l*1024,0);g.lineTo(r*1024,0);
        g.lineTo(r*1024-512,512);g.lineTo(l*1024-512,512);g.closePath();g.fill()
      }
      break
    }
    case 'chev':
      g.beginPath();g.moveTo(0,124);g.lineTo(256,245);g.lineTo(512,124);
      g.lineTo(512,213);g.lineTo(256,334);g.lineTo(0,213);g.fill();break;
    case 'fade':{
      const fade=g.createLinearGradient(0,178,0,512);
      fade.addColorStop(0,a+'00');fade.addColorStop(1,a);g.fillStyle=fade;rect(0,0,1,1);break
    }
  }
}
function fabric(g,cfg){
  for(const reverse of [false,true]){
    g.save();
    if(reverse){g.translate(1024,0);g.scale(-1,1)}
    g.beginPath();g.rect(0,0,512,512);g.clip();
    panel(g,cfg.pattern,cfg.accent);
    // Contrast raglan shoulder panels in the sleeve colour.
    for(const flip of [false,true]){
      g.save();
      if(flip){g.translate(512,0);g.scale(-1,1)}
      g.fillStyle=cfg.sleeve;
      g.beginPath();g.moveTo(0,0);g.lineTo(196,0);g.quadraticCurveTo(100,53,68,160);g.lineTo(0,169);g.fill();
      g.strokeStyle=cfg.trim;g.lineWidth=5;
      g.beginPath();g.moveTo(189,0);g.quadraticCurveTo(96,53,64,164);g.stroke();
      g.restore()
    }
    g.restore()
  }
}
function print(g,cfg,no){
  const border=light(cfg.ink)?'#10182d':'#f8fafc';
  const digits=String(no).slice(0,3);
  function number(x,y,size,width){
    g.save();g.translate(x,y);g.font='900 '+size+'px "Arial Narrow",Arial,sans-serif';
    g.textAlign='center';g.lineJoin='round';
    g.scale(Math.min(.86,width/Math.max(1,g.measureText(digits).width)),1);
    g.strokeStyle=border;g.lineWidth=size*.066;g.strokeText(digits,0,0);
    g.fillStyle=cfg.ink;g.fillText(digits,0,0);g.restore()
  }
  number(768,379,307,260);
  number(256,293,105,146);
  g.save();g.lineJoin='round';g.lineCap='round';
  // Small stitched shield, with no roster text or external images.
  g.fillStyle=cfg.trim;g.strokeStyle=border;g.lineWidth=4;
  g.beginPath();g.moveTo(292,94);g.lineTo(338,94);g.lineTo(335,126);
  g.quadraticCurveTo(332,137,315,146);g.quadraticCurveTo(298,137,295,126);
  g.closePath();g.stroke();g.fill();
  g.fillStyle=light(cfg.trim)?'#12203c':'#ffffff';
  for(let i=0;i<3;i++)g.fillRect(303+i*10,107,5,12+5*(1-i%2));
  g.strokeStyle=border;g.lineWidth=12;
  for(const w of [12,6]){
    g.lineWidth=w;g.beginPath();g.moveTo(178,121);g.lineTo(194,105);g.lineTo(210,121);g.stroke();g.strokeStyle=cfg.ink
  }
  g.restore()
}
// The shirt surface curves more sharply than a planar V at the clavicle.
// Keep the edge on that surface so it remains visible when the player leans.
function neckline(g,cfg,skin){
  const round=cfg.collar==='crew';
  g.save();g.lineJoin='round';
  g.beginPath();g.moveTo(155,-7);
  if(round)g.bezierCurveTo(212,47,300,47,357,-7);
  else {g.lineTo(256,60);g.lineTo(357,-7)}
  g.closePath();g.fillStyle=skin;g.fill();
  g.lineWidth=round?11:10;g.strokeStyle=cfg.trim;g.stroke();
  if(cfg.collar==='polo'){
    for(const side of [-1,1]){
      g.save();g.translate(256,0);g.scale(side,1);
      g.beginPath();g.moveTo(85,-3);g.lineTo(112,19);
      g.lineTo(64,64);g.lineTo(23,36);g.closePath();
      g.fillStyle=cfg.trim;g.fill();
      g.strokeStyle='#00102a45';g.lineWidth=3;g.stroke();g.restore()
    }
    g.fillStyle=cfg.trim;g.fillRect(250,61,12,26);
    g.fillStyle=cfg.color;g.fillRect(254,73,4,4)
  }
  g.restore()
}
function shortsPrint(g,cfg,no){
  g.fillStyle=cfg.shorts;g.fillRect(0,0,256,112);
  const digits=String(no).slice(0,3);
  g.font='900 29px Arial,sans-serif';g.textAlign='center';
  g.fillStyle=light(cfg.shorts)?'#12203c':'#ffffff';
  g.translate(59,91);g.scale(Math.min(.86,37/Math.max(1,g.measureText(digits).width)),1);
  g.fillText(digits,0,0)
}
const api={teamKey,resolve,fabric,print,neckline,shortsPrint};
if(node)module.exports=api;
else root.PSUniform3D=api
})(typeof window!=='undefined'?window:null);
