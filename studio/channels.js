(()=>{
 const launch=document.createElement('button');
 launch.id='chatLaunch';
 launch.type='button';
 launch.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-8l-6 4v-5a3 3 0 0 1-1-2V7a3 3 0 0 1 3-3Z"/><path d="M7 9h10M7 13h6"/></svg>팀 채팅 <small>베타</small>';
 const dialog=document.createElement('dialog');
 dialog.id='teamChat';
 dialog.setAttribute('aria-labelledby','roomName');
 dialog.innerHTML=`<header><strong id="roomName"></strong><small class="beta">공개 베타</small><input type="search" placeholder="모든 채널에서 검색" aria-label="모든 채널에서 검색" maxlength="100"><button aria-label="닫기">×</button></header>
 <div class="channels"><nav aria-label="팀 채널"></nav><div class="conversation">
 <div class="topic"><button hidden>← 채널</button><b></b><small>팀원 전체 공개</small></div>
 <section role="log" aria-label="대화"></section>
 <footer role="status"></footer>
 <form><textarea aria-label="메시지" maxlength="1000" rows="2"></textarea><div><select aria-label="멘션할 팀원"></select><button>전송</button></div></form>
 </div></div>`;
 document.body.append(launch,dialog);
 const $=q=>dialog.querySelector(q),log=$('section'),status=$('footer'),input=$('textarea'),send=$('form button:not([type=button])'),tag=$('select'),search=$('input');
 const names={general:'# 전체',training:'# 훈련',match:'# 경기',tactics:'# 전술',inbox:'@ 내 멘션'};
 const make=(type,text)=>{const e=document.createElement(type);e.textContent=text;return e};
 const folders={inbox:'@ 내 멘션',unread:'안 읽은 메시지',threads:'참여 스레드',saved:'나중에 보기',later:'알림 예약',pins:'고정 메시지',mine:'내가 보낸 글',files:'첨부 파일',polls:'투표'};
 const emoji=['👍','🔥','👀','❤️','🙌','⚽'];
 const modal=make('dialog','');modal.id='connectAction';dialog.append(modal);
 const shortcut=make('button','＋ 새 대화');shortcut.className='addRoom';shortcut.onclick=()=>createRoom();
 const tools=make('div','');tools.className='roomTools';$('.topic').append(tools);
 const extras=make('div','');extras.className='composeTools';$('form').prepend(extras);
 const attached=make('div','');attached.className='attached';input.before(attached);
 let directory=[],members=[],navKey='',file;
 function button(label,fn,active=false){
   const b=make('button',label);b.type='button';b.onclick=fn;
   if(active)b.setAttribute('aria-pressed','true');return b
 }
 function action(title,children,submit,label='완료'){
   const r=room;modal.replaceChildren(make('h3',title),...children);
   const bar=make('div','');bar.className='actions';
   bar.append(button('닫기',()=>modal.close()));
   if(submit)bar.append(button(label,()=>{if(valid(r)&&!r.writing&&submit()!==false)modal.close()}));
   modal.append(bar);if(!modal.open)modal.showModal()
 }
 modal.addEventListener('cancel',e=>e.stopPropagation());
 modal.onclose=()=>{if(!modal.open)modal.replaceChildren()};
 function createRoom(){
   const type=make('select',''),title=make('input',''),list=make('div','');
   type.setAttribute('aria-label','대화 유형');
   for(const [key,name] of [['open','공개 채널'],['private','비공개 채널'],['dm','DM · 개인 또는 그룹']])type.add(new Option(name,key));
   title.placeholder='채널 이름';title.maxLength=40;list.className='participants';
   for(const m of members){
     const label=make('label',''),tick=make('input','');tick.type='checkbox';tick.value=m.id;
     label.append(tick,document.createTextNode(m.name));list.append(label)
   }
   const help=make('small','');
   type.onchange=()=>{list.hidden=type.value==='open';title.hidden=type.value==='dm';help.textContent=list.hidden?'현재 팀원 모두가 볼 수 있습니다.':'참여할 팀원을 선택하세요. 선택한 사람과 나만 볼 수 있습니다.'};
   type.onchange();
   action('새 대화',[type,title,help,list],()=>{
     const users=[...list.querySelectorAll(':checked')].map(e=>e.value);
     if(!title.hidden&&!title.value.trim()){title.focus();return false}
     if(!list.hidden&&!users.length){help.textContent='팀원을 한 명 이상 선택하세요.';return false}
     refresh(room,{op:'create',title:title.value.trim(),kind:type.value,users})
   },'대화 열기')
 }
 function renderDirectory(r,data){
   directory=data.rooms;members=data.members;
   const key=JSON.stringify([directory,data.due,r.channel,r.query]);
   if(navKey===key)return;
   navKey=key;
   const nav=$('nav');nav.replaceChildren(shortcut);
   const tab=(id,label,count=0)=>{
     const b=button(label,()=>go(id));b.dataset.ch=id;b.title=label;
     b.setAttribute('aria-pressed',String(!r.query&&r.channel===id));
     if(count)b.append(make('em',String(count)));
     nav.append(b)
   };
   for(const d of directory)names[d.code]=(d.kind==='dm'?'✉ ':d.kind==='private'?'🔒 ':'# ')+d.title;
   const general=directory.find(d=>d.code==='general');
   if(general)tab('general',names.general+(general.mute?' · 무음':''),general.mute?0:general.unread);
   const staff=directory.find(d=>d.code==='staff');
   if(staff)tab('staff',names.staff+(staff.mute?' · 무음':''),staff.mute?0:staff.unread);
   const others=directory.filter(d=>d!==general&&d!==staff);
   for(const [id,label] of Object.entries(folders))tab(id,label,id==='later'?data.due:id==='unread'?directory.reduce((n,d)=>n+(d.mute?0:d.unread),0):0);
   for(const [section,items] of [['즐겨찾기',others.filter(d=>d.star)],['채널',others.filter(d=>!d.star&&d.kind!=='dm')],['다이렉트 메시지',others.filter(d=>!d.star&&d.kind==='dm')]]){
    if(items.length)nav.append(make('small',section));
    for(const d of items)tab(d.code,names[d.code]+(d.mute?' · 무음':''),d.mute?0:d.unread)
   }
   const d=directory.find(d=>d.code===r.channel);
   tools.replaceChildren();
   $('.topic small').textContent=r.key?(d?.kind==='open'?'팀원 전체 공개':'참여자만 공개'):'접근 가능한 대화';
   if(r.key&&d){
    $('.topic b').textContent=names[r.channel]+(r.parent?'  /  스레드':'');
    input.placeholder=r.parent?'스레드에 답글 남기기':names[r.channel]+'에 메시지 보내기';
    tools.append(button(d.star?'★':'☆',()=>refresh(r,{op:'star',value:!d.star}),d.star),
      button(d.mute?'무음 해제':'무음',()=>refresh(r,{op:'mute',value:!d.mute})),
      button('읽음 처리',()=>refresh(r,{op:'read'})));
    tools.firstChild.title='즐겨찾기';tools.firstChild.setAttribute('aria-label','즐겨찾기')
   }
 }
 function rowTools(r,row,line){
   const change=(op,value)=>refresh(r,{op,mid:row.id,value});
   if(row.filename)line.append(button('↓ '+row.filename,()=>change('download')));
   if(row.poll){
     const poll=make('div','');poll.className='choices';
     row.poll.forEach((choice,i)=>poll.append(button(choice.text+'  ·  '+choice.count+'표',()=>change('vote',row.vote===i+1?0:i+1),row.vote===i+1)));
     line.append(poll)
   }
   for(const [icon,count] of Object.entries(row.reactions||{}))line.append(button(icon+' '+count,()=>change('emoji',row.emoji===icon?'':icon),icon===row.emoji));
   line.append(button('☺ 반응',()=>{
    const bar=make('div','');bar.className='reactions';
    for(const icon of emoji)bar.append(button(icon,()=>{modal.close();change('emoji',row.emoji===icon?'':icon)},icon===row.emoji));
    action('반응 선택',[bar])
   }),button(row.saved?'저장됨':'나중에 보기',()=>change('save',!row.saved),row.saved),
   button(row.pinned?'고정 해제':'고정',()=>change('pin',!row.pinned),row.pinned),
   button('•••',()=>{
    const actions=make('div','');actions.className='moreActions';
    const option=(name,fn)=>actions.append(button(name,fn));
    option('내용 복사',async()=>{try{await navigator.clipboard.writeText(row.message);modal.close()}catch{const t=make('textarea',row.message);action('내용 복사',[t]);t.select()}});
    if(r.key)option('인용 답장',()=>{modal.close();input.value=('> '+row.author+' · '+row.message.slice(0,240)+'\n'+input.value).slice(0,1000);input.focus()});
    for(const [minutes,label] of [[1,'1분 후'],[30,'30분 후'],[60,'1시간 후'],[1440,'하루 후']])option(label+' 다시 알림',()=>{modal.close();change('remind',minutes)});
    if(row.remind)option('알림 취소',()=>{modal.close();change('remind',0)});
    if(row.mine){
      if(!row.poll)option('메시지 수정',()=>{
        const editor=make('textarea',row.message);editor.maxLength=1000;
        action('메시지 수정',[editor],()=>{if(!editor.value.trim())return false;change('edit',editor.value.trim())},'수정')
      });
      option('메시지 삭제',()=>action('메시지를 삭제할까요?',[make('p','첨부와 반응도 삭제되며 복원할 수 없습니다. 답글은 유지됩니다.')],()=>change('delete'),'삭제'))
    }
    action('메시지 작업',[actions])
   }));
   if(row.remind)line.append(make('small','알림 '+new Date(row.remind).toLocaleString('ko-KR')))
 }
 function showFile(){
   attached.replaceChildren();
   if(file)attached.append(button(file.name+' ×',()=>{file=null;showFile()}))
 }
 const picker=make('input','');picker.type='file';picker.hidden=true;picker.accept='.png,.jpg,.jpeg,.webp,.pdf,.txt,.csv';
 picker.onchange=async()=>{
   const f=picker.files[0],r=room;picker.value='';
   if(!f)return;
   if(f.size>2097152||!f.size||f.name.length>160||!/[.](png|jpe?g|webp|pdf|txt|csv)$/i.test(f.name)){action('첨부할 수 없습니다.',[make('p','2MB 이하 이미지·PDF·TXT·CSV 한 개를 선택하세요.')]);return}
   const reader=new FileReader();reader.onload=()=>{if(valid(r)){file={name:f.name,data:reader.result.split(',')[1]};showFile()}};reader.readAsDataURL(f)
 };
 function saveFile(a){
   const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(a.data),x=>x.charCodeAt(0))],{type:'application/octet-stream'}));
   const link=make('a','');link.href=url;link.download=/^[^/\\]+\.(png|jpe?g|webp|pdf|txt|csv)$/i.test(a.name)?a.name:'attachment.bin';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 function pollForm(){
   const q=make('input',''),opts=make('textarea','');q.placeholder='질문';q.maxLength=200;opts.placeholder='선택지를 한 줄에 하나씩 입력';
   const help=make('small','선택지 2~8개 · 한 사람당 한 표 · 변경 가능');
   action('투표 만들기',[q,opts,help],()=>{
    const choices=opts.value.split('\n').map(s=>s.trim()).filter(Boolean);
    if(!q.value.trim()||choices.length<2||choices.length>8||new Set(choices).size!==choices.length||choices.some(s=>s.length>60)){help.textContent='질문과 서로 다른 선택지 2~8개를 입력하세요. 각 선택지는 60자까지입니다.';return false}
    refresh(room,{body:q.value.trim(),choices,nonce:crypto.randomUUID()})
   },'투표 보내기')
 }
 extras.append(button('＋ 첨부',()=>picker.click()),button('투표',pollForm),button('참석 조사',()=>{
   action('참석 조사를 보낼까요?',[make('p','참석 · 불참 · 미정으로 투표합니다. 일정의 실제 출석 기록은 변경되지 않습니다.')],()=>refresh(room,{body:'훈련 참석 여부를 알려 주세요.',choices:['참석','불참','미정'],nonce:crypto.randomUUID()}),'보내기')
 }),button('서식',()=>{
   const bar=make('div','');bar.className='moreActions';
   for(const [name,token] of [['굵게','**'],['기울임','_'],['코드','`'],['취소선','~~']])bar.append(button(name,()=>{
     modal.close();const start=input.selectionStart,end=input.selectionEnd;
     input.setRangeText(token+input.value.slice(start,end)+token,start,end,'end');input.focus();
     if(start===end)input.setSelectionRange(start+token.length,start+token.length)
   }));
   action('텍스트 서식',[bar])
 }),picker);
 function formatted(s){
   const e=make('p','');
   for(const part of s.split(/(\*\*[^*\n]+\*\*|~~[^~\n]+~~|`[^`\n]+`|_[^_\n]+_|https?:\/\/[^\s<>]+)/g)){
     const t=part.startsWith('**')?'strong':part.startsWith('~~')?'s':part.startsWith('`')?'code':part.startsWith('_')?'i':null;
     if(/^https?:\/\//.test(part)){const a=make('a',part);a.href=part;a.target='_blank';a.rel='noopener noreferrer';e.append(a)}
     else if(t&&part.length>2&&part.endsWith(part[0])){const n=t==='strong'||t==='s'?2:1;e.append(make(t,part.slice(n,-n)))}
     else e.append(document.createTextNode(part))
   }
   return e
 }

 Object.assign(names,folders);
 let room,timer;
 function current(){
   const api=window.PSSync,w=api?.activeWsObj?.(),uid=api?.session?.()?.uid;
   if(uid&&w?.kind==='team'&&api.dataUnlocked())return {id:w.id,name:w.name,uid};
 }
 function valid(r){const t=current();return !!r&&r===room&&dialog.open&&t&&t.id===r.team.id&&t.uid===r.team.uid}
 function reset(){
   clearTimeout(timer);room=null;modal.close();modal.replaceChildren();directory=[];members=[];navKey='';$('nav').replaceChildren();tools.replaceChildren();$('.topic b').textContent='';file=null;showFile();input.placeholder='';log.replaceChildren();tag.replaceChildren();input.value=search.value=status.textContent=$('strong').textContent='';dialog.close()
 }
 function check(){
   const hidden=!document.body.classList.contains('ps-team-open')||!current();
   if(launch.hidden!==hidden)launch.hidden=hidden;
   if(room&&(launch.hidden||!valid(room)))reset()
 }
 function go(channel,parent=null,query=''){
   clearTimeout(timer);
   const prev=room;
   if(prev?.writing)return;
   if(prev&&!valid(prev)){reset();return}
   if(prev&&prev.key)prev.drafts.set(prev.key,{text:input.value,tag:tag.value,file,retry:prev.retry});
   const key=query||Object.prototype.hasOwnProperty.call(folders,channel)?null:channel+'/'+parent;
   const drafts=prev?.drafts||new Map(),draft=drafts.get(key);
   const r=room={team:current(),channel,parent,query,key,drafts,first:true,tag:draft?.tag,retry:draft?.retry};file=draft?.file;showFile();tools.replaceChildren();navKey='';$('.topic small').textContent='';
   if(!query)search.value='';
   input.value=draft?.text||'';tag.replaceChildren();log.replaceChildren();
   $('form').hidden=!key;
   input.placeholder=parent?'스레드에 답글 남기기':names[channel]+'에 메시지 보내기';
   $('.topic b').textContent=query?'검색 결과':names[channel]+(parent?'  /  스레드':'');
   $('.topic button').hidden=!parent&&!query;
   for(const btn of $('nav').children)btn.setAttribute('aria-pressed',String(!query&&btn.dataset.ch===channel));
   status.textContent='대화 불러오는 중…';refresh(r);
 }
 $('.topic button').onclick=()=>go(room.channel);
 search.oninput=()=>{
   clearTimeout(timer);const q=search.value.trim();
   timer=setTimeout(()=>{if(room)go(room.channel,null,q)},220)
 };
 function paint(r,rows){
   const end=log.scrollHeight-log.clientHeight-log.scrollTop<50,top=log.scrollTop;
   log.replaceChildren();
   if(!rows.length)log.append(make('div',r.query?'검색 결과가 없습니다.':!r.key?'아직 표시할 메시지가 없습니다.':'첫 메시지를 남겨 보세요.'));
   for(const row of rows){
     const line=make('article',''),avatar=make('span',row.author[0]),text=formatted(row.message);
     if(row.mine)line.className='mine';
     const author=make('b',row.author+(row.mine?' (나)':''));
     const date=make('small',new Date(row.created).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}));
     line.append(avatar,author,date);
     if(row.edited&&!row.deleted)line.append(make('small','수정됨'));
     if(row.pinned)line.append(make('small','📌 고정됨'));
     if(!r.key)line.append(button(names[row.channel],()=>go(row.channel)));
     if(row.tag)text.prepend(make('mark','@'+row.tag+' '));
     line.append(text);
     const ack=make('button','✓ 확인'+(row.checks?' '+row.checks:''));
     ack.setAttribute('aria-pressed',String(row.checked));
     ack.onclick=()=>refresh(r,{ack:row.id,checked:!row.checked});if(!row.deleted)line.append(ack);
     if(!r.parent){
       const thread=make('button',row.parent?'원문과 답글 보기':row.replies?'답글 '+row.replies+'개 보기':'답글 달기');
       thread.className='thread';thread.onclick=()=>go(row.channel,row.parent||row.id);line.append(thread)
     }
     if(!row.deleted)rowTools(r,row,line);
     log.append(line)
   }
   log.scrollTop=r.first||end?log.scrollHeight:top;r.first=false;
 }
 let readTimer;
 function scheduleRead(){
   clearTimeout(readTimer);
   const r=room;
   if(!r?.ids?.length)return;
   readTimer=setTimeout(async()=>{
     if(!valid(r)||r.loading||r.reading||document.hidden||!document.hasFocus()||modal.open||
        search.value||!log.clientHeight||log.scrollHeight-log.scrollTop-log.clientHeight>2)return;
     const ids=r.ids,ticket=r.ticket;
     r.reading=true;
     try{
       const data=await PSSync.channels(r.team,{channel:r.channel,parent:r.parent,op:'viewed',ids});
       if(valid(r)&&ticket===r.ticket&&Array.isArray(data?.rooms)){
         renderDirectory(r,data);
         r.ids=[];
       }
     }catch{/* Retry on the next poll without interrupting a draft. */}
     finally{r.reading=false}
   },600)
 }
 log.addEventListener('scroll',scheduleRead);
 window.addEventListener('focus',scheduleRead);
 document.addEventListener('visibilitychange',scheduleRead);
 async function refresh(r,action={}){
   if(!valid(r)||r.writing)return;
   const writing=!!(action.body||action.ack||action.op);
   if(r.loading&&!writing)return;
   const ticket=r.ticket=Symbol();r.loading=true;r.writing=writing;
   if(writing){send.disabled=search.disabled=input.disabled=tag.disabled=true;status.textContent='저장 중…'}
   try{
     const data=await PSSync.channels(r.team,{channel:r.channel,parent:r.parent,query:r.query,...action});
     if(!valid(r)||ticket!==r.ticket)return;
     if(!Array.isArray(data?.rows)||!Array.isArray(data.members))throw Error();
     if(data.created){r.writing=false;const created=data.rooms.find(d=>d.code===data.created);
       names[data.created]=(created.kind==='dm'?'✉ ':created.kind==='private'?'🔒 ':'# ')+created.title;go(data.created);return}
     renderDirectory(r,data);
     if(data.attachment)saveFile(data.attachment);
     const members=JSON.stringify(data.members);
     if(members!==r.members){
       const selected=tag.value||r.tag;
       tag.replaceChildren(new Option('@ 팀원 멘션',''));
       for(const m of data.members.filter(m=>m.allowed))tag.add(new Option('@ '+m.name,m.id));
       if(selected&&data.members.some(m=>m.id===selected))tag.value=selected;
       r.members=members;r.tag=null
     }
     if(action.body&&!action.choices){file=null;showFile();input.value=tag.value='';r.retry=null;r.drafts.delete(r.key)}
     const key=JSON.stringify(data.rows);
     if(r.last!==key){paint(r,data.rows);r.last=key}
     if(action.body)log.scrollTop=log.scrollHeight;
     r.ids=r.key&&directory.some(d=>d.code===r.channel&&d.unread)
       ?data.rows.filter(m=>m.viewed===false&&m.parent===(r.parent||null)&&!m.mine&&!m.deleted).map(m=>m.id):[];
     scheduleRead();
     status.textContent=(r.retry?'전송 여부 확인 필요 · ':'')+(r.query?'검색 결과 중 ':'')+'최근 50개 · 5초마다 갱신 · 선수 개인정보나 민감한 파일은 올리지 마세요.'+(data.due?' · 예약 알림 '+data.due+'건':'');
   }catch{
     if(!valid(r)||ticket!==r.ticket)return;
     r.ids=[];modal.close();members=[];directory=[];navKey='';$('.topic b').textContent='';input.placeholder='';$('nav').replaceChildren();tools.replaceChildren();
     log.replaceChildren();tag.replaceChildren();r.members=r.last=null;
     status.textContent='저장 또는 조회 실패 · 연결과 팀 권한, 첨부 한도를 확인하세요. 전송 여부를 확인한 뒤 다시 시도하세요.'
   }finally{
     if(valid(r)&&ticket===r.ticket){
       r.loading=r.writing=false;send.disabled=search.disabled=input.disabled=tag.disabled=false;
       if(action.body)input.focus()
     }
   }
 }
 launch.onclick=()=>{
   check();if(launch.hidden)return;
   $('strong').textContent=current().name;
   send.disabled=search.disabled=input.disabled=tag.disabled=false;
   dialog.showModal();go('general')
 };
 $('header button').onclick=reset;
 const report=button('오류 제보',()=>{
   const trigger=document.getElementById('psSupportOpen');
   if(trigger&&window.__psSupportController)trigger.click();
   else action('오류 제보',[make('p','채팅 내용과 선수 개인정보를 제외하고 contact@processfootball.com으로 알려 주세요.')]);
 });
 report.className='chatReport';$('header button').before(report);dialog.oncancel=reset;
 $('form').onsubmit=e=>{
   e.preventDefault();const body=input.value.trim()||file?.name,mention=tag.value||null;
   if(!room?.key||!body||room.writing)return;
   if(body==='/투표'||body==='/참석'||body==='/검색'||body==='/새대화'){
     input.value='';
     if(body==='/투표')pollForm();else if(body==='/참석')extras.children[2].click();else if(body==='/검색')search.focus();else createRoom();
     return
   }
   if(room.retry?.body!==body||room.retry?.mention!==mention||room.retry?.file!==file?.data)room.retry={body,mention,file:file?.data,filename:file?.name,nonce:crypto.randomUUID()};
   refresh(room,room.retry)
 };
 send.title='Enter 줄바꿈 · Ctrl/⌘ + Enter 전송';
 input.setAttribute('enterkeyhint','enter');
 input.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&!e.isComposing&&e.keyCode!==229&&!e.repeat){e.preventDefault();send.click()}};
 dialog.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!modal.open){e.preventDefault();search.focus();search.select()}});
 addEventListener('storage',check);addEventListener('pagehide',reset);
 new MutationObserver(check).observe(document.body,{attributes:true,attributeFilter:['class']});
 check();setInterval(()=>{if(room||document.body.classList.contains('ps-team-open'))check()},1500);
 setInterval(()=>{if(room&&!document.hidden&&valid(room))refresh(room)},5000);
})();
;(()=>{
 const layout=matchMedia('(min-width:1100px) and (pointer:fine)');
 const place=()=>{
   const btn=document.getElementById('chatLaunch');
   const bar=document.querySelector('#teamNav .tn-seg');
   const host=layout.matches&&bar&&!document.body.classList.contains('ps-player-idp-only')?bar:document.body;
   if(btn.parentElement!==host)host.append(btn);
 };
 new MutationObserver(place).observe(document.body,{attributes:true,attributeFilter:['class']});
 layout.addEventListener('change',place);place();
})();
