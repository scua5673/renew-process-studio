/* 2.594 — 일정 폰 머리줄 한 줄 · 2.903 — 두 줄(세그)·#schedule 안으로 */
(function(){
  var tools=document.querySelector('.schedule-tools'), topNav=document.getElementById('topNav'), vt=document.getElementById('vtoggle');
  var host=document.getElementById('schedule');   /* 2.903 — 막대 자리 = #schedule 맨 앞. .schedule-tools 는 셸이 .apphd 째 숨겨 앱에서 한 번도 안 보였다 */
  if(!(host||tools)||!topNav||!vt||document.getElementById('psPhBar'))return;
  function esc(x){return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');}
  var bar=document.createElement('div'); bar.id='psPhBar';
  bar.innerHTML='<button type="button" class="nv" data-d="-1" aria-label="이전"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>'+
    '<span class="lb" id="psPhLb"></span>'+
    '<button type="button" class="nv" data-d="1" aria-label="다음"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button>'+
    '<select class="vw" id="psPhView" aria-label="보기"><option value="year">년간</option><option value="month">월간</option><option value="week">주간</option><option value="day">일간</option><option value="review">훈련 분석</option></select>'+
    '<select class="gp" id="psPhGrp" aria-label="조 고르기" hidden></select>'+
    '<button type="button" class="td" aria-label="오늘로">오늘</button>'+
    /* 2.903 — 둘째 줄 «년 · 월 · 주 · 일» 세그. 누르면 .vw 고르개의 change 와 똑같이(원래 #vtoggle 대리 클릭). 훈련 분석은 폰에서 안 내놓는다 */
    '<div class="sg" id="psPhSeg" role="group" aria-label="보기">'+[['year','년'],['month','월'],['week','주'],['day','일']].map(function(x){ return '<button type="button" data-sv="'+x[0]+'" aria-pressed="false">'+x[1]+'</button>'; }).join('')+'</div>';
  if(host)host.insertBefore(bar,host.firstChild);   /* 2.903 — 맨 앞: 조를 고르면 #schedGrp 뒤에 #schedGrpNote 가 끼므로 #vtoggle 앞이면 그 줄 밑으로 내려간다 */
  else tools.appendChild(bar);
  var lb=bar.querySelector('.lb'), sel=bar.querySelector('.vw'), gp=bar.querySelector('.gp'), sg=bar.querySelector('.sg');
  var LBL={week:'weekLabel',day:'dayLabel',month:'monthRangeLabel',year:'yearLabel'};
  function view(){ var b=topNav.querySelector('button.on'); if(b&&b.dataset.go==='review')return 'review'; var d=vt.querySelector('div.on'); return d?d.dataset.v:'week'; }
  function syncGrp(){ var box=document.getElementById('schedGrp'); var bs=box?box.querySelectorAll('button[data-g]'):[]; var h='',cur='';
    [].forEach.call(bs,function(b){ h+='<option value="'+esc(b.dataset.g)+'">'+esc(b.textContent)+'</option>'; if(b.classList.contains('on'))cur=b.dataset.g; });
    if(h!==gp.__h){gp.innerHTML=h;gp.__h=h;} gp.value=cur; gp.hidden=bs.length<=1; }
  function sync(){ var v=view(); bar.classList.toggle('rv',v==='review'); sel.value=v;
    [].forEach.call(sg.querySelectorAll('button'),function(b){ var on=b.dataset.sv===v; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on?'true':'false'); });   /* 2.903 */
    var l=document.getElementById(LBL[v]||'weekLabel'); lb.textContent=l?String(l.textContent).replace(/(\d+)월\s*(\d+)일/g,'$1/$2').replace(/(\d+)일/g,'$1').replace(/\s*[–\-~]\s*/g,'–').replace(/\s+/g,' ').trim():''; syncGrp(); }
  [].forEach.call(bar.querySelectorAll('.nv'),function(b){ b.onclick=function(){ var v=view(); var l=document.getElementById(LBL[v]||'weekLabel'); var nav=l&&l.closest('.weeknav'); var bt=nav?nav.querySelectorAll('button'):null; if(bt&&bt.length>=2)bt[b.dataset.d==='-1'?0:bt.length-1].click(); setTimeout(sync,0); }; });
  sel.onchange=function(){ var v=sel.value;
    if(v==='review'){ var r=topNav.querySelector('button[data-go="review"]'); if(r)r.click(); }
    else{ var s0=topNav.querySelector('button[data-go="schedule"]'); if(s0&&!s0.classList.contains('on'))s0.click(); var d=vt.querySelector('div[data-v="'+v+'"]'); if(d)d.click(); }
    setTimeout(sync,0); };
  [].forEach.call(sg.querySelectorAll('button'),function(b){ b.onclick=function(){ sel.value=b.dataset.sv; sel.onchange(); }; });   /* 2.903 — 세그 = 고르개와 같은 길 */
  gp.onchange=function(){ if(typeof schedSetGrp==='function')schedSetGrp(gp.value); setTimeout(sync,0); };
  bar.querySelector('.td').onclick=function(){ if(typeof scheduleGoToday==='function')scheduleGoToday(); setTimeout(sync,0); };
  var mo=new MutationObserver(function(){ clearTimeout(bar.__t); bar.__t=setTimeout(sync,30); });
  [topNav,vt,document.getElementById('schedGrp')].forEach(function(n){ if(n)mo.observe(n,{attributes:true,subtree:true,childList:true,attributeFilter:['class']}); });
  Object.keys(LBL).forEach(function(k){ var l=document.getElementById(LBL[k]); if(l)mo.observe(l,{childList:true,characterData:true,subtree:true}); });
  sync(); setTimeout(sync,400); setTimeout(sync,1500);
})();
