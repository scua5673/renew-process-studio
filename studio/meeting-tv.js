window.MeetingTV=(()=>{
  function read(s){
    if(!s||s.cover||s.frames?.length>1||!window.PSMeetReserve)return;
    const bench=PSMeetReserve.isReserve(s);
    if(!bench&&!s.startingLineup&&!PSMeetReserve.isBest(s))return;
    const players=(s.snap?.players||[]).filter(p=>!p.coach&&p.team==='blue');
    if(!players.length||players.length>30||(!bench&&players.length>11))return;
    return {bench,players};
  }
  function portrait(){
    return matchMedia('(orientation:portrait)').matches && (innerWidth<800||navigator.maxTouchPoints>0);
  }
  function canExportPhone(slides){
    return window.__csView==='meeting'&&window.__vaultPending?.type==='meeting'&&
      !window.__vaultReadOnly&&!window.__vaultHydrating&&!window.__curVaultId&&
      !document.body.matches('.comm-viewing,.ps-viewonly')&&
      !!window.PSPerms?.canEdit('board')&&!!slides?.length&&slides.every(read);
  }
  function draftPhone(){
    return window.PSPhoneBoardView?.phone(window)&&window.PSPhoneBoardView.editingNewMeeting(window);
  }
  function draftEntry(bar){
    if(!draftPhone()||!canExportPhone(anim.slides))return;
    const b=document.createElement('button');
    b.id='tvPhoneOpen';b.type='button';b.textContent='라인업 영상 만들기';
    b.onclick=()=>{if(draftPhone()&&canExportPhone(anim.slides))exportVideoSheet('meeting');};
    bar.append(b);
  }
  function phoneEntry(note){
    let open=note.querySelector('#tvPhoneOpen');
    const slides=window.__csView==='meeting'&&typeof anim!=='undefined'&&anim.slides;
    const show=slides&&slides.some(read)&&!document.body.classList.contains('comm-viewing')&&psVaultUnlocked();
    if(show&&!open){
      open=document.createElement('button');open.id='tvPhoneOpen';open.type='button';
      open.onclick=()=>{
        if(!psVaultUnlocked()||window.__csView!=='meeting')return;
        if(canExportPhone(anim.slides))exportVideoSheet('meeting');
        else viewer(anim.slides);
      };
      note.append(open);
    }
    if(open){
      open.hidden=!show;
      const title=show&&canExportPhone(slides)?'라인업 영상 만들기':'라인업 보기';
      if(open.textContent!==title)open.textContent=title;
    }
  }
  function fitPhone(surface){
    if((!window.psPhoneBoardReadOnly?.()&&!draftPhone())||!window.frameElement)return;
    const frame=window.frameElement;
    frame.setAttribute('data-meet-video','');
    const observer=new MutationObserver(()=>{
      if(!surface.isConnected)cleanup();
    });
    function cleanup(){
      observer.disconnect();
      frame.removeAttribute('data-meet-video');
      window.removeEventListener('pagehide',cleanup);
    }
    observer.observe(document.body,{childList:true});
    window.addEventListener('pagehide',cleanup,{once:true});
  }
  function viewer(slides){
    const list=slides.map(read).filter(Boolean);
    if(!list.length)return;
    const dialog=document.createElement('dialog');
    dialog.className='tv-view';
    const canvas=document.createElement('canvas'),nav=document.createElement('div');
    let page=0;
    function paint(){
      if(slides!==anim.slides||!psVaultUnlocked()){dialog.close();return}
      canvas.width=portrait()?720:1280;canvas.height=portrait()?1280:720;
      draw(canvas.getContext('2d'),{...list[page],mode:'number'},2);
      [...nav.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===page)));
    }
    list.forEach((d,i)=>{
      const b=document.createElement('button');b.textContent=d.bench?'리저브':'선발';
      b.onclick=()=>{page=i;paint()};nav.append(b);
    });
    const close=document.createElement('button');close.textContent='닫기';close.onclick=()=>dialog.close();
    nav.append(close);dialog.append(canvas,nav);document.body.append(dialog);
    dialog.addEventListener('close',()=>{window.removeEventListener('resize',paint);dialog.remove()});
    fitPhone(dialog);window.addEventListener('resize',paint);dialog.showModal();paint();
  }
  function controls(ov,slides,opt){
    const box=ov.querySelector('#tvFormat'),panel=document.createElement('div');
    const modal=ov.firstElementChild,header=modal.firstElementChild;
    const actions=ov.querySelector('#evGo').parentElement,enabled=ov.querySelector('#evTV');
    const desc=ov.querySelector('#evDesc'),aspect=box.firstElementChild;
    fitPhone(ov);ov.classList.add('tv-sheet');modal.className='tv-modal';modal.setAttribute('role','dialog');
    modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','미팅 영상 내보내기');
    const toast=document.querySelector('#cs-ftoast');
    if(toast){clearTimeout(toast._ft);toast.style.opacity='0';toast.style.pointerEvents='none'}
    function el(tag,cls,text){
      const node=document.createElement(tag);
      if(cls)node.className=cls;
      if(text)node.textContent=text;
      return node;
    }
    function button(cls,text,fn){
      const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
    }
    header.className='tv-head';header.lastElementChild.textContent='미팅 영상 내보내기';
    header.append(enabled.parentElement);
    enabled.parentElement.lastChild.textContent='중계형 라인업';
    const scroll=el('div','tv-scroll'),tools=el('section','tv-tools');
    const side=el('section','tv-side'),footer=el('footer','tv-actions');
    actions.className='tv-buttons';
    const stage=el('div','tv-stage'),canvas=el('canvas'),tabs=el('div','tv-choices');
    const player=el('div','tv-player'),hint=el('div','tv-hint','두 유니폼을 차례로 눌러 자리를 바꿀 수 있어요.');
    const toTools=button('tv-nav','설정 ↓',()=>tools.scrollIntoView({block:'start'}));
    const toPreview=button('tv-nav','미리보기 ↑',()=>scroll.scrollTo(0,0));
    const topRow=el('div','tv-toprow');
    const play=button('tv-play','▶ 재생',togglePlayback);
    const zoom=button('tv-zoom','확대',()=>expand(!ov.classList.contains('tv-expanded')));
    topRow.append(tabs,play,zoom);stage.append(canvas);
    const under=el('div','tv-under');under.append(hint,toTools);
    const edit=el('div','tv-person');
    edit.hidden=true;
    edit.innerHTML='<label>이름<input type="text" autocomplete="off" maxlength="40" placeholder="선수 이름" id="tv-name"></label><label>등번호<input id="tv-number" type="text" inputmode="numeric" autocomplete="off" maxlength="3" placeholder="번호"></label>';
    const nameInput=edit.querySelector('#tv-name'),numInput=edit.querySelector('#tv-number');
    function selectedPlayer(){
      const i=+pick.value;
      return data[i].players[hits[selected].source];
    }
    nameInput.oninput=()=>{selectedPlayer().name=nameInput.value;preview()};
    numInput.oninput=()=>{
      numInput.value=numInput.value.replace(/[^0-9]/g,'');
      selectedPlayer().num=numInput.value;mode.value='number';preview();
    };
    edit.append(button('tv-done','완료',()=>{choose(+pick.value);scroll.scrollTop=0}));
    edit.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)choose(+pick.value)};
    hint.textContent='유니폼을 눌러 이름과 등번호를 넣거나 자리를 바꾸세요.';
    player.append(topRow,stage,edit,under);
    panel.className='tv-panel';
    const titleRow=el('div','tv-title-row');titleRow.append(el('h3',null,'라인업 설정'),toPreview);
    panel.append(titleRow,aspect);
    side.append(player);tools.append(panel);
    const movie=el('section','tv-movie');movie.append(el('h3',null,'영상 설정'));
    for(const k of ['hold','height','fps'])movie.append(ov.querySelector('[data-key="'+k+'"]').parentElement);
    tools.append(movie);scroll.append(side,tools);box.append(scroll);footer.append(desc,actions);modal.append(footer);
    // Keep ordinary meeting export available when graphics are off.
    function switchMode(){
      if(enabled.checked){tools.append(movie);scroll.scrollTo(0,0)}
      else{stopPlayback();modal.insertBefore(movie,footer)}
    }
    enabled.addEventListener('change',switchMode);
    const data=slides.map(slide=>{
      const d=read(slide);
      if(d)d.players=d.players.map(({x,y,num,name})=>({x,y,num,name})).sort((a,b)=>a.x-b.x);
      return d;
    }),orders=data.map(d=>d&&d.players.map((_,i)=>i));
    const indices=data.flatMap((d,i)=>d?[i]:[]);
    const title=d=>d.bench?'리저브':'선발';
    const labels=data.map((d,i)=>d&&title(d)+' '+d.players.length);
    const pick=el('select');pick.id='tv-slide';pick.setAttribute('aria-label','미리볼 명단');
    const multi=indices.length>2;
    for(const i of indices){
      pick.add(new Option(labels[i]+' · '+(i+1)+'장',i));
      if(!multi)tabs.append(button('tv-tab',labels[i],()=>choose(i)));
    }
    if(!multi)pick.className='tv-visually-hidden';
    tabs.append(pick);
    function field(label,id,options){
      const row=el('label','tv-field'),input=el(options?'select':'input');
      input.id='tv-'+id;
      if(options)for(const [v,t] of options)input.add(new Option(t,v));
      row.append(el('span',null,label),input);panel.append(row);return input;
    }
    const mode=field('유니폼 표시','mode',[['order','순번 (1부터)'],['role','포지션'],['number','선수 등번호']]);
    const grid=field('정렬','grid',[['grid','격자 정렬'],['spread','줄마다 균등 배치']]);
    const patterns=new Set(['4-3-3','4-2-3-1','4-4-2','4-1-4-1','4-3-1-2','4-1-2-3','3-4-3','3-5-2','3-4-2-1','3-4-1-2','5-3-2','5-4-1']);
    for(let a=1;a<=5;a++)for(let b=1;b<=5;b++)for(let d=0;d<=3;d++)patterns.add([a,b,d].filter(Boolean).join('-'));
    const forms=data.map((d,i)=>d&&field(multi?labels[i]+' · '+(i+1)+'장':title(d)+' 포메이션','shape'+i,[['','현재 배치'],...[...patterns].filter(t=>t.split('-').reduce((s,n)=>s+Number(n),1)===d.players.length).map(t=>[t,t])]));
    panel.append(el('h3','tv-design','팀과 유니폼'));
    const team=field('팀 이름','team');team.placeholder='팀 이름 입력';team.autocomplete='off';
    const brand=el('div','tv-brand');
    brand.innerHTML=`<input type="file" accept="image/png,image/jpeg,image/webp" hidden id="tv-logo">
      <div class="tv-field"><span>팀 엠블럼</span><div class="tv-logo-row"><button type="button" id="tv-upload">이미지 선택</button><button type="button" hidden id="tv-clear">제거</button><small role="status">PNG · JPG · WebP</small></div></div>
      <div class="tv-colors"><label><input type="color" id="tv-field" value="#56ffd4">필드 선수</label>
      <label><input type="color" id="tv-keeper" value="#ffd975">골키퍼</label>
      <button type="button" id="tv-reset">기본색</button></div>`;
    panel.append(brand,el('small','tv-local','입력한 정보는 이번 영상에만 적용됩니다.'));
    const get=k=>brand.querySelector('#tv-'+k),status=brand.querySelector('[role=status]');
    let crest=null,selected=null,hits=[],frame=0;
    get('reset').onclick=()=>{get('field').value='#56ffd4';get('keeper').value='#ffd975';preview()};
    get('upload').onclick=()=>get('logo').click();
    get('clear').onclick=()=>{crest=null;get('clear').hidden=true;status.textContent='PNG · JPG · WebP';preview()};
    get('logo').onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      e.target.value='';ov.dataset.loadingCrest='1';
      const busy=[get('clear'),get('upload'),ov.querySelector('#evGo')];
      busy.forEach(b=>b.disabled=true);
      try{
        if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error();
        const bmp=await createImageBitmap(file),icon=document.createElement('canvas');
        icon.width=icon.height=256;
        const s=256/Math.max(bmp.width,bmp.height),w=bmp.width*s,h=bmp.height*s;
        icon.getContext('2d').drawImage(bmp,(256-w)/2,(256-h)/2,w,h);bmp.close();
        crest=icon;get('clear').hidden=false;status.textContent='엠블럼 적용됨';preview();
      }catch{status.textContent='이미지를 읽지 못했습니다.'}
      finally{delete ov.dataset.loadingCrest;busy.forEach(b=>b.disabled=false)}
    };
    function settings(i){
      return {players:data[i].players,teamName:team.value.trim(),crest,fieldColor:get('field').value,keeperColor:get('keeper').value,mode:mode.value,grid:grid.value,shape:forms[i].value,order:orders[i].slice()};
    }
    function preview(time=2){
      const i=+pick.value;
      const width=opt.aspect?720:1280;
      if(canvas.width!==width){canvas.width=width;canvas.height=opt.aspect?1280:720}
      stage.classList.toggle('tv-tall',!!opt.aspect);
      hits=draw(canvas.getContext('2d'),{...data[i],...settings(i),selected},time);
      [...tabs.querySelectorAll('button')].forEach((b,j)=>b.setAttribute('aria-pressed',String(indices[j]===i)));
      canvas.setAttribute('aria-label',labels[i]+'명 포메이션');
      edit.hidden=selected==null;
      player.classList.toggle('tv-editing',selected!=null);
      if(!frame)hint.textContent=selected==null?'유니폼을 눌러 이름과 등번호를 넣거나 자리를 바꾸세요.':'다른 유니폼을 누르면 두 선수의 자리가 바뀝니다.';
      for(const button of ov.querySelectorAll('.ev-b'))button.setAttribute('aria-pressed',String(button.classList.contains('on')));
    }
    function stopPlayback(){
      if(frame)cancelAnimationFrame(frame);
      frame=0;play.textContent='▶ 재생';
    }
    function choose(i){
      stopPlayback();selected=null;pick.value=String(i);preview();
    }
    function togglePlayback(){
      if(frame){choose(+pick.value);return}
      const start=performance.now(),duration=opt.hold*1000;
      selected=null;play.textContent='■ 정지';
      function tick(now){
        if(!ov.isConnected||now-start>=indices.length*duration){choose(+pick.value);return}
        const n=Math.floor((now-start)/duration);
        pick.value=String(indices[n]);hint.textContent='라인업 재생 중 · '+(n+1)+' / '+indices.length;
        preview(((now-start)%duration)/1000);
        frame=requestAnimationFrame(tick);
      }
      frame=requestAnimationFrame(tick);
    }
    function expand(on){
      ov.classList.toggle('tv-expanded',on);
      zoom.textContent=on?'돌아가기':'확대';
      scroll.scrollTop=0;
    }
    pick.onchange=()=>choose(+pick.value);
    for(const input of [nameInput,numInput,team])input.addEventListener('focus',()=>{
      if(innerWidth<=800)input.scrollIntoView({block:'nearest',behavior:'instant'});
    });
    panel.oninput=e=>{
      const i=forms.indexOf(e.target);
      choose(i>=0?i:+pick.value);
    };
    canvas.onclick=e=>{
      if(frame){choose(+pick.value);return}
      const b=canvas.getBoundingClientRect(),x=(e.clientX-b.left)*900/b.height,y=(e.clientY-b.top)*900/b.height;
      const hit=hits.filter(h=>Math.abs(h.x-x)<=Math.max(h.a/2,20*900/b.height)&&Math.abs(h.y-y)<=Math.max(h.h/2,20*900/b.height))
        .sort((p,q)=>Math.hypot(p.x-x,p.y-y)-Math.hypot(q.x-x,q.y-y))[0];
      if(!hit)return;
      const o=orders[+pick.value];
      if(selected==null){
        selected=hit.i;
        const p=selectedPlayer();
        nameInput.value=p.name||'';numInput.value=p.num??'';
      }
      else{[o[selected],o[hit.i]]=[o[hit.i],o[selected]];selected=null}
      preview();
      if(innerWidth<=800)scroll.scrollTop=0;
    };
    ov.onkeydown=e=>{
      if(e.key==='Escape'){
        e.stopPropagation();
        if(ov.classList.contains('tv-expanded'))expand(false);else ov.querySelector('#evCancel').click();
      }
    };
    aspect.querySelector('.ev-seg').addEventListener('click',()=>choose(+pick.value));
    preview();return ()=>data.map((d,i)=>d&&settings(i));
  }
  const kit=new Path2D('M-14 3 Q0 6 14 3 L34 10 Q39 12 42 18 L53 38 L35 47 L31 39 Q29 61 32 89 Q0 94 -32 89 Q-29 61 -31 39 L-35 47 L-53 38 L-42 18 Q-39 12 -34 10 Z');
  function role(lines,j,k){
    const n=lines[j].length,last=lines.length-1,side=k===0?'L':k===n-1?'R':'';
    if(!j&&n===1)return 'GK';
    if(j===last)return n>=3&&side?side+'W':'ST';
    if(j<=1)return n>=4&&side?side+(n===5?'WB':'B'):'CB';
    if(last===3&&n===3&&side)return side+(lines[1].length===2?'M':'CM');
    if(side&&n>=3)return side+'M';
    if(last>=4&&j===2)return 'DM';
    if(last>=4&&j===last-1)return 'AM';
    return 'CM';
  }
  function draw(c,{bench,players,shape,teamName,crest,fieldColor="#56ffd4",keeperColor="#ffd975",mode,grid,order,selected},time){
    const hits=[];
    const {width,height}=c.canvas,w=900*width/height,ink='#0a1132',mint='#56ffd4',white='#f7fafc';
    c.save();c.setTransform(height/900,0,0,height/900,0,0);
    const rect=(x,y,a,b,color)=>{c.fillStyle=color;c.fillRect(x,y,a,b)};
    function type(v,x,y,size,max,color=white,align='left'){
      c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
      c.font='800 '+size+'px Arial, Apple SD Gothic Neo, sans-serif';
      let value=String(v);
      if(c.measureText(value).width>max){
        const fontSize=Math.max(.82*size,size*max/c.measureText(value).width);
        c.font='800 '+fontSize+'px Arial, Apple SD Gothic Neo, sans-serif';
        if(c.measureText(value).width>max){
          const chars=Array.from(value);
          while(chars.length&&c.measureText(chars.join('')+'…').width>max)chars.pop();
          value=chars.join('')+'…';
        }
      }
      c.fillText(value,x,y,max);
    }
    const bg=c.createLinearGradient(0,900,w,0);
    ['#080e2a','#17245c','#4832ab'].forEach((v,i)=>bg.addColorStop(i/2,v));
    rect(0,0,w,900,bg);
    c.save();c.transform(1,0,-.46,1,0,0);
    for(let i=0;i<6;i++)rect(w*.7+i*100,0,68,900,"#ffffff07");
    c.restore();
    const tall=height>width,l=w*(tall?.055:.06),r=w*(tall?.85:.94),mid=(l+r)/2;
    const top=tall?207:179,bottom=tall?694:856,center=(top+bottom)/2;
    const title=teamName||'PROCESS',badge=tall?34:62,offset=crest?badge+(tall?8:16):0,hy=tall?110:53;
    if(crest)c.drawImage(crest,l,hy-badge/2,badge,badge);
    const teamSize=tall?20:32,available=r-l-offset-(tall?135:300);
    c.font='800 '+teamSize+'px Arial, Apple SD Gothic Neo, sans-serif';
    const heading=title+'   /   MATCHDAY';
    type(c.measureText(heading).width<=available?heading:title,l+offset,hy,teamSize,available,mint);
    type(bench?'RESERVES':'STARTING LINEUP',l,tall?159:112,tall?30:54,w*.56);
    type(bench?'리저브':'선발 명단',r,tall?159:112,tall?18:32,w*.20,mint,'right');
    rect(l,tall?187:154,r-l,tall?2:4,mint);
    function card(p,i,x,y,a,h,mark,gk){
      const t=1-Math.pow(1-Math.min(1,Math.max(0,(time-.54*i/players.length)/.35)),3);
      c.save();c.globalAlpha=t;c.translate(x,y+9*(1-t));
      const label=String(p.name||'').trim(),accent=gk?keeperColor:fieldColor;
      const [red,green,blue]=accent.slice(1).match(/../g).map(hex=>{
        const v=parseInt(hex,16)/255;
        return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
      });
      const print=.2126*red+.7152*green+.0722*blue>.179?'#000000':'#ffffff';
      hits.push({i,source:players.indexOf(p),x:x+a/2,y:y+h/2,a,h});
      const barH=names?Math.min(tall?28:42,h*.34):0;
      const size=Math.min(a*.90,(h-barH)*1.015);
      c.save();c.translate(a/2,(h-barH-size*.94)/2);c.scale(size/100,size/100);
      c.fillStyle=accent;c.fill(kit);
      c.lineWidth=print==='#ffffff'?1.9:1.2;c.strokeStyle=print==='#ffffff'?'#e8f1ffb8':'#ffffff55';c.stroke(kit);
      c.clip(kit);
      const shade=c.createLinearGradient(0,0,0,92);
      shade.addColorStop(0,'#ffffff0c');shade.addColorStop(1,'#00000012');
      c.fillStyle=shade;c.fill(kit);
      c.globalAlpha=t*.7;
      c.fillStyle=print;c.fill(new Path2D('M-15 2Q0 6 15 2L14 7Q0 12 -14 7Z M-53 35L-34 44L-35 47L-53 38Z M53 35L34 44L35 47L53 38Z'));
      c.globalAlpha=t;
      c.translate(0,51);c.scale(.83,1);
      c.textAlign='center';c.textBaseline='middle';c.fillStyle=print;
      c.font='900 '+(String(mark).length>2?37:56)+'px Arial, sans-serif';
      c.fillText(String(mark),0,0,61);
      c.restore();
      if(label){
        const bar=Math.min(a,tall?125:236);
        rect((a-bar)/2,h-barH,bar,barH,white);
        type(label,a/2,h-barH/2,barH*.78,bar*.93,ink,'center');
      }
      if(i===selected){c.strokeStyle='#ffd975';c.lineWidth=3;c.strokeRect(0,0,a,h)}
      c.restore();
    }
    function line(points,fill){
      c.beginPath();points.forEach(([x,y])=>c.lineTo(x,y));if(fill){c.fillStyle=fill;c.fill()}
      c.strokeStyle='#9de9ff55';c.lineWidth=2;c.stroke();
    }
    const inset=w*(tall?.035:.08),box=(r-l)*.205,depth=(bottom-top)*.15;
    line([[l,bottom],[l+inset,top],[r-inset,top],[r,bottom],[l,bottom]],'#0a777855');
    line([[l+inset/2,center],[r-inset/2,center]]);
    for(const [y,d] of [[top,1],[bottom,-1]])line([[mid-box,y],[mid-box,y+d*depth],[mid+box,y+d*depth],[mid+box,y]]);
    c.beginPath();c.ellipse(mid,center,w*.087,tall?39:62,0,0,7);c.stroke();
    const lines=[];
    for(const p of [...players].sort((a,b)=>a.x-b.x)){
      if(!lines.length||p.x-lines.at(-1)[0].x>10*MPP)lines.push([]);
      lines.at(-1).push(p);
    }
    lines.forEach(row=>row.sort((a,b)=>a.y-b.y));
    const pool=lines.flat();
    if(shape){
      let start=0;lines.length=0;
      for(const n of [1,...shape.split('-').map(Number)]){lines.push(pool.slice(start,start+n));start+=n}
    }
    // Split only rows too crowded for legible labels, preserving player order.
    const capacity=tall?5:7;
    for(let j=lines.length-1;j>=0;j--){
      const row=lines[j];
      if(row.length<=capacity)continue;
      const n=Math.ceil(row.length/capacity),count=Math.ceil(row.length/n);
      lines.splice(j,1,...Array.from({length:n},(_,k)=>row.slice(k*count,(k+1)*count)));
    }
    const names=players.some(p=>String(p.name||"").trim());
    const columns=Math.max(3,...lines.map(row=>row.length));
    if(lines[0].length===1&&lines.length<=6)type(lines.slice(1).map(row=>row.length).join(' - '),r,hy,tall?20:32,tall?130:280,mint,'right');
    let i=0;
    lines.forEach((row,j)=>{
      const slot=(bottom-top)/lines.length;
      const h=Math.min(tall?102:146,slot*.92);
      const y=lines.length===1?center:bottom-h/2-5-(bottom-top-h-10)*j/(lines.length-1);
      const step=(r-l)*.96/(grid==='grid'?columns:Math.max(3,row.length));
      row.forEach((_,k)=>{
        const p=pool[order?.[i]??i],pos=role(lines,j,k);
        const mark=mode==='role'?pos:mode==='number'?(String(p.num??'').trim()||'–'):i+1;
        const a=Math.min(256,step*.94);
        card(p,i++,mid+step*(k-(row.length-1)/2)-a/2,y-h/2,a,h,mark,pos==='GK');
      });
    });
    c.restore();return hits;
  }
  return {read,draw,controls,portrait,phoneEntry,draftEntry,canExportPhone};
})();
