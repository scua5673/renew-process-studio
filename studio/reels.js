/* Private reels editor. The media stays on the connected device. */
(async function(){
'use strict'
const root=document.getElementById('reels')
const ctx=parent!==window&&parent.PSVaultReels?.context(window)
if(!ctx||!ctx.current())return
const A=window.PSReelsCore,app=root.firstElementChild
const paths={
 return:'M15 5 8 12l7 7',
 reels:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 9h18M8 3l4 6m3-6 4 6M10 12l5 3-5 3Z',
 camera:'M4 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm12 5 6-4v12l-6-4',
 lock:'M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
 view:'M2 12Q12 -3 22 12 12 27 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 plus:'M12 4v16M4 12h16',x:'M5 5l14 14M19 5 5 19',
 search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 5.5 5 5',
 list:'M8 6h13M8 12h13M8 18h13M3 6h.4M3 12h.4M3 18h.4',
 text:'M5 3h10l4 4v14H5Zm9 0v5h5M8 12h8M8 16h6',
 save:'M4 3h12l5 5v13H3V3Zm3 0v6h9V3M7 21v-8h10v8',
 check:'M4 12l5 5L20 6',pitch:'M2 4h20v16H2ZM12 4v16M2 9h3v6H2m20-6h-3v6h3M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 undo:'M3 11l5-5M3 11l5 5M3 11h11a6 6 0 0 1 6 6v1',
 redo:'M21 11l-5-5m5 5-5 5m5-5H10a6 6 0 0 0-6 6v1',
 grow:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
 back:'M5 5v14M19 5 8 12l11 7Z',next:'M19 5v14M5 5l11 7-11 7Z',play:'M6 4l14 8-14 8Z',pause:'M6 5h4v14H6Zm8 0h4v14h-4Z',
 film:'M3 4h18v16H3Zm4 0v16M17 4v16M3 9h4M3 15h4M17 9h4m-4 6h4M7 12h10',
 caption:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2 6h3m3 0h6M6 15h7m3 0h2',
 shirt:'M8 3a4 4 0 0 0 8 0l6 3-2 6-3-1v10H7V11l-3 1-2-6Z',
 ball:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 8l4 3-1.5 5h-5L8 11Zm0 0V3m4 8 5-2M8 11 3 9m6.5 7L7 20m7.5-4 2.5 4',
 tool:'M4 19 10 4h4l6 15M2 20h20M8 10h8M6 15h12',
 line:'M2 16h5v5H2Zm15-13h5v5h-5ZM7 16l2-2m2-2 1-1m2-2 2-2',
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 down:'M6 9l6 6 6-6',drag:'M12 2v20M2 12h20M9 5l3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
 pencil:'M4 16 16 4a2 2 0 0 1 4 4L8 20l-5 1Zm10-10 4 4',
 ig:'M8 3h8a5 5 0 0 1 5 5v8a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM17.5 6.5v.5',
 library:'M4 4v16m5-16v16m5-15 5 15M3 4h2M8 4h2',
 people:'M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20q0-6 6-6t6 6m2-16a4 4 0 0 1 0 8m1 3q5 0 5 5',
 upload:'M12 16V3M7 8l5-5 5 5M3 15v5h18v-5'
}
const ic=name=>'<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" fill="'+(['play','pause','back','next'].includes(name)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function btn(act,label,icon='',v='',on=null,cls=''){
 return '<button type="button" class="'+cls+'" data-act="'+act+'" data-v="'+esc(v)+'"'+(on===null?'':' aria-pressed="'+on+'"')+'>'+(icon?ic(icon):'')+esc(label)+'</button>'
}
const limit=(v,lo,hi)=>Math.min(hi,Math.max(lo,v))
const clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0')
const time=n=>clock(n)+'.'+Math.floor((n*10)%10)
const newline=String.fromCharCode(10)
const names={line:'구역선',shirt:'선수',ball:'공',tool:'도구',caption:'자막',post:'게시글'}
const toolset=['shirt','ball','tool','line','caption']
const $=s=>app.querySelector(s),all=s=>Array.from(app.querySelectorAll(s))
const set=(s,v)=>$(s).textContent=v
all('[data-i]').forEach(el=>el.outerHTML=ic(el.dataset.i))
set('.vault-sub',ctx.subtitle)
for(const [index,tab] of ctx.tabs.entries()){
 const el=document.createElement('button')
 el.type='button';el.textContent=tab.label
 if(tab.active){el.setAttribute('aria-current','page');el.disabled=true}
 else{el.dataset.act='vault';el.dataset.v=index}
 $('.vault-tabs').appendChild(el)
}
const film=$('.source video'),field=$('.board .field'),panel=$('.media>.inspector'),popup=$('.overlay'),shelf=$('.shelf'),search=$('.search input'),shade=$('.shade'),range=$('.tracks input')
const store=A.storage(ctx.account,ctx.current)
const times=window.PSReelTimes
const rows=window.PSClubCatalog.filter(c=>Object.hasOwn(times,c.code)).sort((a,b)=>a.ideaOrder-b.ideaOrder)
const catalog=new Map(rows.map(r=>[r.code,r]))
const recent=new Map(),cache=new Map(),kitCache=new Map()
const kind=r=>r.group==='rondo'?'론도':'게임 형태'
const small=()=>app.clientWidth<590
const types={marker:'마커',cone:'콘',pole:'폴대',dummy:'마네킹',goalH:'골대',minigoal:'미니 골대'}
const narrow=matchMedia('(min-width:590px) and (max-width:1020px) and (pointer:coarse)')
const syncLayout=()=>app.classList.toggle('tablet',narrow.matches||(/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1&&app.clientWidth>=590))
const J=parent.PSJersey
let current,project,sections,section=0,fi=0,t=3,mode='line',sel,scope='all',filter='전체',channel='ig'
let dirty=0,persisted=0,pending,saveTimer,toastTimer,modal='',focus,busy=false,rate=1,playing=false,raf,drag,serial=0,objectURL='',stripVideo,posted=false
let past=[],future=[],view,mac,port,macBusy=0,macNonce,portTimer,macIndex={}
const requests=new Map()
const piece=()=>sections[section],frame=()=>piece().frames[fi],snap=()=>frame().snap
const chosen=()=>sel&&A.object(snap(),sel)
const axes=()=>[piece().ticks[0],piece().ticks.at(-1)]
const objects=(s,k)=>k==='line'?s.drawings:k==='tool'?s.equipment:k==='shirt'?s.players:[s.ball]
function inform(m){clearTimeout(toastTimer);set('.notice',m);$('.notice').hidden=false;toastTimer=setTimeout(()=>$('.notice').hidden=true,3400)}
function error(e){inform(e.message||String(e))}
function guard(fn){return (...args)=>Promise.resolve().then(()=>fn(...args)).catch(error)}
function tagStatus(s){set('.example-count',s)}
function searchRows(follow=false){
 const norm=s=>String(s).normalize('NFC').toLowerCase().replace(/[\s.·-]/g,'').replace(/(\d)v/g,'$1대')
 const text=norm(search.value),state=$('.statusFilter').value
 const list=rows.filter(r=>{
  const status=recent.get(r.code)?.state
  return (filter==='전체'||kind(r)===filter)&&(!state||(state==='미완료'?status!=='수정 완료':state===status))&&norm([r.code,r.club,r.title,r.coach].join(' ')).includes(text)
 })
 set('.shelf-title h2 span',list.length===rows.length?rows.length:list.length+' / '+rows.length)
 $('.items').innerHTML=list.map(r=>{
  const st=recent.get(r.code)?.state||''
  return '<button data-act="drill" data-v="'+r.code+'" aria-label="'+esc(r.code+' '+r.club+' '+r.title+' 편집')+'" aria-pressed="'+(r===current)+'"><img alt="" loading="lazy" src="club-training/'+r.code+'.jpg"><span class="item-info"><b>'+esc(r.club)+'</b><small>'+esc(r.title)+'</small><em>'+r.code.slice(2)+(st?' · '+st:r===current?' · 선택됨':'')+'</em></span></button>'
 }).join('')||'<p class="empty">일치하는 훈련이 없어요.</p>'
 all('.filters button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.v===filter))
 if(follow)$('.items [aria-pressed=true]')?.scrollIntoView({block:'nearest'})
}
function selected(k,index){
 mode=k
 const seq=objects(snap(),k)
 let x=index
 if(x==null)x=k==='line'?seq.findIndex(v=>v.dash):k==='shirt'?seq.findIndex(v=>v.num==='N'):0
 x=Math.max(0,x)
 sel=seq[x]&&k!=='caption'?{kind:k,id:seq[x].id,index:x}:null
}
function history(){
 all('[data-act=undo]').forEach(b=>b.disabled=!past.length)
 all('[data-act=redo]').forEach(b=>b.disabled=!future.length)
}
function snapshot(){return {doc:A.copy(project.doc),section,fi,mode,sel,scope}}
function push(){past.push(snapshot());if(past.length>30)past.shift();future=[];history()}
function changed(){
 dirty++;project.state='편집 중'
 tagStatus('저장 중…');clearTimeout(saveTimer);saveTimer=setTimeout(guard(save),450)
}
function mutate(fn){
 stop();push();fn();changed();refresh()
}
function revert(way){
 stop()
 const [from,to]=way==='undo'?[past,future]:[future,past]
 if(!from.length)return
 to.push(snapshot())
 const x=from.pop()
 project.doc=x.doc;section=x.section;fi=x.fi;mode=x.mode;sel=x.sel;scope=x.scope
 changed();refresh()
}
async function save(){
 clearTimeout(saveTimer)
 if(pending)await pending
 if(!project||dirty===persisted)return
 const ref=project,saved=dirty,code=current.code
 const draft=A.copy(ref)
 A.normalize(draft.doc)
 pending=store.write(code,draft).then(rev=>{
  if(project!==ref)return
  ref.rev=rev;persisted=saved
  recent.set(code,{state:draft.state,at:Date.now()})
  tagStatus(dirty===saved?'이 기기에 저장됨 · '+draft.state:'저장 중…');searchRows()
 }).catch(e=>{tagStatus('저장 실패 · 다시 시도');throw e}).finally(()=>pending=null)
 await pending
 if(dirty!==persisted)await save()
}
function kit(color,num='',base='#fafafa'){
 color=J.hex(color)||'#fafafa';base=J.hex(base)||'#fafafa'
 const key=color+num+base
 if(!kitCache.has(key)){
  const html='<path d="'+J.SHIRT_D+'" fill="'+base+'" stroke="#122338" stroke-width="2"/>'+J.svgText('shirt',{main:base,trim:'#243b57',stroke:'#14283e'})+
   '<path d="'+parent.PSBoardEdit.bibPath()+'" fill="'+color+'" stroke="#263a4e" stroke-width="1"/>'+
   (num?'<text y="5" text-anchor="middle" dominant-baseline="central" font-weight="900" font-size="'+(num==='GK'?15:19)+'" fill="'+(J.lum(color)>.5?'#13253a':'white')+'">'+esc(num)+'</text>':'')
  kitCache.set(key,html)
 }
 return kitCache.get(key)
}
function bib(s,p){return J.hex(p.bib)||J.hex(p.color)||J.hex((p.gk?s.gkColors:s.teamColors)?.[p.team])||'#fafafa'}
function number(p){return p.gk||p.pos==='GK'?'GK':p.num||''}
function roster(s,short=false){
 const counts=new Map()
 for(const p of s.players){
  const color=bib(s,p),num=number(p),key=color+num
  if(!counts.has(key))counts.set(key,{color,num,n:0})
  counts.get(key).n++
 }
 return '<b>'+esc(short?current.space:'총 '+s.players.length+'명')+'</b>'+Array.from(counts.values()).map(({color,num,n})=>'<span><svg class="shirt" viewBox="-25 -22 50 44">'+kit(color)+'</svg>'+(num?esc(num)+' ':'')+n+'</span>').join('')
}
function calcView(frames){
 const pts=[]
 for(let f of frames){let n=f.snap;pts.push(...n.players,n.ball)
 for(let d of n.drawings)pts.push(...d.pts)
 for(let e of n.equipment){
 pts.push(e)
 if(e.mouthWidth){let a=e.rot*Math.PI/180,h=e.mouthWidth*e.scale/2,b=e.mouthDepth*e.scale
 for(let dx of [-h,h])for(let dy of [0,-b])pts.push({x:e.x+dx*Math.cos(a)-dy*Math.sin(a),y:e.y+dx*Math.sin(a)+dy*Math.cos(a)})}
 }}
 const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y),left=Math.min(...xs)-32,top=Math.min(...ys)-32
 let w=Math.max(...xs)-left+32,h=Math.max(...ys)-top+32,cx=left+w/2,cy=top+h/2
 w=Math.max(w,1.34*h);h=Math.max(h,w/2.13)
 return {x:cx-w/2,y:cy-h/2,w,h}
}
function draw(s,clean=false){
 const box=[view.x,view.y,view.w,view.h].join(' ')
 const active=!clean&&!playing&&sel&&A.object(s,sel)
 const tag=(k,i)=>clean?'':' data-obj="'+k+'" data-v="'+i+'"'
 const ring='<circle r="30" stroke="#a8eaff" stroke-width="3" stroke-dasharray="6 4" fill="#69bcff44"/>'
 const lines=s.drawings.map((l,i)=>{
  const path='M'+l.pts.map(p=>p.x+','+p.y).join('L')+(l.closed?'Z':'')
  const handles=l===active?l.pts.map((p,j)=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="8" fill="#1487ed" stroke="white" stroke-width="3" data-vertex="'+j+'"/>').join(''):''
  return '<g'+tag('line',i)+' fill="none"><path d="'+path+'" stroke="'+(active===l?'#b7edff':J.hex(l.color)||'#fff')+'" stroke-width="'+(active===l?5:3.6)+'" '+(l.dash?'stroke-dasharray="12 9"':'')+'/><path d="'+path+'" stroke="transparent" stroke-width="21"/>'+handles+'</g>'
 }).join('')
 const eq=s.equipment.map((p,i)=>{
  if(!Object.hasOwn(types,p.team))return ''
  const tr=parent.PSPracticeBoard.goalTransform(p)||'translate('+p.x+' '+p.y+') rotate('+(p.rot||0)+') scale('+(p.scale||1)+')'
  return '<g'+tag('tool',i)+' transform="'+esc(tr)+'" color="'+(J.hex(p.color)||'#fff')+'">'+(active===p?ring:'')+'<circle r="18" fill="transparent"/>'+parent.equipSVGInner(p.team)+'</g>'
 }).join('')
 const z=limit(s.tokenScale*1.62,.52,1.15)
 const shirts=s.players.map((p,i)=>'<g'+tag('shirt',i)+' transform="translate('+p.x+' '+p.y+') scale('+z*(p.scale||1)+')">'+(p===active?ring:'')+kit(bib(s,p),number(p),s.teamColors?.[p.team])+'</g>').join('')
 const ball='<g'+tag('ball',0)+' transform="translate('+s.ball.x+' '+s.ball.y+') scale('+z+')">'+(active===s.ball?ring:'')+'<circle r="11" fill="white" stroke="#15283a" stroke-width="1.6"/><path fill="#172439" d="M0-5 5-1 3 4H-3L-5-1ZM-5-9 0-7 5-9 0-11ZM-11-4-7-3-7 2-11 4ZM11-4 7-3 7 2 11 4ZM-8 7-4 6-3 11ZM8 7 4 6 3 11Z"/></g>'
 return '<svg role="img" aria-label="'+esc(current.club)+' 작전판" viewBox="'+box+'">'+lines+eq+shirts+ball+'</svg>'
}
function controls(){
 const options=(k,label,choices,value)=>'<label class="choice"><select data-choice="'+k+'" aria-label="'+label+'">'+choices.map(([v,n])=>'<option value="'+v+'"'+(v===value?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select>'+ic('down')+'</label>'
 const row=(txt,html)=>'<div class="prop-row"><span>'+txt+'</span>'+html+'</div>'
 const dual=(a,choices,v)=>'<div class="dual">'+choices.map(([val,n])=>btn(a,n,'',val,v===val)).join('')+'</div>'
 const o=chosen(),s=snap()
 const title='<div class="prop-title">'+ic(mode)+'<b>'+names[mode]+'</b>'+(['tool','line'].includes(mode)&&o?btn('remove','삭제','trash'):'')+'</div>'
 if(mode==='caption')return title+'<textarea class="caption-edit" maxlength="80" aria-label="장면 자막">'+esc(frame().cap||'')+'</textarea>'+row('자막 적용',dual('capscope',[['once','이 장면'],['part','같은 자막 구간']],scope))+'<div class="prop-copy">'+btn('caption-save','자막 적용','check')+'</div>'
 let html=''
 if(mode==='line')html=row('구역선',btn('addline','새 선','plus')+(o?dual('dash',[['d','점선'],['s','실선']],o.dash?'d':'s'):''))
 if(mode==='tool')html=row('도구',options('equip','도구 선택',s.equipment.map((e,i)=>[i,types[e.team]+' '+(i+1)]),sel?.index)+btn('addtool','추가','plus'))
 if(mode==='shirt'&&o){
  const palette=Array.from(new Set(s.players.map(v=>bib(s,v)).concat(['#ffffff','#ffdb44','#ff6164','#67c6ff']))).slice(0,5)
  html=row('조끼','<div class="palette">'+palette.map((c,i)=>'<button data-act="color" aria-label="조끼 색 '+(i+1)+'" data-v="'+c+'" aria-pressed="'+(bib(s,o)===c)+'"><i style="background:'+c+'"></i></button>').join('')+'</div>')+row('역할',dual('role',[['','필드'],['GK','GK'],['N','N']],number(o)))
 }
 if(mode==='ball')html=row('공 위치',btn('attach','가까운 선수 발밑','shirt','','','border'))
 return title+html+row('적용 범위',options('scope','적용 범위',[['once','이 장면만'],['part','현재 구간'],['all','전체 장면']],scope))+'<div class="prop-copy">'+ic('drag')+'작전판에서 선택한 항목을 끌어 옮기세요.</div>'
}
function props(){
 panel.innerHTML=controls()
 if(modal==='tools')$('.overlay .inspector').innerHTML=controls()
 const tools=k=>btn(k==='post'?'post':'tool',names[k],k==='post'?'text':k,k,mode===k)
 $('.toolbox').innerHTML=toolset.map(tools).join('')
 $('.touch-tools').innerHTML=[...toolset,'post'].map(tools).join('')
 history()
}
function paint(){
 field.innerHTML=draw(snap())
 $('.board .roster').innerHTML=roster(snap())
 $('.touch-cap button').innerHTML=ic('caption')+esc(frame().cap||'자막 입력')
 all('.segments button').forEach((b,i)=>b.setAttribute('aria-pressed',i===fi))
 set('.which',(small()?'':'장면 ')+(fi+1)+' / '+piece().frames.length)
}
function tracks(){
 const {ticks,frames}=piece(),[a,b]=axes()
 $('.ticks').innerHTML=Array.from({length:6},(_,i)=>'<span>'+time(a+(b-a)*i/5)+'</span>').join('')
 $('.segments').innerHTML=frames.map((f,i)=>'<button aria-label="'+(i+1)+'번 장면" data-act="scene" data-v="'+i+'" style="flex:'+Math.max(.2,ticks[i+1]-ticks[i])+'">'+(i+1)+'</button>').join('')
 const cuts=frames.map((f,i)=>!i||f.cap!==frames[i-1].cap?i:-1).filter(i=>i>=0)
 $('.phrases').innerHTML=cuts.map((i,j)=>{
  const label=esc(frames[i].cap||'자막')
  return '<button title="'+label+'" aria-label="'+label+' 자막 수정" data-act="phrase" data-v="'+i+'" style="flex:'+(ticks[cuts[j+1]??frames.length]-ticks[i])+'"><span>'+label+'</span></button>'
 }).join('')
 range.max=b;range.min=a
 const drop=$('.section')
 drop.hidden=sections.length<2
 drop.innerHTML=sections.map((v,i)=>'<option value="'+i+'">구간 '+(i+1)+'</option>').join('')
 drop.value=section
}
function clockAt(sec){
 t=sec;range.value=t
 const [a,b]=axes()
 $('.needle').style.left=limit((t-a)/(b-a)*100,0,100)+'%'
 set('.stamp b',time(t));set('.stamp span','/ '+time(b))
}
function seek(value,scrub=false){
 const [a,b]=axes(),{ticks,frames}=piece()
 const sec=limit(value,a,b)
 fi=limit(ticks.findLastIndex(x=>x<=sec+.0001),0,frames.length-1)
 if(sel&&!chosen())selected(mode)
 clockAt(sec)
 if(film.readyState)film.currentTime=Math.min(film.duration-.04,sec)
 paint();props()
 if(scrub)interpolate()
}
function interpolate(){
 const {frames,ticks}=piece(),f=frames[fi]
 const hold=+frames[0].__hold||0
 const frac=limit((t-ticks[fi]-hold)/Math.max(.001,ticks[fi+1]-ticks[fi]-hold),0,1)
 field.innerHTML=draw(A.angle(f,frames[fi+1],frac,parent._curvePt),true)
}
function stop(){
 playing=false;cancelAnimationFrame(raf);film.pause()
 $('.play').innerHTML=ic('play');$('.play').setAttribute('aria-label','재생')
 if(project)paint()
}
async function play(){
 if(playing){stop();return}
 const [a,b]=axes()
 if(t>=b-.025)seek(a)
 playing=true
 $('.play').innerHTML=ic('pause');$('.play').setAttribute('aria-label','일시 정지')
 let withVideo=!!objectURL&&film.readyState>0&&film.duration>t
 if(withVideo){film.playbackRate=rate;film.currentTime=t;try{await film.play()}catch{withVideo=false}}
 const t0=performance.now(),at=t
 function run(now){
  if(!playing)return
  if(!ctx.current()||document.hidden||!parent.frameElement?.getClientRects().length){stop();return}
  const next=withVideo?film.currentTime:at+(now-t0)/1000*rate
  if(next>=b-.01||withVideo&&film.ended){stop();seek(b);return}
  clockAt(next)
  const i=piece().ticks.findLastIndex(x=>x<=next)
  if(fi!==i&&i>=0){fi=i;if(!chosen())selected(mode);paint();props()}
  interpolate();raf=requestAnimationFrame(run)
 }
 raf=requestAnimationFrame(run)
}
function refresh(){
 sections=A.timeline(project.doc,times[current.code])
 view=calcView(piece().frames)
 if(!chosen())selected(mode)
 tracks();seek(piece().ticks[fi])
}
function close(){
 shade.hidden=true;popup.hidden=true;popup.replaceChildren();shelf.classList.remove('drawer')
 $('.work').inert=$('.brandbar').inert=shelf.inert=false
 modal='';if(focus?.isConnected)focus.focus({preventScroll:true})
}
function show(type,title,html){
 stop();if(!modal)focus=document.activeElement;modal=type
 shade.hidden=false;popup.hidden=false;shelf.classList.remove('drawer')
 $('.work').inert=$('.brandbar').inert=shelf.inert=true
 popup.setAttribute('role','dialog');popup.setAttribute('aria-label',title);popup.setAttribute('aria-modal','true')
 popup.innerHTML='<div class="overlay-head"><h2>'+esc(title)+'</h2><button data-act="exit" aria-label="닫기">'+ic('x')+'</button></div>'+html
 popup.scrollTop=0;popup.querySelector('button').focus({preventScroll:true})
}
function selectTool(k,i,open=true){
 stop();selected(k,i)
 scope=['shirt','ball','caption'].includes(k)?'once':'part'
 props();paint()
 if(small()&&open)show('tools','작전판 편집','<div class="inspector">'+controls()+'</div><div class="modal-actions">'+btn(k==='caption'?'caption-save':'exit','적용','check','',null,'done')+'</div>')
}
const host='http://127.0.0.1:49328'
function unplug(){
 clearTimeout(portTimer);port?.close();port=null
 for(const job of requests.values())job.fail(Error('Mac과의 연결이 끊어졌어요.'))
 requests.clear();macIndex={};set('.admin span','영상 연결');$('.admin').classList.remove('connected');$('.admin').setAttribute('aria-label','영상 연결')
}
function ask(type,payload={}){
 if(!port||!mac||mac.closed){unplug();return Promise.reject(Error('Mac을 먼저 연결하세요.'))}
 const seq=++macBusy
 return new Promise((ok,fail)=>{
  const timeout=setTimeout(()=>{requests.delete(seq);fail(Error('Mac 응답이 늦습니다. 연결을 확인하세요.'))},35000)
  requests.set(seq,{ok:x=>{clearTimeout(timeout);ok(x)},fail:e=>{clearTimeout(timeout);fail(e)}})
  port.postMessage({seq,type,...payload})
 })
}
function connect(){
 const note=port?'이 Mac의 영상과 저장한 설계를 훈련별로 불러옵니다.':'Mac에서 릴스 작업실을 실행한 뒤 연결하세요. 다음 창에서 허용하면 선택한 훈련의 영상만 불러옵니다.'
 show('connect','영상 연결','<div class="attach">'+ic('camera')+'<b>프로세스 스튜디오 · Mac</b><p class="note">'+note+'</p>'+btn('pair',port?'Mac 다시 연결':'Mac 연결','camera','',null,'done')+'</div><div class="attach">'+ic('film')+'<b>이 기기에서 선택</b><p class="note">여러 편은 PS006.mp4처럼 훈련 번호로 연결합니다. 한 편은 현재 훈련에 연결합니다. 영상은 이 기기에만 저장됩니다.</p>'+btn('pick','영상 파일 선택','plus','',null,'border')+'</div><p class="note">영상 없이도 130편의 작전판, 설계와 게시글을 편집할 수 있어요.</p>')
}
function pair(){
 unplug()
 macNonce=crypto.randomUUID()
 mac=window.open(host+'/#vault-'+macNonce,'_blank','popup,width=520,height=500')
 if(!mac){inform('Mac 연결 창을 열 수 없어요. 팝업 허용을 확인하세요.');return}
 portTimer=setTimeout(()=>{if(!port)inform('Mac에서 릴스 작업실을 실행한 후 다시 연결하세요.')},28000)
}
window.addEventListener('message',guard(async e=>{
 if(!ctx.current()||!macNonce||e.source!==mac||e.origin!==host||e.data?.type!=='ps-reels-link'||e.data.key!==macNonce||!e.ports[0])return
 macNonce=null;clearTimeout(portTimer);port=e.ports[0]
 port.onmessage=ev=>{
  const {seq,error,data}=ev.data||{},job=requests.get(seq)
  if(!job)return
  requests.delete(seq)
  if(error||!ctx.current())job.fail(Error(error||'계정이 바뀌었어요.'));else job.ok(data)
 }
 const result=await ask('index')
 if(!rows.every(r=>result.codes.includes(r.code)))throw Error('이 Mac에 훈련 자료가 부족해요.')
 macIndex=result.saved
 set('.admin span','Mac 연결됨');$('.admin').classList.add('connected');$('.admin').setAttribute('aria-label','Mac 연결됨');close()
 await load(current.code)
 inform('Mac 영상 130편을 연결했어요.')
}))
function disconnectVideo(){
 stripVideo?.pause();stripVideo?.removeAttribute('src');stripVideo=null
 film.pause();film.removeAttribute('src');film.load()
 if(objectURL)URL.revokeObjectURL(objectURL)
 objectURL='';$('.source').classList.remove('ready');$('.pictures').classList.remove('ready')
 $('.linkFilm').hidden=false;$('.linkFilm').textContent=port?'영상 불러오는 중…':'영상 연결'
}
function fitVideo(el){
 const h=times[current.code].h
 el.style.setProperty('--aspect',el.videoWidth===900&&el.videoHeight===1600?900/h:el.videoWidth/el.videoHeight)
 if(Math.abs(el.videoWidth/el.videoHeight-9/16)<.002&&el.dataset.reel==='true'){
  el.style.height=(160000/h)+'%';el.style.top=((h-750)/h*100)+'%';el.style.objectFit='fill'
  el.parentElement.style.aspectRatio='900 / '+h
 }else{
  el.style.height='100%';el.style.top='0';el.style.objectFit='contain';el.parentElement.style.aspectRatio=''
 }
}
function strip(){
 stripVideo?.pause();stripVideo?.removeAttribute('src')
 if(!objectURL)return
 const el=stripVideo=document.createElement('video'),[start,end]=axes()
 const cn=$('.pictures canvas'),gc=cn.getContext('2d')
 el.muted=true;el.playsInline=true;el.preload='auto'
 let i=0
 const next=()=>{if(el===stripVideo&&i<12)el.currentTime=Math.min(el.duration-.05,start+(end-start)*(i+.3)/12)}
 gc.clearRect(0,0,960,54)
 el.onloadedmetadata=next
 el.onseeked=()=>{
  if(el!==stripVideo||i>=12)return
  const cut=film.dataset.reel==='true',scale=el.videoHeight/1600
  const h=times[current.code].h
  gc.drawImage(el,0,cut?(750-h)*scale:0,el.videoWidth,cut?h*scale:el.videoHeight,80*i,0,80,54)
  $('.pictures').classList.add('ready')
  i++
  if(i<12&&el.currentTime<el.duration-.08)next()
  else{el.removeAttribute('src');el.load();stripVideo=null}
 }
 el.src=objectURL
}
async function media(code,gen){
 try{
  const movie=port?await ask('movie',{code}):await store.read('movie',code)
  if(gen!==serial||!ctx.current()||!movie)return
  if(!(movie instanceof Blob))throw Error('영상 파일을 다시 연결하세요.')
  objectURL=URL.createObjectURL(movie)
  film.dataset.reel=String(!!port||/^PS\d{3}\.mp4$/i.test(movie.name||''))
  film.onloadedmetadata=()=>{
   if(gen!==serial)return
   fitVideo(film);film.currentTime=Math.min(film.duration-.04,t)
   $('.linkFilm').hidden=true;$('.source').classList.add('ready');strip()
  }
  film.onerror=()=>{if(gen===serial){disconnectVideo();inform('이 영상은 재생할 수 없어요. 다른 파일을 선택하세요.')}}
  film.src=objectURL
 }catch(e){if(gen===serial){$('.linkFilm').textContent='다시 연결';error(e)}}
}
async function pick(files){
 if(!files.length)return
 const map=new Map()
 for(const file of files){
  const code=file.name.toUpperCase().match(/PS\d{3}/)?.[0]||(files.length===1?current.code:'')
  if(catalog.has(code)&&!map.has(code))map.set(code,file)
 }
 if(!map.size)throw Error('파일명에서 훈련 번호를 찾을 수 없어요.')
 if(!confirm(map.size+'편의 영상 연결을 이 기기에 저장할까요? 기존 연결은 교체됩니다.'))return
 unplug();close()
 let count=0
 for(const [code,file] of map){await store.write(code,null,file);tagStatus('영상 연결 '+(++count)+' / '+map.size)}
 await load(current.code);inform(count+'편을 이 기기에 연결했어요.')
}
function copyText(r,d){
 return [r.question||d.playerReflection,'',r.club+' · '+r.title,'',d.setup,'','훈련 방법',d.method,'','코칭 포인트',d.coaching,'','난이도 조절',d.prog,'','프로세스 스튜디오에서 우리 팀의 인원과 수준에 맞게 훈련을 직접 설계해 보세요.','','#프로세스스튜디오 #축구훈련 #'+r.club.replaceAll(' ','')+(kind(r)==='론도'?' #론도':' #포지션게임')].join(newline).slice(0,2200)
}
async function load(code,forceMac=false){
 if(busy||!catalog.has(code))return
 busy=true;stop()
 $('.work').inert=true
 try{
  await save()
  const r=catalog.get(code)
  let draft=await store.read('draft',code)
  if(!draft||forceMac){
   let m
   if(port)m=await ask('project',{code})
   let doc=m?.drill
   if(!doc){
    const response=await fetch('club-training/'+code+'.json')
    if(!response.ok)throw Error('훈련을 불러올 수 없어요. 다시 시도하세요.')
    doc=await response.json()
   }
   if(doc.tags?.[0]!==code||doc.type!=='train')throw Error('훈련 번호가 다릅니다.')
   draft={doc,posts:{ig:m?.ig??copyText(r,doc),cm:m?.cm??doc.communityCopy??''},rev:draft?.rev||0,state:m?.done?'수정 완료':'',macId:m?.id||'',macRev:m?.rev??null}
  }
  const seq=A.timeline(draft.doc,times[code])
  if(!ctx.current())return
  current=r;project=draft;sections=seq;section=0;fi=0;dirty=persisted=0;past=[];future=[];posted=false;scope='part'
  disconnectVideo()
  set('.club',r.club);set('.group',kind(r)+' · '+code);set('h1',r.title)
  set('.dim','권장 '+r.space)
  selected('line');refresh();searchRows(true)
  if(forceMac){changed();await save()}
  tagStatus(draft.state?'이 기기에 저장됨 · '+draft.state:'이 기기에 자동 저장')
  if(port&&macIndex[code]&&draft.macRev!==macIndex[code].rev)inform('다른 Mac 수정본이 있어요. 설계에서 비교 후 불러오세요.')
  media(code,++serial)
 }finally{busy=false;$('.work').inert=!!modal}
}
function posts(){
 show('post','게시글 수정','<div class="dual">'+btn('channel','인스타그램','ig','ig',channel==='ig')+btn('channel','커뮤니티','people','cm',channel==='cm')+'</div><div class="note">'+(channel==='cm'?'커뮤니티 · 프로세스 아이디어':'@process_football')+'　/　'+esc(current.club)+'</div><textarea class="post-copy" aria-label="게시글 내용" maxlength="'+(channel==='ig'?2200:8000)+'">'+esc(project.posts[channel])+'</textarea><div class="modal-actions">'+btn('save','저장','check','',null,'done')+'</div>')
}
function setup(){
 const fields={setup:'준비물과 권장 크기',method:'훈련 방법',coaching:'코칭 포인트',prog:'난이도 조절',memoQuick:'교대와 메모'}
 show('setup','훈련디자인','<div class="params">'+Object.entries(fields).map(([k,label])=>'<label>'+label+'<textarea data-field="'+k+'" rows="3" maxlength="4000">'+esc(project.doc[k]||'')+'</textarea></label>').join('')+'</div><div class="modal-actions">'+(port&&macIndex[current.code]?btn('restore','Mac 수정본 불러오기','','',null,'border'):'')+btn('export','설계 받기','','',null,'border')+btn('save','저장','check','',null,'done')+'</div>')
}
async function review(done){
 stop()
 if(done){project.state='수정 완료';dirty++}
 await save()
 const r=current,sub=frame().cap||''
 show('review',done?'수정 완료':'릴스 미리보기','<div class="review"><div class="reel"><div class="credit">프로세스 스튜디오로 만들었습니다<small>Made with Process Studio</small></div><div class="film">'+(objectURL?'<video muted playsinline></video>':'<button data-act="connect">영상 연결</button>')+'</div><div class="roster">'+roster(snap(),true)+'</div><div class="field">'+draw(snap(),true)+'</div><b class="sub">'+esc(sub)+'</b></div><div class="dests"><h3>'+esc(r.club+' · '+r.title)+'</h3><p class="note">선택 장면 '+time(t)+' · 9:16</p>'+[['ig','인스타그램','@process_football'],['people','커뮤니티','프로세스 아이디어'],['library','내 보관함','훈련디자인']].map(([icon,name,dest])=>'<div class="target">'+ic(icon)+'<div>'+name+'<small>'+dest+'</small></div></div>').join('')+'<p class="note">이 기기의 수정본입니다. Mac에서 완성 영상과 게시글을 검토하고 별도로 확정해야 공개됩니다.</p></div></div><div class="modal-actions">'+btn('exit','계속 편집','','',null,'border')+btn('post','게시글','text','',null,'border')+btn(port?'transfer':'connect',port?'Mac에서 완성':'영상 연결','','',null,'done')+'</div>')
 const preview=$('.reel video')
 if(preview){preview.dataset.reel=film.dataset.reel;preview.onloadedmetadata=()=>{fitVideo(preview);preview.currentTime=Math.min(preview.duration-.05,t)};preview.src=objectURL}
}
async function transfer(){
 if(!port||busy)return
 if(!confirm(current.code+' 한 편의 설계와 게시글을 Mac 작업실에 저장하고 완성 영상을 만들까요? 공개·예약은 하지 않습니다.'))return
 busy=true
 try{
  await save()
  const result=await ask('transfer',{code:current.code,id:project.macId,rev:project.macRev,doc:A.normalize(A.copy(project.doc)),ig:project.posts.ig,cm:project.posts.cm})
  project.macId=result.id;project.macRev=result.rev;project.state='수정 완료';dirty++;await save()
  close();inform('Mac 작업실에서 완성 영상을 확인하세요.');mac.focus();unplug()
 }finally{busy=false}
}
function add(kind,type){
 const x=Math.round(view.x+view.w/2),y=Math.round(view.y+view.h/2)
 const id=Date.now()
 const target=scope==='all'?sections.flatMap(p=>p.frames):scope==='part'?piece().frames:[frame()]
 mutate(()=>{
  for(const f of target){
   if(kind==='line')f.snap.drawings.push({type:'poly',pts:[{x:x-65,y},{x:x+65,y}],dash:true,color:'#ffffff',lw:1.15,closed:false,id,op:1,fillStyle:'none'})
   else f.snap.equipment.push({id,x,y,team:type,scale:1,rot:0,color:'#ffcf37',...(/goal/i.test(type)?{anchor:'mouth',mouthWidth:type==='minigoal'?46:92,mouthDepth:type==='minigoal'?15:32}:{})})
  }
  selected(kind,objects(snap(),kind).length-1)
 })
}
function editCaption(){
 const field=modal==='tools'?$('.overlay .caption-edit'):$('.media .caption-edit')
 if(!field||field.value===frame().cap)return
 const from=frame().cap,value=field.value
 mutate(()=>{
  if(scope==='part'){
   const seq=piece().frames
   let lo=fi,hi=fi
   while(lo>0&&seq[lo-1].cap===from)lo--
   while(hi<seq.length-1&&seq[hi+1].cap===from)hi++
   for(let i=lo;i<=hi;i++)seq[i].cap=value
  }else frame().cap=value
 })
}
function transferFile(){
 const doc=A.normalize(A.copy(project.doc))
 const url=URL.createObjectURL(new Blob([JSON.stringify({drills:[doc]})],{type:'application/json'}))
 const link=document.createElement('a');link.href=url;link.download=current.code+'-훈련설계.json';link.click()
 setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function update(fn){if(chosen())mutate(()=>A.apply(project.doc,section,fi,scope,sel,fn))}
function editField(el){
 if(el.matches('.post-copy'))project.posts[channel]=el.value
 else if(el.dataset.field){
  const k=el.dataset.field
  if(!['setup','method','coaching','prog','memoQuick'].includes(k))return
  project.doc[k]=el.value
  if(k==='method')project.doc.spDesc=el.value
 }else return
 changed()
}
app.addEventListener('input',e=>{
 const el=e.target
 if(el===range){stop();seek(+range.value,true);return}
 if(el===search){searchRows();$('.items').scrollTop=0;return}
 editField(el)
})
app.addEventListener('change',guard(async e=>{
 const el=e.target
 if(el.matches('.movies')){const files=Array.from(el.files);el.value='';await pick(files)}
 if(el.matches('.statusFilter'))searchRows()
 if(el.matches('.section')){stop();section=+el.value;fi=0;selected(mode);refresh();strip()}
 if(el.dataset.choice==='scope'){scope=el.value;props()}
 if(el.dataset.choice==='equip')selectTool('tool',+el.value,false)
 if(el.matches('.caption-edit'))editCaption()
}))
app.addEventListener('click',guard(async e=>{
 const el=e.target.closest('[data-act]')
 if(!el||busy||!ctx.current())return
 const {act:a,v}=el.dataset
 if(a==='leave')return leave()
 if(a==='vault')return leave(Number(v))
 if(a==='exit')return close()
 if(a==='list'){
  stop();focus=el;modal='list';shade.hidden=false;shelf.classList.add('drawer')
  $('.work').inert=$('.brandbar').inert=true;searchRows(true);$('.close-list').focus();return
 }
 if(a==='drill'){close();await load(v);return}
 if(a==='filter'){filter=v;searchRows();$('.items').scrollTop=0;return}
 if(a==='play')return play()
 if(a==='speed'){rate=rate===1?1.25:rate===1.25?1.5:rate===1.5?0.75:1;stop();el.textContent=rate+'×';return}
 if(a==='next'||a==='back'){stop();seek(piece().ticks[limit(fi+(a==='back'?-1:1),0,piece().frames.length-1)]);return}
 if(a==='scene'||a==='phrase'){stop();seek(piece().ticks[+v]);if(a==='phrase')selectTool('caption');return}
 if(a==='connect')return connect()
 if(a==='pick')return $('.movies').click()
 if(a==='pair')return pair()
 if(a==='transfer')return transfer()
 if(a==='restore'){
  if(!confirm('이 기기의 수정본을 Mac에 저장된 같은 훈련으로 교체할까요?'))return
  close();await load(current.code,true);return
 }
 if(a==='export')return transferFile()
 if(a==='setup')return setup()
 if(a==='big'){
  if(!objectURL)return connect()
  show('big','훈련 영상','<div class="enlarged"><video playsinline controls></video></div>')
  const mv=$('.enlarged video');mv.src=objectURL;mv.onloadedmetadata=()=>mv.currentTime=t;return
 }
 if(a==='save'){
  if(!dirty&&!project.rev)changed()
  await save();close();inform(current.code+' 수정본을 이 기기에 저장했어요.');return
 }
 if(a==='post'||a==='channel'){if(v)channel=v;posts();return}
 if(a==='review'||a==='complete')return review(a==='complete')
 if(a==='undo'||a==='redo')return revert(a)
 if(a==='tool'||a==='caption')return selectTool(a==='caption'?'caption':v)
 if(a==='capscope'){scope=v;props();return}
 if(a==='caption-save'){editCaption();close();return}
 if(a==='remove'&&chosen()){
  mutate(()=>{A.remove(project.doc,section,fi,scope,sel);selected(mode)})
  if(modal)close();inform('삭제했어요. 실행 취소로 되돌릴 수 있어요.');return
 }
 if(a==='addline'){add('line');close();return}
 if(a==='addtool'){
  show('tools-add','훈련 도구 추가','<div class="tools-add">'+Object.keys(types).map(k=>btn('equip',types[k],'plus',k,null,'border')).join('')+'</div>');return
 }
 if(a==='equip'&&Object.hasOwn(types,v)){add('tool',v);close();return}
 if(a==='dash')return update(o=>o.dash=v==='d')
 if(a==='role')return update(o=>{o.num=v;o.gk=v==='GK';o.pos=o.gk?'GK':''})
 if(a==='color')return update(o=>o.bib=J.hex(v))
 if(a==='attach')return update((ball,s)=>{
  const player=s.players.slice().sort((p,q)=>Math.hypot(p.x-ball.x,p.y-ball.y)-Math.hypot(q.x-ball.x,q.y-ball.y))[0]
  ball.x=player.x;ball.y=player.y+s.tokenScale*20
 })
}))
shade.onclick=close
field.onpointerdown=e=>{
 const item=e.target.closest('[data-obj]')
 if(!item||e.button!==0||drag)return
 const matrix=field.querySelector('svg').getScreenCTM()
 const vertex=Number(e.target.dataset.vertex??-1)
 const before=scope,kind=item.dataset.obj
 const preserve=mode===kind
 selectTool(kind,+item.dataset.v,false)
 if(preserve)scope=before
 props()
 drag={id:e.pointerId,vertex,x:e.clientX,y:e.clientY,sx:matrix.a,sy:matrix.d,moved:false}
 field.setPointerCapture(e.pointerId);e.preventDefault()
}
field.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(!drag.moved&&Math.hypot(dx,dy)<4)return
 if(!drag.moved){push();drag.moved=true}
 const box=field.getBoundingClientRect()
 if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)return
 A.move(project.doc,section,fi,scope,sel,dx/drag.sx,dy/drag.sy,drag.vertex)
 drag.x=e.clientX;drag.y=e.clientY;field.innerHTML=draw(snap())
}
field.onpointercancel=field.onlostpointercapture=field.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return
 const moved=drag.moved;drag=null
 if(moved){changed();refresh()}
 else if(small()&&e.type==='pointerup')selectTool(mode,sel?.index)
}
async function leave(index){stop();await save();unplug();disconnectVideo();store.close();ctx.close(index)}
window.leaveEditor=guard(leave)
addEventListener('pagehide',()=>{stop();unplug();disconnectVideo();store.close()})
addEventListener('beforeunload',e=>{if(dirty!==persisted){e.preventDefault();e.returnValue=''}})
addEventListener('keydown',guard(async e=>{
 if((e.metaKey||e.ctrlKey)&&e.key==='s'){e.preventDefault();await save();return}
 if(e.key==='Escape'){e.preventDefault();if(modal)close();else await leave();return}
 if(modal||busy||/INPUT|SELECT|BUTTON|TEXTAREA/.test(e.target.tagName))return
 if(e.key===' '){e.preventDefault();await play()}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();stop();seek(piece().ticks[limit(fi+(e.key==='ArrowLeft'?-1:1),0,piece().frames.length-1)])}
 if((e.metaKey||e.ctrlKey)&&e.key==='z'){e.preventDefault();revert(e.shiftKey?'redo':'undo')}
}))
document.body.classList.toggle('fmdark',parent.document.body.classList.contains('fmdark'))
syncLayout()
addEventListener('resize',()=>{syncLayout();if(project)paint()})
const statuses=await store.read('status')
for(const entry of statuses)recent.set(entry.id,entry)
const last=statuses.sort((a,b)=>b.at-a.at).find(v=>catalog.has(v.id))
root.hidden=false;document.getElementById('welcome').hidden=true
searchRows();await load(last?.id||'PS006')
})().catch(e=>{
 const msg=document.getElementById('welcome')
 msg.hidden=false;msg.textContent='작업실을 여는 중 오류가 발생했어요. '+e.message
 const b=document.createElement('button');b.textContent='보관함으로 돌아가기';b.onclick=()=>parent.PSVaultReels?.context(window)?.close();msg.append(b)
})
