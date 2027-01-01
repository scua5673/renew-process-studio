// Scoped to this board frame. Load with the mobile controls so the editor
// rules follow the base board styles, including on a resize into mobile.
(()=>{
 const style=document.createElement('style')
 style.textContent=`
.ph-ui,.ph-ui *{box-sizing:border-box}
.ph-ui{font:500 14px/1.4 var(--ps-font);letter-spacing:-.025em;color:#14213d}
.ph-ui[hidden],body:not(.hand) .ph-ui{display:none!important}
.ph-ui button{cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;min-height:44px;border:0;border-radius:12px;color:#152643;background:#eff2f8;font:650 14px/1.2 var(--ps-font);white-space:nowrap;touch-action:manipulation;padding:0 12px}
.ph-ui button:active{filter:brightness(.91)}
.ph-ui button:disabled{opacity:.4}
.ph-ui .ph-primary,.ph-ui .ph-current,.ph-ui .ph-active{background:#152442;color:white}
.ph-ui .ph-danger{color:#b02939;background:#fff0ee}
/* Extend only the live navy background. Keep the lines, hit targets and export bounds intact. */
body.hand:not(.editing):not(.bc-tilt3d) #boardStage #board #navySurface>rect{
 x:-1600px;y:-1600px;width:${W+3200}px;height:${H+3200}px
}
body.hand.ph-edit #editorModal.on #editorBoardWrap #trainingStrip.on{display:none!important}
body.hand #phTrain{display:flex;align-items:center;flex:0 0 auto;gap:6px;background:#f4f6fa;padding:7px 8px;width:100%;min-width:0}
#phTrain button{background:white;border:1px solid #e3e7ef;padding:0 10px;font-size:13px}
#phTrain .ph-current{flex:1;min-width:0;background:#142342;color:white;border:none;justify-content:space-between}
.ph-ui strong{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}
#phTrain .ph-count{font-size:12px;color:#dae5ff;font-variant-numeric:tabular-nums}
#phTrain .ph-more{font-size:14px;min-width:44px;padding:0}
@media(max-width:365px){body.hand #phTrain{gap:4px;padding-inline:4px}#phTrain button{padding-inline:6px;font-size:12px}}
#phDrawer,#phTools,#phZoom,#phRestore{position:fixed;z-index:11110;box-shadow:0 3px 24px #13284927;background:white}
#phDrawer{inset:auto 0 0;border-radius:20px 20px 0 0;padding:8px 16px 16px;max-height:65dvh;overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
.ph-head{display:flex;align-items:center;gap:10px;justify-content:space-between;font-size:16px;margin-bottom:6px}
.ph-head .ph-close{font-size:13px;background:transparent;color:#425678;padding-right:5px}
.ph-row{display:grid;grid-template-columns:minmax(0,1fr) 64px 64px;gap:9px;margin-bottom:10px}
.ph-label{display:flex;flex-direction:column;min-width:0;gap:4px;color:#425571;font-size:12px;font-weight:600}
#phDrawer :is(input,textarea){border:1px solid #dce2ed;background:#f8f9fc;color:#14213d;border-radius:10px;padding:9px;font:500 16px/1.3 var(--ps-font);min-height:44px;min-width:0;width:100%;resize:none}
#phDrawer :is(input,textarea):focus{outline:2px solid #6c85bb;background:white}
.ph-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ph-sessions{position:relative;display:grid;grid-template-columns:minmax(0,1fr);gap:6px;max-height:min(44dvh,max(50px,65dvh - 128px));overflow:auto;overscroll-behavior:contain}
.ph-sessions button{min-width:0;min-height:52px;justify-content:start;gap:12px}
.ph-session-tools{display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) minmax(0,1.2fr);gap:6px;padding-top:10px}
.ph-session-tools button{padding:0 3px;font-size:13px}
.ph-index,.ph-time{font-size:12px;opacity:.8;flex-shrink:0}
.ph-time{margin-left:auto}
#phTools{display:flex;align-items:center;inset:auto 10px 10px 80px;border-radius:18px;padding:4px;gap:3px;border:1px solid #dae1ee}
#phTools button{font-size:13px;padding-inline:10px}
#phTools .ph-mode{flex:1;min-width:0;white-space:normal;overflow-wrap:anywhere;color:#16386c;background:#e8effc}
#phTools .ph-undo{background:transparent}
body.hand[data-hand-side=left] #phTools{flex-direction:row-reverse}
body.hand[data-hand-side=right] #phTools{left:10px;right:80px}
@media(max-width:355px){#phTools{left:72px;right:5px}#phTools button{padding-inline:6px;font-size:12px}}
@media(max-width:355px){body.hand[data-hand-side=right] #phTools{left:5px;right:72px}}
#phZoom{top:9px;right:10px;border-radius:13px}
.ph-edit #phZoom{top:65px}
#phZoom button{font-size:12px}
#phRestore{inset:auto 14px 80px;display:flex;align-items:center;justify-content:space-between;background:#132343;color:white;border-radius:14px;padding:5px 6px 5px 15px}
#phRestore button{background:#fff;color:#132343}
.ph-from{filter:drop-shadow(0 0 7px #ffbe22) drop-shadow(0 0 3px white)}
body.hand[data-hand=notes] #editorModal.on .modal-head #editorDone{display:none!important}
body.hand .ps-selection-menu .ps-sm-body{display:flex;flex-flow:column}
body.hand .ps-selection-menu .ps-sm-body>*{flex-shrink:0}
body.hand .ps-sm-body .ps-sm-photo{order:2}
body.hand .ps-sm-body :is(.ps-sm-bibs,.ps-sm-size,.ps-sm-more){order:1}
body.hand .ps-sm-identity #nameCtl{grid-column:1/2!important}
body.hand .ps-sm-identity #numCtl{grid-column:2/3!important}
body.hand .ps-sm-identity #posCtl{grid-column:3/4!important}
body.hand .ps-sm-identity :is(#nameInput,#numInput,#posSel){min-width:0!important;width:100%!important}
body.hand .ps-sm-identity[data-pos=true]{grid-template-columns:minmax(0,1fr) 56px min(27vw,104px)}
body.hand #phColors:not([hidden]){display:flex;align-items:center;justify-content:space-between;margin:-5px 0 8px;color:#455679;font-size:12px}
body.hand #phColors button{flex:1;min-width:0;max-width:48px;padding:0!important;background:transparent!important}
body.hand #phColors button::before{content:'';width:25px;height:25px;background:var(--ph-color);box-shadow:inset 0 0 0 1px #12264822;border-radius:50%}
body.hand #phColors button[aria-pressed=true]::before{outline:2px solid #13294a;outline-offset:2px}
/* Leave the goal line available to the thumb on shorter phones. */
html body.hand.ph-edit:not(.ps-selection-open)[data-hand=""] #editorModal.on #editorBoardWrap #boardStage:not(.ph-training-fit){
 margin-bottom:clamp(0px,150vw + 212px - 100dvh,76px)!important
}
html body.hand.ph-edit[data-hand=quick] #editorModal.on #editorBoardWrap #boardStage{
 margin-bottom:min(224px,65dvh)!important
}
html body.hand.ph-edit[data-hand=quick] #editorModal.on #editorBoardWrap #boardStage.ph-training-fit{
 margin-bottom:min(232px,65dvh)!important
}
html body.hand.ph-edit.editing #cs-ftoast:not(#_):not(#__){top:66px!important;width:max-content;max-width:88vw;font-size:12px;padding:7px 12px}
body.hand #cs-ftoast:empty{display:none!important}
body.hand #phDrawer .ph-head{touch-action:none}
body.hand #phTrain .ph-add,body.hand #phTrain .ph-import,body.hand #phTrain .ph-more{flex-shrink:0}
body.hand #phDrawer .ph-sessions button{min-height:clamp(44px,10.5dvh,50px)}


/* Keep the filmstrip clear of the thumb button. All original commands still scroll. */
html body.hand #boardStage #animBar.on {
 position:fixed!important;inset:auto 8px 12px 80px!important;
 width:auto!important;max-width:calc(100vw - 88px)!important;transform:none!important;
 padding:5px!important;gap:5px!important;z-index:11000!important;
 background:#fff!important;border:1px solid #dce4ef!important;border-radius:16px!important;
 box-shadow:0 2px 15px #121d3426!important;
 display:flex!important;overflow:auto hidden!important;flex-wrap:nowrap!important;
 align-items:center!important;overscroll-behavior-x:contain;touch-action:pan-x;
}
html body.hand[data-hand-side=right] #boardStage #animBar.on{left:8px!important;right:80px!important}
html body.hand:has(#phTools:not([hidden])) #boardStage #animBar.on {
 bottom:72px!important;left:8px!important;right:8px!important;max-width:calc(100vw - 16px)!important
}
html body.hand #animBar.on>.btn.anim-ico{
 min-width:42px!important;height:42px!important;flex-basis:42px!important;
 color:#192944!important;background:#edf2f9!important;border:none!important
}
html body.hand #animBar.on>.btn.on,html body.hand #animBar.on>#animAdd{
 background:#152443!important;color:#fff!important
}
html body.hand #animBar.on>#animClose{order:-6}
html body.hand #animBar.on>#animPlay{order:-5;background:#dce9ff!important;color:#152748!important}
html body.hand #animBar.on>#animAdd{order:-4}
html body.hand #animBar.on>#animFrames{order:-3;flex:0 0 auto!important;max-width:none!important;min-width:0!important;gap:5px!important}
html body.hand #animBar.on .anim-frame{width:64px!important}


html body.hand #handExtra #phGridToggle{
  display:flex;align-items:center;gap:10px;flex:1 0 100%;min-height:50px;
  background:#f1f4f9;color:#17294a;padding:6px 13px!important;
}
html body.hand #phGridToggle .ph-grid-icon{
  box-sizing:border-box;width:20px;height:20px;border:1px solid currentColor;border-radius:4px;
  background:linear-gradient(90deg,transparent 30%,currentColor 30% 36%,transparent 36% 64%,currentColor 64% 70%,transparent 70%),
  linear-gradient(transparent 30%,currentColor 30% 36%,transparent 36% 64%,currentColor 64% 70%,transparent 70%);
}
#phGridToggle .ph-choice{margin-left:auto;font:600 13px var(--ps-font);color:#526583}
#phGridToggle .ph-track{display:flex;width:40px;border-radius:20px;background:#7a8597;padding:3px;box-sizing:border-box}
#phGridToggle .ph-track:after{content:"";display:block;background:white;border-radius:50%;width:18px;height:18px}
#phGridToggle[aria-pressed=true] .ph-track{justify-content:flex-end;background:#1c3f81}
body.hand #phTools:has(.ph-grid-short) button{padding-inline:7px;min-width:44px}
body.hand #phTools .ph-grid-short{background:#f0f2f6;color:#515f76;gap:4px}
body.hand #phTools .ph-grid-short[aria-pressed=true]{background:#ddf5ef;color:#07594c}
body.hand #phTools .ph-grid-short[aria-pressed=true]::before{content:'✓';font-size:12px}
@media(max-width:355px){
  body.hand #phTools:has(.ph-grid-short) button{padding-inline:4px;font-size:12px}
}
`
 document.head.append(style)
})()
// Phone editor. The shell owns navigation. Use the board's native commands and
// coordinate system so phone edits round-trip through ordinary library files.
window.PSHand = (()=>{
 const el=(tag,cls,label)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(label!=null)node.textContent=label;return node}
 const id=k=>document.getElementById(k)
 const button=(label,action,cls='')=>{
   const b=el('button',cls,label);b.type='button'
   b.onclick=e=>{e.preventDefault();e.stopPropagation();if(allowed())action(e)}
   return b
 }
 const region=(name)=>{let b=el('div','ph-ui');b.id=name;b.hidden=true;document.body.append(b);return b}
 const controls=region('phTools'),drawer=region('phDrawer'),zoomButton=region('phZoom'),restoreBar=region('phRestore')
 const tabs=el('div','ph-ui');tabs.id='phTrain'
 let mode='',sheet='',open,stamp=null,from=null,focused=false,barKey='',listKey='',formOwner=null,actions=null,undoDelete=null
 let currentTraining=null,session=null,suggested='',manualName=false
 function allowed(){
   return !!mode&&document.body.classList.contains('hand')&&!id('psRoHide')&&window.PSPhoneBoardView.mobile(window)&&!window.__vaultReadOnly&&!window.__animExport&&!window.psPhoneBoardReadOnly?.()&&!document.body.matches('.comm-viewing,.meet-mode')&&(!document.body.matches('.vcreating')||window.PSPhoneBoardView.editingSavedBoard(window))&&!id('editorModal')?.classList.contains('ep-ro')&&!(mode==='edit'&&editorReadOnly)
 }
  // No guide is part of state, snapshots or exports. The pitch's existing guide
 // layer rotates and zooms together with the ball, players and equipment.
 function gridContext(){return allowed()&&!document.body.matches('.match-mode,.focus-board')&&!id('psRoHide')}
 function clearGrid(){id('phGridGuide')?.remove()}
 function showGrid(pos){
   const layer=id('snapGuideLayer')
   if(!layer||!pos?.hand||!gridContext()){clearGrid();return}
   const ns='http://www.w3.org/2000/svg'
   let group=id('phGridGuide')
   const light=['train','white'].includes(document.documentElement.dataset.pitch)
   if(!group){
     group=document.createElementNS(ns,'g')
     group.id='phGridGuide'
     group.setAttribute('aria-hidden','true')
     group.setAttribute('pointer-events','none')
     group.setAttribute('fill','none')
     for(let i=0;i<4;i++)group.append(document.createElementNS(ns,'path'))
     layer.append(group)
   }
   const {x,y,scale,gap}=pos
   const k=1/scale,key=[x,y,scale,light,gap?.axis,gap?.values].join('/')
   if(group.dataset.key===key)return
   group.dataset.key=key
   const [a,b,w,h]=PSBoardBounds.box()||[0,0,W,H]
   const c=light?'#1265db':'#78f6fa'
   const path=(n,d,width,color,dashed=false)=>{
     const p=group.children[n]
     p.setAttribute('d',d);p.setAttribute('stroke',color)
     p.setAttribute('stroke-width',width*k);p.setAttribute('stroke-linecap','round')
     if(dashed)p.setAttribute('stroke-dasharray',[5*k,4*k].join(' '))
   }
   const lines='M'+a+' '+y+'h'+w+' M'+x+' '+b+'v'+h
   path(0,lines,3,light?'#ffffffbd':'#061b3b91',true)
   path(1,lines,1.45,c,true)
   const r=5*k
   path(2,'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+(r*2)+' 0a'+r+' '+r+' 0 1 0 '+(-r*2)+' 0',2,c)
   let ticks=''
   if(gap){
     const [p,q,t]=gap.values
     for(const v of [(p+q)/2,(q+t)/2]){
       for(const j of [-2,2])ticks+=gap.axis==='x'?'M'+(v+j*k)+' '+(y-4*k)+'v'+(8*k):'M'+(x-4*k)+' '+(v+j*k)+'h'+(8*k)
     }
   }
   path(3,ticks,2,c)
 }
 function preview(x,y,cat=stamp?.cat,val=stamp?.val,e){
   if(!cat||!gridContext()||gesture||!PSBoardEdit.handDrop){clearGrid();return}
   const r=svg.getBoundingClientRect()
   if(x<r.left||x>r.right||y<r.top||y>r.bottom){clearGrid();return}
   showGrid(PSBoardEdit.handDrop(cat,val,clientToUnit(x,y),e))
 }
 function switchGrid(){
   PSBoardEdit.toggleHand()
   clearGrid();barKey='';updateGridMenu();showBar()
 }
 function gridButton(compact){
   const b=button('',switchGrid,compact?'ph-grid-short':'ph-grid-toggle')
   b.setAttribute('aria-label','격자 맞춤')
   b.setAttribute('aria-pressed',String(PSBoardEdit.handEnabled()))
   if(compact)b.textContent=PSBoardEdit.handEnabled()?'격자':'자유'
   else {
     b.id='phGridToggle'
     b.append(el('span','ph-grid-icon'),el('strong','','격자 맞춤'),el('span','ph-choice'),el('i','ph-track'))
   }
   return b
 }
 function updateGridMenu(){
   const add=id('handExtra')
   if(sheet!=='add'||!add||!PSBoardEdit.handEnabled)return
   let b=id('phGridToggle')
   if(!b){b=gridButton(false);add.append(b)}
   const active=PSBoardEdit.handEnabled(),label=active?'자동 정렬':'자유 배치'
   if(b.querySelector('.ph-choice').textContent!==label){
     b.querySelector('.ph-choice').textContent=label
     b.setAttribute('aria-pressed',String(active))
   }
 }
 const choose=t=>document.querySelector('#toolSeg [data-tool="'+t+'"]')?.click()
 const clearPass=()=>{if(!from)return;from=null;document.querySelectorAll('.ph-from').forEach(n=>n.classList.remove('ph-from'))}
 // Track the exact history entries made during this tool session. Stack depth
 // repeats after undo/redo and stays at 50 once the board trims its history.
 let drawings=new WeakMap()
 function recordDraw(tool,entry){
   if(!mode||tool!==state.tool||!allowed())return
   drawings.set(entry,tool)
   queueMicrotask(showBar)
 }
 function canUndoTool(){
   if(stamp)return stamp.steps.length>0
   return drawings.get(undoStack[undoStack.length-1])===state.tool
 }
 function cancel(){clearGrid();stamp=null;clearPass();drawings=new WeakMap();barKey='';controls.hidden=true}
 id('toolSeg')?.addEventListener('click',e=>{
   if(mode&&e.target.closest('[data-tool]')){clearPass();drawings=new WeakMap()}
 },true)
 function stop(){cancel();choose('move');if(sel)deselect();showBar()}
 function nextNumber(first,team){
   const used=new Set(state.players.filter(p=>p.team===team).map(p=>Number(p.num)))
   for(let n=0;n<99;n++){let v=1+((first-1+n)%99);if(!used.has(v))return v}
   return null
 }
 function place(chip,cat,val,color,extra){
   if(!allowed()||!['team','gear'].includes(sheet))return
   let was=sheet
   open('');stop()
   const numbered=was==='team'&&!extra?.gk&&cat!=='coach'&&!isPosLabel()&&/^\d+$/.test(String(val))
   stamp={cat,val,color,extra,numbered,was,title:chip.title||(cat==='equip'?EQUIP_LABEL[val]:null)||chip.textContent||'장비',steps:[]}
   showBar()
 }
 function put(x,y){
   const t=stamp
   if(!t||!allowed()||state.boardLocked)return
   const u=clientToUnit(x,y)
   if(!u||!isFinite(u.x)||!isFinite(u.y))return
   const old=state.players.length+state.equipment.length
   dropToken(t.cat,t.val,u,t.color,t.extra)
   if(old===state.players.length+state.equipment.length)return
   t.steps.push(t.val)
   if(t.numbered){
     const num=nextNumber(+t.val+1,t.cat)
     if(num==null){stop();return}
     t.val=num
   }
   barKey='';showBar()
 }
 function undo(){
   clearPass()
   const t=stamp
   if(t&&!t.steps.length)cancel()
   id('undoBtn')?.click()
   if(stamp&&t){t.val=t.steps.pop();barKey=''}
   showBar()
 }
 function pass(p){
   if(!allowed()||state.boardLocked||state.tool!=='pass'||!state.players.includes(p))return false
   _inkAbort()
   const a=from
   clearPass()
   if(!a||!state.players.includes(a)){
     from=p
     tokenLayer.querySelector('[data-id="'+p.id+'"]')?.classList.add('ph-from')
   }else if(a!==p){
     beginDraw({x:a.x,y:a.y});moveDraw({x:p.x,y:p.y});endDraw()
   }
   showBar()
   return true
 }
 function showBar(){
   const tool=state.tool
   if(tool!=='pass'||from&&!state.players.includes(from))clearPass()
   const shown=allowed()&&focused&&!sheet&&!document.body.classList.contains('ps-selection-open')&&(stamp||tool!=='move')&&!animPlaying
   if(controls.hidden===!!shown)controls.hidden=!shown
   if(!shown)return
   const t=stamp
   const name=t?(t.numbered?'선수 '+t.val+'번':t.title):tool==='pass'?(from?'받을 선수 선택':'패스 · 출발 선택'):(document.querySelector('#toolSeg .on[data-tool]')?.dataset.caption||'그리기')
   const disabled=!from&&!canUndoTool()
   const k=JSON.stringify([name,tool,t?.steps.length,!!from,disabled,!!t&&PSBoardEdit.handEnabled?.()])
   if(barKey===k)return
   barKey=k
   const kind=button(name,()=>open(t?t.was:'draw'),'ph-mode')
   kind.setAttribute('aria-label',name+' · 도구 변경')
   const back=button('취소',()=>{if(from){clearPass();showBar()}else if(canUndoTool())undo()},'ph-undo')
   back.disabled=disabled
   back.textContent=from?'다시 선택':'하나 취소'
   controls.replaceChildren(kind,...(t&&PSBoardEdit.handEnabled?[gridButton(true)]:[]),back,button('완료',stop,'ph-primary'))
 }
 // Keep the grid continuous behind the add button, including on short phones.
 function trainingFit(){
   return document.body.matches('.hand.editing:not(.bc-tilt3d)')&&editorDraft?.type!=='setpiece'&&
     !editorReadOnly&&state.orientation==='v'&&pitchViewKey()==='full'&&!state.livePitch&&
     state.fieldMode==='standard'&&(state.pitchN||1)===1&&pitchSpec()===PITCH_SPECS.fifa
 }
 function trainingBox(x,y,w,h,viewW,viewH,height){
   // The bottom line should clear the 54px button and its 10px bottom inset.
   // Centre on tall phones. Use only the missing clearance on shorter ones.
   const bottom=document.body.dataset.hand?0:Math.min(72,height/2)
   const gap=Math.min(8,height/4)
   const scale=Math.max(viewH/height,h/(height-2*gap),(h-M)/(height-bottom-gap))
   const width=viewW/viewH*height*scale
   const top=Math.min((height*scale-h)/2,(height-bottom)*scale-(h-M))
   return [x+(w-width)/2,y-top,width,height*scale]
 }
 // Keep the pinch centre anchored in the SVG, not in the browser page.
 let zoom=1,px=.5,py=.5,gesture=null,baseBox='',pointers=new Map(),interrupted=false
 const clamp=(a,m,M)=>Math.max(m,Math.min(M,a))
 function project(box){
   baseBox=box
   if(zoom===1)return box
   const [x,y,w,h]=box.split(' ').map(Number)
   let r=.5/zoom
   px=clamp(px,r,1-r);py=clamp(py,r,1-r)
   return [x+w*(px-r),y+h*(py-r),w/zoom,h/zoom].join(' ')
 }
 function view(){
   if(!svg||!baseBox)return
   svg.setAttribute('viewBox',project(baseBox))
   zoomButton.hidden=zoom===1||!mode||!!sheet
   if(!zoomButton.hidden)zoomButton.firstChild.textContent=Math.round(100*zoom)+'% · 맞춤'
   if(sel)positionSelCtl()
 }
 let lastTap=null
 function fit(){zoom=1;px=py=.5;gesture=lastTap=null;view()}
 zoomButton.append(button('맞춤',fit))
 const canNavigate=()=>allowed()&&baseBox&&!document.body.matches('.bc-cam,.bc-tilt3d')&&!animPlaying
 function enlarge(x,y){
   zoom=2;px=x;py=y;view()
   toast('빈 곳을 밀어 이동 · 길게 누른 뒤 드래그해 여러 개 선택')
 }
 function addViewControls(row){
   if(!canNavigate()){row.remove();return}
   const vertical=state.orientation==='v'
   for(const [i,label] of [[-1,vertical?'위쪽 확대':'왼쪽 확대'],[0,'전체 보기'],[1,vertical?'아래쪽 확대':'오른쪽 확대']]){
     row.append(button(label,()=>{
       open('');stop()
       if(i===0)fit()
       else enlarge(vertical ? .5 : .5+i*.25,vertical ? .5+i*.25 : .5)
     }))
   }
 }
 // Only the empty-field selection rectangle calls this. Tokens and drawing tools keep their handlers.
 function pitchTouch(e){
   if(e.pointerType!=='touch'||!focused||sheet||stamp||gesture||!canNavigate())return
   const x=e.clientX,y=e.clientY,t=e.timeStamp,cx=px,cy=py
   const [,,w,h]=baseBox.split(' ').map(Number),r=svg.getBoundingClientRect()
   const scale=Math.min(r.width/w,r.height/h)
   if(!scale)return
   let pan=false,select=false
   return event=>{
     if(interrupted||gesture||event.type==='pointercancel'){lastTap=null;return true}
     const dx=event.clientX-x,dy=event.clientY-y,elapsed=event.timeStamp-t
     if(Math.hypot(dx,dy)>6){
       lastTap=null
       if(!pan&&!select){
         pan=zoom>1&&elapsed<400
         select=!pan
       }
     }
     if(pan){
       px=cx-dx/(w*scale*zoom);py=cy-dy/(h*scale*zoom)
       view();return true
     }
     if(select)return false
     if(event.type==='pointerup'&&elapsed<300){
       if(lastTap&&t-lastTap.t<330&&Math.hypot(x-lastTap.x,y-lastTap.y)<24){
         lastTap=null
         if(zoom>1)fit()
         else enlarge(.5+(x-r.left-r.width/2)/(w*scale),.5+(y-r.top-r.height/2)/(h*scale))
         return true
       }
       lastTap={x,y,t:event.timeStamp}
     }
     return false
   }
 }
 function measure(){
   const [a,b]=[...pointers.values()],r=svg.getBoundingClientRect()
   const [, ,w,h]=baseBox.split(' ').map(Number),ratio=Math.min(r.width/w,r.height/h)
   return {x:((a.x+b.x-r.left-r.right)/2)/(w*ratio),y:((a.y+b.y-r.top-r.bottom)/2)/(h*ratio),d:Math.max(5,Math.hypot(a.x-b.x,a.y-b.y))}
 }
 const block=e=>{e.preventDefault();e.stopImmediatePropagation()}
 function down(e){
   if(!mode||!allowed()||sheet||!e.target.closest('svg.board')||e.button!==0||e.pointerType==='pen')return
   // Erasing the touched SVG node can drop its pointerup. A new primary
   // touch starts a fresh sequence, not a pinch with that vanished finger.
   if(e.pointerType==='touch'&&e.isPrimary&&pointers.size){pointers.clear();gesture=null}
   const p={x:e.clientX,y:e.clientY,target:e.target,id:e.pointerId,placing:!!stamp}
   pointers.set(e.pointerId,p)
   if(pointers.size===2&&baseBox&&!document.body.matches('.bc-cam,.bc-tilt3d')&&!animPlaying){
     const a=[...pointers.values()][0]
     interrupted=true
     if(_draw)_inkAbort()
     a.target.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:a.id,pointerType:'touch',clientX:a.x,clientY:a.y}))
     interrupted=false
     gesture={...measure(),zoom,px,py}
     clearPass()
   }
   if(gesture)clearGrid()
   else if(p.placing)preview(p.x,p.y)
   if(gesture||p.placing){block(e);try{svg.setPointerCapture(e.pointerId)}catch(_){if(!svg.isConnected)cancel()}}
 }
 function drag(e){
   const p=pointers.get(e.pointerId);if(!p)return
   p.x=e.clientX;p.y=e.clientY
   if(!gesture){if(p.placing){block(e);preview(p.x,p.y)}return}
   block(e)
   if(pointers.size!==2)return
   const cur=measure(),g=gesture
   zoom=clamp(g.zoom*cur.d/g.d,1,4)
   px=g.px+g.x/g.zoom-cur.x/zoom;py=g.py+g.y/g.zoom-cur.y/zoom
   if(zoom<1.025){zoom=1;px=py=.5}
   view()
 }
 function up(e){
   if(interrupted)return
   const p=pointers.get(e.pointerId)
   pointers.delete(e.pointerId)
   if(!p)return
   if(gesture){block(e);if(!pointers.size)gesture=null;return}
   if(p.placing){block(e);clearGrid();if(e.type==='pointerup'&&stamp)put(e.clientX,e.clientY)}
 }
 // The editor can open directly under the finger. Ignore the compatibility
 // click for that same touch so a name field never opens the keyboard by itself.
 let lastPitchTouch=0
 window.addEventListener('pointerdown',e=>{lastPitchTouch=0;down(e)},true)
 window.addEventListener('pointerup',e=>{
   if(mode&&e.pointerType==='touch'&&pointers.has(e.pointerId))lastPitchTouch=performance.now()
 },true)
 for(const type of ['mousedown','click'])window.addEventListener(type,e=>{
   if(mode&&lastPitchTouch&&performance.now()-lastPitchTouch<430&&e.target.closest('.ps-selection-menu'))block(e)
 },true)
 window.addEventListener('pointermove',drag,true)
 window.addEventListener('pointerup',up,true)
 window.addEventListener('pointercancel',up,true)
 window.addEventListener('blur',()=>{clearGrid();pointers.clear();gesture=null})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearGrid()})
 function mirror(name,label,type='text'){
   const source=id(name)
   if(!source)return null
   const box=el('label','ph-label',label), field=el(type==='textarea'?'textarea':'input')
   field.id='ph-'+name;field.value=source.value
   if(type==='number'){field.type='number';field.inputMode='numeric';field.min=source.min||'0'}
   if(type==='textarea')field.rows=2
   field.addEventListener('input',()=>{
     if(!allowed()||formOwner!==editorDraft||!editorDraft)return
     source.value=field.value
     source.dispatchEvent(new Event('input',{bubbles:true}))
     if(name==='epName')suggest()
     if(typeof _schedEditorDraft==='function')_schedEditorDraft()
   })
   box.append(field);return box
 }
 function suggest(){
   if(manualName||!editorTrainings||editorLibId!=null||editorDrillId!=null||window.__editorSchedLink||__commEdit)return
   const title=editorTrainings[0]?.draft?.name?.trim(),field=id('epNameTop')
   if(!title||/^(훈련|세트피스) \d+$/.test(title)||!field||field.value!==suggested)return
   field.value=suggested=title
   field.dispatchEvent(new Event('input',{bubbles:true}))
 }
 id('epNameTop')?.addEventListener('input',e=>{if(e.isTrusted)manualName=true})
 function switching(fn){open('');cancel();fit();fn();renderTabs()}
 function trainName(t,i){return t.draft?.name?.trim()||'훈련 '+(i+1)}
 function renderTabs(){
   const source=id('trainingStrip')
   if(mode!=='edit'||!allowed()||!editorTrainings?.length||!source?.classList.contains('on')){
     if(!tabs.hidden)tabs.hidden=true
     if(document.body.classList.contains('ph-edit'))document.body.classList.remove('ph-edit')
     listKey='';return
   }
   const all=editorTrainings,i=editorTrainIdx,cur=all[i]
   if(!cur)return
   if(currentTraining!==cur){currentTraining=cur;cancel();fit()}
   if(session!==all){
     session=all;manualName=false;suggested=id('epNameTop')?.value||''
     clearUndo()
   }
   if(tabs.parentNode!==source.parentNode)source.before(tabs)
   if(!document.body.classList.contains('ph-edit'))document.body.classList.add('ph-edit')
   if(tabs.hidden)tabs.hidden=false
   const canImport=!!source.querySelector('.tr-lib'),canAdd=all.length<TRAIN_MAX&&!!source.querySelector('.tr-add:not(.tr-lib):not(.tr-groups)')
   const key=JSON.stringify([i,all.map(trainName),canImport,canAdd])
   if(listKey===key)return
   listKey=key
   const toggle=button('',()=>open('sessions'),'ph-current')
   toggle.append(el('strong','',trainName(cur,i)),el('span','ph-count',(i+1)+'/'+all.length+' ⌄'))
   toggle.setAttribute('aria-label','훈련 목록 · '+trainName(cur,i))
   const more=button('•••',()=>open('actions'),'ph-more')
   more.setAttribute('aria-label','현재 훈련 더보기')
   tabs.replaceChildren(toggle)
   if(canAdd)tabs.append(button('＋ 훈련',()=>switching(addTraining),'ph-add'))
   if(canImport)tabs.append(button('불러오기',()=>switching(()=>source.querySelector('.tr-lib')?.click()),'ph-import'))
   tabs.append(more)
 }
 let timer
 function clearUndo(){clearTimeout(timer);undoDelete=null;restoreBar.hidden=true;restoreBar.replaceChildren()}
 function beforeDelete(i){
   if(mode!=='edit'||!allowed()||!editorTrainings?.[i])return
   captureActiveTraining()
   clearUndo()
   undoDelete={list:editorTrainings,item:editorTrainings[i],index:i}
   restoreBar.replaceChildren(el('span','','훈련을 삭제했습니다'),button('되돌리기',()=>{
     const t=undoDelete
     if(!t||t.list!==editorTrainings||editorTrainings.length>=TRAIN_MAX||editorTrainings.includes(t.item))return clearUndo()
     clearUndo()
     switching(()=>{
       captureActiveTraining()
       const idx=Math.min(t.index,editorTrainings.length)
       editorTrainings.splice(idx,0,t.item);_activateTraining(idx);fillEditorPanel();renderSceneStrip();renderTrainingTabs();renderTokens()
     })
   }))
   restoreBar.hidden=false;timer=setTimeout(clearUndo,7000)
 }
 function renderDrawer(){
   drawer.hidden=true;drawer.replaceChildren()
   formOwner=null
   if(!allowed()||mode!=='edit'||!['quick','sessions','actions'].includes(sheet)||!editorDraft)return
   const i=editorTrainIdx,list=editorTrainings,t=list?.[i]
   if(!t&&sheet!=='quick')return
   formOwner=editorDraft
   const head=el('div','ph-head')
   head.append(el('strong','',sheet==='quick'?'훈련 내용':sheet==='sessions'?'훈련 목록':trainName(t,i)),button('닫기',()=>open(''),'ph-close'))
   drawer.append(head)
   if(sheet==='quick'){
     const row=el('div','ph-row')
     row.append(mirror('epName','훈련 이름'),mirror('epMin','분','number'),mirror('epSets','세트','number'))
     drawer.append(row)
     const note=mirror('ep_coaching','코칭 포인트','textarea')||mirror('ep_method','훈련 방법','textarea')
     if(note)drawer.append(note)
   }
   if(sheet==='sessions'){
     const items=el('div','ph-sessions')
     list.forEach((training,n)=>{
       const entry=button('',()=>switching(()=>switchTraining(n)),n===i?'ph-active':'')
       entry.append(el('span','ph-index',String(n+1)),el('strong','',trainName(training,n)),el('span','ph-time',(training.draft.minutes||0)+'분'))
       entry.setAttribute('aria-current',String(n===i))
       items.append(entry)
     })
     drawer.append(items)
     requestAnimationFrame(()=>{
       const active=items.querySelector('.ph-active')
       if(active)items.scrollTop=active.offsetTop-(items.clientHeight-active.offsetHeight)/2
     })
   }
   if(sheet==='actions'||sheet==='sessions'){
     const inList=sheet==='sessions'
     const box=el('div',inList?'ph-session-tools':'ph-grid')
     box.setAttribute('role','group')
     box.setAttribute('aria-label',trainName(t,i)+' 관리')
     const act=(text,fn,enabled=true,cls='',stay=false)=>{
       const b=button(text,()=>{
         if(editorTrainings!==list||editorTrainIdx!==i||list[i]!==t)return
         if(stay){fn();renderTabs();renderDrawer()}
         else switching(fn)
       },cls)
       b.disabled=!enabled;box.append(b)
     }
     if(!inList)act('이름 변경',()=>renameTraining(i))
     act('복제',()=>dupTraining(i),list.length<TRAIN_MAX)
     act('앞으로',()=>reorderTraining(i,i-1),i>0,'',inList)
     act('뒤로',()=>reorderTraining(i,i+1),i<list.length-1,'',inList)
     if(inList){
       act('새 훈련',addTraining,!!tabs.querySelector('.ph-add'),'ph-primary')
     }else{
       act('삭제',()=>delTraining(i),list.length>1,'ph-danger')
       box.append(button('내용 편집',()=>open('quick'),'ph-primary'))
     }
     drawer.append(box)
   }
   drawer.hidden=false;drawer.scrollTop=0
 }
 const colors=el('div','ph-ui');colors.id='phColors'
 colors.append(el('span','','선수 색'))
 for(const [label,hex] of [['남색','#1b3055'],['빨강','#da3547'],['파랑','#2378ed'],['노랑','#ffd136'],['초록','#22a56e'],['흰색','#ffffff']]){
   const swatch=button('',()=>{
     if(sel?.type==='player'&&!state.boardLocked&&!sel.ref.locked){applyPickedColor(hex);updateColors()}
   })
   swatch.style.setProperty('--ph-color',hex);swatch.dataset.hex=hex
   swatch.setAttribute('aria-label','선수 색 '+label)
   colors.append(swatch)
 }
 function updateColors(){
   if(!document.body.classList.contains('ps-selection-open'))return
   const identity=document.querySelector('.ps-sm-identity')
   if(!identity)return
   if(!colors.isConnected)identity.after(colors)
   const current=sel?.type==='player'&&!sel.ref.locked&&!identity.hidden
   if(colors.hidden===!!current)colors.hidden=!current
   if(!current)return
   for(const b of colors.querySelectorAll('button')){
     const active=String(b.dataset.hex===sel.ref.color?.toLowerCase())
     if(b.getAttribute('aria-pressed')!==active)b.setAttribute('aria-pressed',active)
   }
 }
 function leave(){
   if(!mode)return
   cancel();clearUndo();pointers.clear();gesture=null;fit()
   mode=sheet='';session=currentTraining=formOwner=null
   drawer.hidden=true;drawer.replaceChildren();tabs.remove()
   document.body.classList.remove('ph-edit');listKey=''
 }
 let previousInk=null
 function rememberInk(){
   if(document.body.classList.contains('hand')&&previousInk===null)previousInk=state.color||'#1c1c1e'
 }
 function manualInk(){previousInk=null}
 function restoreInk(){
   if(previousInk===null||navy02())return
   if(['#ffffff','#ffd60a'].includes(state.color)){
     state.color=previousInk
     document.querySelectorAll('#swatches [data-c]').forEach(b=>b.classList.toggle('on',b.dataset.c===state.color))
     window.__navyInkSync?.()
   }
   manualInk()
 }
 function sync(next,panel,full,show){
   if(!next){leave();return false}
   if(mode!==next){leave();mode=next}
   open=show;focused=full
   if(!allowed()){leave();return false}
   restoreInk()
   updateColors()
   renderTabs()
   if(panel!==sheet||formOwner&&formOwner!==editorDraft){
     sheet=panel;renderDrawer()
   }
   updateGridMenu()
   const hideZoom=zoom===1||!!sheet||!full
   if(zoomButton.hidden!==hideZoom)zoomButton.hidden=hideZoom
   showBar()
   return !!stamp
 }
 return {recordDraw,trainingFit,trainingBox,gridContext,showGrid,clearGrid,preview,rememberInk,manualInk,restoreInk,place,pass,clearPass,sync,cancel,undo,leave,beforeDelete,suggest,project,interrupted:()=>interrupted,addViewControls,pitchTouch}
})()
