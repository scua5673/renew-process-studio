/* Editable meeting cover, stored with the slide. One normalized text model feeds the editor,
   slideshow, SVG thumbnails/PDF, PNG/PPT and MP4 canvas; it never writes work-board pages. */
(function(root,factory){var api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PSMeetCover=api;})(typeof window==='undefined'?null:window,function(win){
  'use strict';
  function num(n,lo,hi,def){n=Number(n);return Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):Math.max(lo,Math.min(hi,def));}
  function color(v,def){return /^#[0-9a-f]{6}$/i.test(v||'')?v:def;}
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  /* 3.409 — 꾸밈 도형(shapes: 둥근 사각형만 · % 좌표 · 글자 뒤에 깔린다 — 상대 분석 글 장의 줄 카드 · 가름선). 없으면 칸도 없다(옛 표지 그대로) */
  function shapes(c){return (Array.isArray(c&&c.shapes)?c.shapes:[]).slice(0,40).map(function(q){q=q||{};var x=num(q.x,0,100,0),y=num(q.y,0,100,0);return {x:x,y:y,w:num(q.w,0,100-x,10),h:num(q.h,0,100-y,10),r:num(q.r,0,60,0),fill:color(q.fill,'#141c2c')};});}
  function decoSvg(c,d){return (c.shapes||[]).map(function(q){return '<rect pointer-events="none" x="'+q.x*d.w/100+'" y="'+q.y*d.h/100+'" width="'+q.w*d.w/100+'" height="'+q.h*d.h/100+'" rx="'+q.r+'" fill="'+q.fill+'"/>';}).join('');}
  function decoPaint(ctx,c,d){(c.shapes||[]).forEach(function(q){var x=q.x*d.w/100,y=q.y*d.h/100,w=q.w*d.w/100,h=q.h*d.h/100,r=Math.min(q.r,w/2,h/2);ctx.fillStyle=q.fill;ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();ctx.fill();});}
  function normalize(c){
    c=c||{};
    var sh=shapes(c),o=normalize0(c);
    if(sh.length)o.shapes=sh;
    o.blocks.forEach(function(block,i){
      var field=c.blocks[i] && c.blocks[i].field;
      if(typeof field==='string' && field)block.field=field.slice(0,40);
    });
    return o;
  }
  function normalize0(c){c=c||{};return {v:1,format:c.format==='portrait'?'portrait':'landscape',background:color(c.background,'#14213d'),blocks:(Array.isArray(c.blocks)?c.blocks:[]).slice(0,40).map(function(b,i){b=b||{};var x=num(b.x,0,95,10);return {id:'t'+i,text:String(b.text==null?'':b.text).slice(0,2000),x:x,y:num(b.y,0,95,30),width:num(b.width,5,100-x,80),size:num(b.size,12,180,56),weight:[400,500,600,700,800].indexOf(+b.weight)>=0?+b.weight:800,color:color(b.color,'#ffffff'),align:['left','center','right'].indexOf(b.align)>=0?b.align:'left'};})};}
  function create(format,date){var d=date||new Date();return normalize({format:format,blocks:[{text:'경기 준비',x:10,y:28,width:80,size:88},{text:'우리 팀 vs 상대 팀',x:10,y:49,width:80,size:38,weight:500,color:'#cbd5e1'},{text:d.getFullYear()+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+String(d.getDate()).padStart(2,'0'),x:10,y:80,width:80,size:24,weight:500,color:'#cbd5e1'}]});}
  function isCover(s){return !!(s&&s.cover&&s.cover.v===1);}
  function isTitle(s){return isCover(s)&&!s.textPage;}   /* 3.408 — 글 장(slide.textPage · 상대 분석의 한 장 요약 등)은 표지와 같은 모양이지만 «표지»는 아니다 */
  function dims(c){return {w:1000,h:c.format==='portrait'?1000*16/9:1000*9/16};}
  function videoFrame(slides,height,vb){var first=(slides||[]).find(isCover);if(!first)return null;var portrait=first.cover.format==='portrait',short=Math.round((height||1080)/2)*2,long=Math.round(short*16/9/2)*2,w=portrait?short:long,h=portrait?long:short,v=vb&&vb.slice();if(v){var ar=w/h;if(v[2]/v[3]<ar){var nw=v[3]*ar;v[0]-=(nw-v[2])/2;v[2]=nw;}else{var nh=v[2]/ar;v[1]-=(nh-v[3])/2;v[3]=nh;}}return {width:w,height:h,vb:v};}
  function videoLabel(slides){var first=(slides||[]).find(isCover);return first?'MP4(표지와 같은 '+(first.cover.format==='portrait'?'세로 9:16':'가로 16:9')+')로 저장합니다. ':'';}
  function font(b){return b.weight+' '+b.size+'px Pretendard,sans-serif';}
  var measureCtx=null;
  function measure(text,b){if(win){if(!measureCtx)measureCtx=win.document.createElement('canvas').getContext('2d');measureCtx.font=font(b);return measureCtx.measureText(text).width;}return Array.from(text).reduce(function(n,ch){return n+b.size*(ch.charCodeAt(0)>255?1:.58);},0);}
  function lines(text,width,b){var out=[];String(text).replace(/\r\n?/g,'\n').split('\n').forEach(function(part){var row='';Array.from(part).forEach(function(ch){if(row&&measure(row+ch,b)>width){out.push(row);row='';}row+=ch;});out.push(row);});return out;}
  function layout(value){var c=normalize(value),d=dims(c);return {cover:c,w:d.w,h:d.h,blocks:c.blocks.map(function(b,i){var x=b.x*d.w/100,y=b.y*d.h/100,w=b.width*d.w/100,rows=lines(b.text,w,b),lh=b.size*1.25;return {b:b,i:i,x:x,y:y,w:w,h:Math.max(lh,rows.length*lh),lh:lh,lines:rows};})};}
  function svg(value){var l=layout(value);return '<svg xmlns="http://www.w3.org/2000/svg" width="'+l.w+'" height="'+l.h+'" viewBox="0 0 '+l.w+' '+l.h+'"><rect width="100%" height="100%" fill="'+l.cover.background+'"/>'+decoSvg(l.cover,l)+l.blocks.map(function(p){var b=p.b,anchor=b.align==='center'?'middle':b.align==='right'?'end':'start',x=p.x+(b.align==='center'?p.w/2:b.align==='right'?p.w:0);return '<g data-cover-block="'+p.i+'"><rect x="'+p.x+'" y="'+p.y+'" width="'+p.w+'" height="'+p.h+'" fill="transparent"/>'+p.lines.map(function(row,i){return '<text x="'+x+'" y="'+(p.y+b.size+i*p.lh)+'" font-family="Pretendard,sans-serif" font-size="'+b.size+'" font-weight="'+b.weight+'" text-anchor="'+anchor+'" fill="'+b.color+'">'+esc(row)+'</text>';}).join('')+'</g>';}).join('')+'</svg>';}
  function paint(ctx,w,h,value){var l=layout(value),scale=Math.min(w/l.w,h/l.h);ctx.save();ctx.fillStyle=l.cover.background;ctx.fillRect(0,0,w,h);ctx.translate((w-l.w*scale)/2,(h-l.h*scale)/2);ctx.scale(scale,scale);ctx.beginPath();ctx.rect(0,0,l.w,l.h);ctx.clip();decoPaint(ctx,l.cover,l);l.blocks.forEach(function(p){var b=p.b;ctx.font=font(b);ctx.fillStyle=b.color;ctx.textAlign=b.align;ctx.textBaseline='alphabetic';var x=p.x+(b.align==='center'?p.w/2:b.align==='right'?p.w:0);p.lines.forEach(function(row,i){ctx.fillText(row,x,p.y+b.size+i*p.lh);});});ctx.restore();}
  async function ready(values){if(!win||!win.document.fonts)return;var covers=Array.isArray(values)?values:[values];await Promise.all(covers.filter(Boolean).flatMap(function(c){return normalize(c).blocks.map(function(b){return win.document.fonts.load(font(b),b.text||'가');});}));}
  async function png(value){await ready(value);var c=win.document.createElement('canvas'),portrait=normalize(value).format==='portrait';c.width=portrait?900:1600;c.height=portrait?1600:900;paint(c.getContext('2d'),c.width,c.height,value);return c;}
  function printPage(slide,index){var c=normalize(slide.cover);return '<section class="page mp-page mp-cover" data-slide-index="'+index+'" style="background:'+c.background+'"><img alt="표지" style="display:block;width:100%;height:100%;object-fit:contain" src="data:image/svg+xml;charset=utf-8,'+esc(encodeURIComponent(svg(c)))+'"></section>';}
  async function ppt(pptx,value){var c=await png(value),s=pptx.addSlide(),ratio=c.height/c.width,w=Math.min(13.333,7.5/ratio),h=w*ratio;s.background={color:normalize(value).background.slice(1)};s.addImage({data:c.toDataURL('image/png'),x:(13.333-w)/2,y:(7.5-h)/2,w:w,h:h});c.width=0;c.height=0;}
  function install(){if(!win||!win.document.body||win.__psMeetCover)return;win.__psMeetCover=true;var doc=win.document,root=null,selected=0,current=null,history=new WeakMap(),future=new WeakMap(),typing=null;
    function M(){return win.__meet;}
    function list(){return M()?M().frames():[];}
    function slide(){return M()?list()[M().idx()]:null;}
    function editable(){return !win.__vaultReadOnly&&!(typeof win.communityBoardReadOnly==='function'&&win.communityBoardReadOnly())&&!win.__meetVideoBusy&&!win.__animExport;}
    function active(){return (doc.body.classList.contains('meet-mode')||doc.body.classList.contains('focus-board'))&&isCover(slide());}
    function checkpoint(){var s=slide();if(!s)return;var h=history.get(s)||[],last=JSON.stringify(s.cover);if(h[h.length-1]!==last){h.push(last);if(h.length>50)h.shift();history.set(s,h);}future.set(s,[]);}
    function changed(){var s=slide();if(!s)return;s.cover=normalize(s.cover);s.thumb=svg(s.cover);if(win.__ksThumb)win.__ksThumb(M().idx());if(win.__vaultAutoSaveSchedule)win.__vaultAutoSaveSchedule();renderCanvas();}
    function undo(redo){if(!editable())return;var s=slide(),from=(redo?future:history).get(s)||[],to=(redo?history:future).get(s)||[];if(!from.length)return;to.push(JSON.stringify(s.cover));s.cover=JSON.parse(from.pop());(redo?history:future).set(s,to);selected=Math.min(selected,s.cover.blocks.length-1);changed();sync();}
    function add(){if(!editable()||!M())return;var existing=list().findIndex(isTitle);if(existing>=0){M().go(existing);return;}M().newSlide('표지',[]);var s=slide(),at=M().idx();s.cover=create(win.meetingPdfOrientation(list())==='portrait'?'portrait':'landscape');s.snap=JSON.parse(JSON.stringify(s.snap||{}));s.snap.players=[];s.snap.equipment=[];s.snap.drawings=[];s.snap.ball=null;delete s.frames;win.loadSnap(s.snap);M().move(at,0);M().go(0,'first');selected=0;changed();win.__ksRender();}
    async function download(){var s=list().find(isTitle);if(!s){win.toast('먼저 표지를 추가해 주세요');return;}try{var c=await png(JSON.parse(JSON.stringify(s.cover))),blob=await new Promise(function(resolve){c.toBlob(resolve,'image/png');});c.width=0;c.height=0;if(!blob)throw Error('PNG');var base=win._animDefaultBase?win._animDefaultBase(true):'미팅';if(base==='작전판')base='미팅';var name=win.PSExportName.name(base+'_썸네일','png');if(win._animAskSaveIOS&&win._animAskSaveIOS()){win.__psExpProg.offer(blob,name,'image/png');return;}var a=doc.createElement('a');a.download=name;a.href=win.URL.createObjectURL(blob);a.click();win.setTimeout(function(){win.URL.revokeObjectURL(a.href);},5000);win.toast('썸네일 PNG를 저장했습니다');}catch(e){win.console.warn('[meeting cover PNG]',e);win.toast('썸네일을 만들지 못했습니다 — 다시 눌러 주세요');}}
    function ensure(){if(root)return;root=doc.createElement('section');root.id='psMeetCover';root.setAttribute('aria-label','표지 편집');root.innerHTML='<div class="mc-work"><div class="mc-hint">표지 · 글자를 선택하고 끌어서 옮기세요</div><div class="mc-canvas" tabindex="0" aria-label="표지 캔버스"></div></div><aside class="mc-panel"><div class="mc-heading"><strong>표지 편집</strong><div><button type="button" data-mc="undo" title="되돌리기" aria-label="표지 되돌리기">↶</button><button type="button" data-mc="redo" title="다시 실행" aria-label="표지 다시 실행">↷</button></div></div><div class="mc-row"><label>배경색<input type="color" data-cover="background" aria-label="표지 배경색"></label><label>비율<select data-cover="format" aria-label="표지 비율"><option value="landscape">가로 16:9</option><option value="portrait">세로 9:16</option></select></label></div><button type="button" data-mc="add">＋ 글자 추가</button><label class="mc-text">글자<textarea data-block="text" aria-label="표지 글자" maxlength="2000" rows="4" placeholder="원하는 글자를 입력하세요"></textarea></label><div class="mc-row"><label>크기<input type="number" data-block="size" aria-label="표지 글자 크기" min="12" max="180"></label><label>색상<input type="color" data-block="color" aria-label="표지 글자 색상"></label></div><div class="mc-row"><label>굵기<select data-block="weight" aria-label="표지 글자 굵기"><option value="400">보통</option><option value="500">중간</option><option value="600">약간 굵게</option><option value="700">굵게</option><option value="800">아주 굵게</option></select></label><label>정렬<select data-block="align" aria-label="표지 글자 정렬"><option value="left">왼쪽</option><option value="center">가운데</option><option value="right">오른쪽</option></select></label></div><div class="mc-row mc-position"><label>가로 %<input type="number" data-block="x" aria-label="표지 글자 가로 위치" min="0" max="95" step="1"></label><label>세로 %<input type="number" data-block="y" aria-label="표지 글자 세로 위치" min="0" max="95" step="1"></label><label>너비 %<input type="number" data-block="width" aria-label="표지 글자 너비" min="5" max="100" step="1"></label></div><button type="button" data-mc="delete" class="mc-delete">선택한 글자 삭제</button><p>선택한 비율로 MP4와 썸네일 PNG를 저장합니다.</p><button type="button" data-mc="download" class="mc-primary">썸네일 PNG 저장</button></aside>';
      var field=doc.createElement('select');
      field.className='mc-field'; field.setAttribute('aria-label','편집할 분석 항목');
      root.querySelector('.mc-heading strong').after(field);
      field.addEventListener('change',function(){
        if(!editable() || !active() || !slide().textPage || !slide().cover.blocks[+field.value])return;
        selected=+field.value;
        root.querySelector('textarea').value=slide().cover.blocks[selected].text;
        renderCanvas();
      });
      doc.getElementById('boardStage').appendChild(root);
      if(ro)ro.observe(root.querySelector('.mc-work'));
      root.addEventListener('pointerdown',function(e){e.stopPropagation();});
      root.addEventListener('click',function(e){e.stopPropagation();var b=e.target.closest('[data-mc]');if(!b)return;var key=b.dataset.mc;if(key==='download'){download();return;}if(!editable())return;if(key==='undo'||key==='redo'){undo(key==='redo');return;}checkpoint();var s=slide();if(key==='add'){if(s.cover.blocks.length>=40){win.toast('글자는 한 표지에 40개까지 넣을 수 있습니다');return;}s.cover.blocks.push({text:'새 글자',x:10,y:38,width:80,size:56,color:'#ffffff',weight:800,align:'left'});selected=s.cover.blocks.length-1;}else if(key==='delete'){s.cover.blocks.splice(selected,1);selected=Math.min(selected,s.cover.blocks.length-1);}changed();sync();if(key==='add'){var t=root.querySelector('textarea');t.focus();t.select();}});
      root.addEventListener('focusin',function(e){if(e.target.matches('[data-block],[data-cover]')&&editable()){checkpoint();typing=e.target;}});
      root.addEventListener('focusout',function(){typing=null;});
      root.addEventListener('input',function(e){if(!editable())return;var t=e.target,s=slide();if(t.dataset.cover)s.cover[t.dataset.cover]=t.value;else if(t.dataset.block&&s.cover.blocks[selected])s.cover.blocks[selected][t.dataset.block]=t.value;else return;changed();});
      root.addEventListener('change',function(){sync();});
      root.addEventListener('keydown',function(e){if(doc.body.classList.contains('focus-board'))return;if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!e.target.matches('input,textarea')){e.preventDefault();e.stopPropagation();undo(e.shiftKey);}else if(e.target.matches('input,textarea,select'))e.stopPropagation();});
      var canvas=root.querySelector('.mc-canvas'),drag=null;
      canvas.addEventListener('pointerdown',function(e){if(!editable()||doc.body.classList.contains('focus-board'))return;var g=e.target.closest('[data-cover-block]');if(!g)return;e.preventDefault();selected=+g.dataset.coverBlock;checkpoint();var b=slide().cover.blocks[selected],r=canvas.querySelector('svg').getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,bx:b.x,by:b.y,w:r.width,h:r.height,s:slide()};canvas.setPointerCapture(e.pointerId);canvas.focus({preventScroll:true});sync();if(slide().textPage)root.querySelector('.mc-panel').scrollTop=0;});
      canvas.addEventListener('pointermove',function(e){if(!drag||drag.id!==e.pointerId||!editable()||slide()!==drag.s)return;var b=slide().cover.blocks[selected];b.x=num(drag.bx+(e.clientX-drag.x)*100/drag.w,0,100-b.width,drag.bx);b.y=num(drag.by+(e.clientY-drag.y)*100/drag.h,0,95,drag.by);changed();sync();});
      function end(){drag=null;}canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);
      canvas.addEventListener('keydown',function(e){if(!editable()||doc.body.classList.contains('focus-board'))return;var b=slide().cover.blocks[selected],moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(!b||!moves[e.key])return;e.preventDefault();e.stopPropagation();checkpoint();var m=moves[e.key],d=e.shiftKey?5:1;b.x=num(b.x+m[0]*d,0,100-b.width,b.x);b.y=num(b.y+m[1]*d,0,95,b.y);changed();sync();});
    }
    function renderCanvas(){if(!root||!active())return;var s=slide(),canvas=root.querySelector('.mc-canvas');canvas.innerHTML=svg(s.cover);var g=canvas.querySelector('[data-cover-block="'+selected+'"]');if(g)g.classList.add('mc-selected');canvas.style.aspectRatio=s.cover.format==='portrait'?'9 / 16':'16 / 9';fit();}
    function fit(){if(!root||!active())return;var work=root.querySelector('.mc-work'),canvas=root.querySelector('.mc-canvas'),hint=root.querySelector('.mc-hint'),ratio=slide().cover.format==='portrait'?9/16:16/9,w=Math.max(80,work.clientWidth-32),h=Math.max(80,work.clientHeight-(hint.offsetHeight||0)-32);canvas.style.width=Math.min(w,h*ratio)+'px';}
    function sync(){
      if(!root||!active())return;
      var s=slide(),b=s.cover.blocks[selected],ro=!editable(),tp=!!s.textPage;
      root.classList.toggle('mc-readonly',ro);
      var heading=root.querySelector('.mc-heading'),area=root.querySelector('.mc-text');
      var field=heading.querySelector('.mc-field'),input=area.querySelector('textarea');
      if(root.classList.contains('mc-textpage')!==tp){
        root.classList.toggle('mc-textpage',tp);
        (tp ? heading : root.querySelector('[data-mc=add]')).after(area);
        root.querySelectorAll('[aria-label^="표지 "],[aria-label^="분석 "]').forEach(function(node){
          var label=node.getAttribute('aria-label').replace(/^(표지|분석) /,tp?'분석 ':'표지 ');
          if(label!==node.getAttribute('aria-label'))node.setAttribute('aria-label',label);
        });
        input.setAttribute('aria-label',tp?'분석 내용':'표지 글자');
        input.placeholder=tp?'선택한 항목의 내용을 입력하세요':'원하는 글자를 입력하세요';
        root.setAttribute('aria-label',tp?'상대 분석 편집':'표지 편집');
        root.querySelector('.mc-canvas').setAttribute('aria-label',tp?'상대 분석 미리보기':'표지 캔버스');
      }
      if(tp){
        var labels=s.cover.blocks.map(function(block,i){
          return block.field || (i+1)+' · '+(block.text.trim().slice(0,20)||'내용 입력');
        });
        if(labels.length!==field.options.length || labels.some(function(label,i){return field.options[i].text!==label;})){
          field.replaceChildren();
          labels.forEach(function(label,i){field.add(new win.Option(label,String(i)));});
        }
        field.disabled=ro||!b;field.selectedIndex=selected;
      }
      root.querySelector('.mc-hint').textContent=tp?(ro?'':'항목을 선택해 내용을 입력하세요'):'표지 · 글자를 선택하고 끌어서 옮기세요';
      root.querySelectorAll('[data-block]').forEach(function(t){t.disabled=ro||!b;if(doc.activeElement!==t)t.value=b?b[t.dataset.block]:'';});root.querySelectorAll('[data-cover]').forEach(function(t){t.disabled=ro;if(doc.activeElement!==t)t.value=s.cover[t.dataset.cover];});['add','delete','undo','redo'].forEach(function(k){root.querySelector('[data-mc="'+k+'"]').disabled=ro||(k==='delete'&&!b)||(k==='undo'&&!(history.get(s)||[]).length)||(k==='redo'&&!(future.get(s)||[]).length);});}
    function render(){var on=active();if(doc.body.classList.contains('ps-meet-cover')!==on)doc.body.classList.toggle('ps-meet-cover',on);if(!on){if(root&&!root.hidden)root.hidden=true;current=null;return;}ensure();if(root.hidden)root.hidden=false;var s=slide();if(s!==current){current=s;selected=0;typing=null;root.querySelector('.mc-panel').scrollTop=0;}sync();renderCanvas();}
    function thumbs(){list().filter(isCover).forEach(function(s){s.thumb=svg(s.cover);});}
    var old=win.__ksRender;win.__ksRender=function(){thumbs();var r=old&&old.apply(this,arguments);var strip=doc.getElementById('ksStrip');if(strip&&!strip.querySelector('.mc-add-cover')&&editable()){var b=doc.createElement('button');b.type='button';b.className='mc-add-cover';b.textContent=list().some(isTitle)?'표지 편집':'＋ 표지·썸네일';b.onclick=add;strip.insertBefore(b,strip.firstChild);}render();return r;};
    var thumb=win.__ksThumb;win.__ksThumb=function(i){var s=list()[i];if(isCover(s))s.thumb=svg(s.cover);return thumb&&thumb.apply(this,arguments);};
    var modeKey='';var observer=new win.MutationObserver(function(){var key=String(active())+'|'+doc.body.classList.contains('focus-board')+'|'+!!win.__vaultReadOnly;if(key===modeKey)return;modeKey=key;render();});observer.observe(doc.body,{attributes:true,attributeFilter:['class']});
    win.addEventListener('resize',fit);if(win.ResizeObserver){var ro=new win.ResizeObserver(fit);ro.observe(doc.getElementById('boardStage'));}
    api.add=add;api.download=download;api.render=render;render();
  }
  var api={normalize:normalize,create:create,isCover:isCover,isTitle:isTitle,layout:layout,svg:svg,paint:paint,ready:ready,png:png,printPage:printPage,ppt:ppt,videoFrame:videoFrame,videoLabel:videoLabel,install:install};
  if(win){if(win.document.readyState==='loading')win.document.addEventListener('DOMContentLoaded',install);else win.setTimeout(install,0);}
  return api;
});
