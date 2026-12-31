'use strict'
const $=s=>document.getElementById(s),act=(s,f)=>$(s).onclick=f
let BUILD=[]
let delay=0,stage,plan,idx=0,natural=true,view='live',follow=-1,angle=0,zoom=1,now=0,speed=1,playing=false,repeat=false,frameReq,at,base,drag,latest
const views={live:'경기 중계',wide:'와이드',tactic:'전술',all:'전체',close:'근접',study:'몸 동작',eye:'선수 시점'}
const ballColor='#fff090',mint='#86f9d2',text=s=>String(s).padStart(2,'0')
const select=(sel,test)=>document.querySelectorAll(sel).forEach(b=>{const v=!!test(b);b.classList.toggle('on',v);b.setAttribute('aria-pressed',v)})
function line(g,pts,col,width,dash=[]){
 g.beginPath();g.strokeStyle=col;g.lineWidth=width;g.setLineDash(dash)
 for(const p of pts)g.lineTo(...p.slice(0,2))
 g.stroke();g.setLineDash([])
}
function disc(g,x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*PI);g.fill()}
function path(f,p=stage.plan){
 const {a,b,lift}=f.seg,points=[]
 for(let i=0;i<=38;i++){
  const v=arc(a.fix,b.fix,a.c.ball,i/38);v.y+=lift*4*i*(38-i)/(38**2)
  points.push(v)
 }
 return points
}
function box(g,x,y,w,h,r,c){g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
function overlay(g,f,which,nums,trace,focus){
 const {px,actors,plan}=stage,{rows}=plan,{a,b}=f.seg,W=g.canvas.width,H=g.canvas.height
 const k=clamp(W/1040,.77,1.62),compact=which==='live'||which==='wide'||which==='tactic'||which==='all'
 const [x,y,depth]=px(f.ball)
 if(compact){
  if(which==='all'&&plan.page.pitch.len===105){
   for(const xx of [-17.5,17.5])line(g,[px(V(xx,.04,-34)),px(V(xx,.04,34))],'#d8fcff57',1,[6,6])
   for(const zz of [-20.16,-9.16,9.16,20.16])line(g,[px(V(-52.5,.04,zz)),px(V(52.5,.04,zz))],'#d8fcff57',1,[6,6])
  }
  if(trace&&!f.seg.still&&!f.seg.carry&&f.u<1){
   const pts=path(f).map(px);line(g,pts,'#18383166',3.4*k,[7*k,6*k]);line(g,pts,'#fffaafe0',1.8*k,[7*k,6*k])
   const [xx,yy]=pts.at(-1),[ax,ay]=pts.at(-3)
   g.save();g.translate(xx,yy);g.rotate(atan2(yy-ay,xx-ax));g.fillStyle=ballColor;g.beginPath();g.moveTo(0,0);g.lineTo(-9*k,4*k);g.lineTo(-9*k,-4*k);g.fill();g.restore()
  }
  const placed=[]
  for(const [j,r] of rows.entries()){
    if(!f.present[j])continue
    let v=f.body[j],p=actors[j],tag=j===focus||j===a.player||j===b.player,mark=a.f.hl.includes(r.id)
    const [sx,sy,z]=px(v)
    if(z>1||z<0||sx<0||sx>W||sy<0||sy>H)continue
    if((tag||mark)&&(trace||nums)){
      g.save();g.lineWidth=2*k;g.strokeStyle=mark?'#ffb640':j===focus?mint:j===b.player?'#fafafa':ballColor
      g.beginPath();g.ellipse(sx,sy,12*k,(which==='all'?10:5)*k,0,0,2*PI);g.stroke();g.restore()
    }
    if(!nums)continue
    let [tx,ty]=px(p.head.getWorldPosition(V()))
    ty-=14*k
    if(ty<13*k||placed.some(([x,y])=>abs(x-tx)<24*k&&abs(y-ty)<18*k))ty=sy+16*k
    if(ty>H-10*k)ty=H-10*k
    placed.push([tx,ty])
    let tw=(r.num>9?25:21)*k,th=19*k
    box(g,tx-tw/2,ty-th/2,tw,th,6*k,r.blue?'#0c203bea':'#a3142de8')
    g.fillStyle='white';g.font='bold '+13*k+'px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(r.num,tx,ty+.5)
  }
  if(f.hasBall&&depth<1&&depth>0&&(trace||!['live','wide'].includes(which))){
   g.save();g.lineWidth=1.7*k;g.strokeStyle='#fff8be';g.beginPath();g.arc(x,y,7*k,0,2*PI);g.stroke()
   disc(g,x,y,3.4*k,'#14273e');disc(g,x,y,2.35*k,'#fff');g.restore()
  }
 }else if(f.hasBall&&(depth<0||depth>1||x<0||x>W||y<0||y>H)){
    const a=atan2((y-H/2)*(depth>1?-1:1),(x-W/2)*(depth>1?-1:1))
    const r=min((W/2-28*k)/abs(cos(a)),(H/2-28*k)/abs(sin(a)))
    g.save();g.translate(W/2+r*cos(a),H/2+r*sin(a));g.rotate(a)
    disc(g,0,0,12*k,'#122237c9');disc(g,0,0,5*k,'white');line(g,[[13*k,-4*k],[17*k,0],[13*k,4*k]],ballColor,2*k);g.restore()
 }
}
function map(g,f){
 const w=g.canvas.width,h=g.canvas.height,proj=v=>[w/2+v.x*490/plan.page.pitch.len,h/2+v.z*296/plan.page.pitch.wid]
 g.fillStyle='#122a45';g.fillRect(0,0,w,h)
 g.strokeStyle='#e7f6ff60';g.lineWidth=2;g.strokeRect(25,17,490,h-34);g.beginPath();g.arc(270,165,41,0,2*PI);g.stroke()
 for(const x of [25,438])g.strokeRect(x,77,77,176)
 line(g,[[270,17],[270,313]],'#e7f6ff60',2)
 if(!f.seg.still&&!f.seg.carry)line(g,path(f).map(proj),ballColor,3,[6,6])
 f.body.forEach((v,i)=>{
   if(!f.present[i])return
   const [x,y]=proj(v)
   if(i===f.seg.b.player){g.beginPath();g.arc(x,y,12,0,2*PI);g.strokeStyle=mint;g.lineWidth=2;g.stroke()}
   disc(g,x,y,6.8,plan.rows[i].color||(plan.rows[i].blue?'#8fcaff':'#ff7280'))
 })
 if(!f.hasBall)return
 const [x,y]=proj(f.ball);disc(g,x,y,10,'#11294e');disc(g,x,y,7.3,ballColor)
}
function title(k){return k.goal?'골문':k.player>=0?(plan.rows[k.player].keeper?'GK ':'')+plan.rows[k.player].num+'번':'공간'}
function info(f){
 const current=f.seg,touching=current.i>0&&f.t-current.start<.165&&current.a.incoming
 const seg=touching?plan.segs[current.i-1]:current,{a,b}=seg,k=f.u>=1?b:current.a
 const key=touching?'receive'+k.i:k
 $('seek').value=now/plan.duration*10000
 $('stamp').textContent=now.toFixed(2)+' / '+plan.duration.toFixed(2)+' s'
 $('phase').textContent=f.u>=1?'마지막 장면':touching?'첫 터치':seg.carry?'운반':seg.still?'선수 이동':f.t<a.hit?'패스 준비':a.shot?'슈팅':'공 이동'
 $('shot').textContent=views[view]+(plan.recovery?' · 복귀 가정 '+plan.recovery+'초':'')
 const focus=stage.owner(f),r=plan.rows[focus]
 $('who').textContent=['live','wide','all','tactic'].includes(view)?'장면 '+(k.i+1)+' / '+plan.keys.length:(r.blue?'우리 ':'상대 ')+r.num+'번  ·  '+r.pos
 if(latest!==key){
  latest=key
  select('#strip button',e=>+e.dataset.index===k.i)
  $('route').textContent=seg.still?'위치 조정':seg.carry?title(a)+' 운반':title(a)+'  →  '+title(b)
  $('segment').textContent=text(a.i+1)+' → '+text(b.i+1)
  $('dlabel').textContent=a.shot?'슈팅 거리':seg.still||seg.carry?'공 이동 거리':'패스 거리'
  $('dist').textContent=!a.f.b||!b.f.b?'—':seg.dist.toFixed(1)+' m'
  $('flight').textContent=seg.still?'—':seg.flight.toFixed(2)+' s'
  const rec=plan.recovery?plan.sample(b.time).body:b.body
  const j=b.player,near=j<0?null:min(...rec.map((v,q)=>!b.present[q]||plan.rows[j].team===plan.rows[q].team?Infinity:d2(v,b.body[j])))
  $('rlabel').textContent=j<0?'최장 선수 이동':'받는 선수 이동'
  $('run').textContent=(j<0?seg.travel:seg.paths[j]).toFixed(1)+' m'
  $('nearlabel').textContent=j<0?'전환 시간':'수신 시 상대 간격'
  $('press').textContent=j<0?seg.dur.toFixed(2)+' s':Number.isFinite(near)?near.toFixed(1)+' m':'—'
  $('note').textContent=!natural?'작전판에 지정된 위치와 시간입니다.':
    b.backpass?'같은 팀의 패스입니다. 골키퍼가 발로 받습니다.':
    b.player>=0&&b.near>3?'그린 공에서 '+b.near.toFixed(1)+' m 떨어진 선수가 받는 것으로 추정했습니다. 원본 시간에서 위치를 비교하세요.':
    plan.recovery?'멈춰 있던 상대가 첫 패스 후 '+delay+'초 뒤에 복귀한다고 가정했습니다.':
    a.shot?b.save?'슈팅 궤적에 맞춰 골키퍼의 반응을 추정했습니다.':'골문으로 향하는 슈팅입니다.':
    seg.still?'공 이동 없이 선수들의 위치 변화를 확인하세요.':
    seg.carry?'공을 운반하는 동안 주변의 공간이 어떻게 달라지는지 확인하세요.':
    j<0?'공이 도착하는 지점에 받는 선수가 없습니다.':'공을 받는 순간 가장 가까운 상대와의 간격입니다. 몸 방향과 접근 속도도 확인하세요.'
  $('receive').textContent=b.save?'골키퍼 도약 보기 ↗':touching?'다음 터치 보기 ↗':j<0?'도착 순간 보기 ↗':'받는 순간 보기 ↗'
 }
 map($('map').getContext('2d'),f)
}
function render(t){
 now=clamp(t,0,plan.duration)
 const f=stage.draw(now,view,follow,angle,zoom),g=$('ink').getContext('2d')
 g.clearRect(0,0,g.canvas.width,g.canvas.height)
 overlay(g,f,view,$('nums').checked,$('line').checked,follow)
 info(f)
}
function layout(){
 const r=$('image').getBoundingClientRect(),w=Math.round(min(1800,r.width*min(1.6,devicePixelRatio))),h=Math.round(w*r.height/r.width)
 stage.size(w,h);$('ink').width=w;$('ink').height=h;render(now)
}
function halt(){playing=false;cancelAnimationFrame(frameReq);$('play').textContent='▶';$('play').ariaLabel='재생'}
function seek(t,keep=false){const go=playing&&keep;halt();render(t);if(go)play()}
function play(){
 if(playing)return halt()
 if(now>=plan.duration-.001)now=0
 base=now;at=performance.now();playing=true;$('play').textContent='Ⅱ';$('play').ariaLabel='일시 정지'
 const loop=()=>{
  let t=base+(performance.now()-at)*speed/1000
  if($('pause').checked){
   const receive=plan.keys.find(k=>k.incoming&&k.time>now+.0001&&k.time<=t)
   if(receive){halt();render(receive.time);return}
  }
  if(t>=plan.duration){
   if(!repeat){halt();render(plan.duration);return}
   t%=plan.duration;at=performance.now();base=t
  }
  render(t);frameReq=requestAnimationFrame(loop)
 }
 frameReq=requestAnimationFrame(loop)
}
function load(index,nat,keep=false){
 const old=plan?.sample(now),resume=playing&&keep
 halt();idx=index;natural=nat
 if(!nat||!keep)delay=0
 try{plan=stage.load(index,nat,delay)}catch(e){
   $('status').hidden=false
   $('status').textContent=e instanceof RangeError?'장면이 너무 깁니다. 작전판에서 페이지를 나누어 주세요.':'이 장면을 열 수 없습니다. 작전판에서 다시 시도해 주세요.'
   $('screen').classList.remove('max')
   document.querySelectorAll('main button,main input,main select').forEach(b=>b.disabled=true)
   return
 }
 latest=null
 $('scenario').hidden=!nat||!plan.anchor||!plan.canRecover
 if(!$('scenario').hidden){
   select('[data-delay]',b=>+b.dataset.delay===delay)
   const k=plan.anchor.b,ps=plan.sample(k.time).body
   const dist=min(...ps.map((v,q)=>!k.present[q]||plan.rows[q].team===plan.rows[k.player].team?Infinity:d2(v,ps[k.player])))
   $('comp').textContent=title(k)+' 첫 터치 때 상대 간격　'+(Number.isFinite(dist)?dist.toFixed(1)+' m':'—')
 }
 if(!keep){follow=-1;angle=0;zoom=1}
 const seg=plan.segs[old?.seg.i]
 now=keep?(old.u===1?seg.end:seg.start+old.u*seg.dur):0
 $('chapter').textContent='REPLAY　/　'+text(BUILD[idx].pageNumber)
 $('pageName').textContent=BUILD[idx].title
 $('dimensions').textContent=+plan.page.pitch.len.toFixed(1)+' × '+(+plan.page.pitch.wid.toFixed(1))+' m'
 $('follow').replaceChildren(new Option('자동 추적','-1'),...plan.rows.map((r,i)=>new Option((r.blue?'우리':'상대')+' '+r.num+'번 · '+r.pos,i)))
 $('follow').value=follow
 $('strip').style.setProperty('--n',plan.keys.length)
 $('strip').replaceChildren(...plan.keys.map(k=>{
   const btn=document.createElement('button'),at=document.createElement('small'),name=document.createElement('b')
   btn.dataset.index=k.i;at.textContent=text(k.i+1)+'　'+k.time.toFixed(2)+'s';name.textContent=title(k)
   btn.append(at,name);return btn
 }))
 $('ticks').replaceChildren(...plan.keys.slice(1).map(k=>{
   const mark=document.createElement('i');mark.style.left=100*k.time/plan.duration+'%';return mark
 }))
 select('[data-page]',b=>+b.dataset.page===idx);select('[data-clock]',b=>!!+b.dataset.clock===natural)
 layout();if(resume)play()
}
const overlays={live:[false,false],wide:[false,false],tactic:[true,true],all:[true,true]}
function switchView(v){
 if(overlays[view])overlays[view]=[$('nums').checked,$('line').checked]
 if(overlays[v])[$('nums').checked,$('line').checked]=overlays[v]
 view=v;angle=0;zoom=1;select('[data-view]',b=>b.dataset.view===view);render(now)
}
function setFollow(j){follow=j;$('follow').value=j;if(j>=0&&['live','wide','all','tactic'].includes(view))switchView('close');else render(now)}
function expand(){const b=$('screen').classList.toggle('max');$('full').ariaLabel=$('full').title=b?'원래 크기':'크게 보기';layout()}
function boot(start,exit){
 stage=buildStage($('field'))
 $('pages').replaceChildren(...BUILD.map((p,i)=>{
   const btn=document.createElement('button')
   btn.title=p.title;btn.dataset.page=i;btn.textContent=p.pageNumber;return btn
 }))
 $('status').hidden=true;load(start,true)
 act('play',play);act('restart',()=>seek(0));act('cycle',()=>{$('cycle').classList.toggle('on',repeat=!repeat)})
 act('full',expand)
 for(const b of document.querySelectorAll('[data-delay]'))b.onclick=()=>{delay=+b.dataset.delay;load(idx,true,true)}
 act('break',()=>{follow=-1;$('follow').value=-1;switchView('live');seek(plan.anchor.a.hit-.53);play()})
 act('receive',()=>{const b=plan.sample(now).seg.b;follow=-1;$('follow').value=-1;seek(b.save?b.save.time:b.time);if(!['all','live','wide','tactic'].includes(view))switchView('study')})
 for(const [id,fn] of Object.entries({pages:b=>load(+b.dataset.page,natural),clock:b=>load(idx,!!+b.dataset.clock,true),views:b=>switchView(b.dataset.view),strip:b=>seek(plan.keys[+b.dataset.index].time),rates:b=>{
   const resume=playing;halt();speed=+b.dataset.speed;select('[data-speed]',e=>e===b);if(resume)play()
 }}))act(id,e=>{const b=e.target.closest('button');if(b)fn(b)})
 $('follow').onchange=e=>setFollow(+e.target.value)
 $('seek').oninput=e=>seek(+e.target.value/10000*plan.duration)
 $('nums').onchange=$('line').onchange=()=>render(now)
 const c=$('image')
 c.onpointerdown=e=>{if(e.target.id==='full')return;drag=[e.clientX,e.clientY,angle];c.setPointerCapture(e.pointerId)}
 c.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag[0];if(abs(dx)>5){angle=drag[2]+dx*.008;if(!playing)render(now)}}
 c.onpointerup=e=>{
  if(!drag)return
  const move=hypot(e.clientX-drag[0],e.clientY-drag[1]);drag=null;if(move>5)return
  const box=c.getBoundingClientRect(),k=$('field').width/box.width
  const x=(e.clientX-box.left)*k,y=(e.clientY-box.top)*k
  const nearest=stage.actors.map((a,j)=>{const [u,v]=stage.px(a.hip.getWorldPosition(V()));return [a.body.visible?hypot(x-u,y-v):Infinity,j]}).sort((a,b)=>a[0]-b[0])[0]
  if(nearest[0]<30*k&&['all','live','wide','tactic'].includes(view))setFollow(nearest[1]);else play()
 }
 c.onpointercancel=()=>drag=null
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('screen').classList.contains('max'))return expand()
  if(e.key==='Escape')return exit()
  if(e.target.tagName==='SELECT')return
  if(e.code==='Space'){e.preventDefault();play()}
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();seek(now+(e.key==='ArrowLeft'?-.02:.02))}
 })
 new ResizeObserver(()=>layout()).observe(c)
}
window.startReplay=(pages,start,exit)=>{
 if(BUILD.length||!pages?.length)return
 BUILD=pages
 act('exit',exit)
 $('status').textContent='경기장 준비 중…'
 $('field').addEventListener('webglcontextlost',()=>{
   halt();$('status').hidden=false;$('status').textContent='3D 연결이 끊겼습니다. 작전판에서 다시 열어 주세요.'
 })
 try{boot(start,exit)}catch{
   $('status').hidden=false
   $('status').textContent='3D를 열 수 없습니다. WebGL을 지원하는 브라우저에서 열어 주세요.'
 }
}
