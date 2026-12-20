/* 3.398 — 커뮤니티 «감독» 칸: «내가 감독이라면». 운영자가 경기(A매치 · 해외 빅매치 · K리그)를 주제로 걸면
   누구나 두 팀 중 한 팀의 감독이 되어 미팅 자료(작전판 미팅 모드)를 만들어 올린다. 킥오프 전까지.
   경기 · 팀 명단은 서버 표 ps_mgr_matches · ps_mgr_teams(쓰기는 관리자만), 글은 ps_community 의 한 줄
   (cat 'manager' · item {type:'meeting', slides, mgr:{m 경기, s 'h'|'a', t 맡은 팀, o 상대}}) — 조회 · 좋아요 · 신고 · 숨기기가 그대로.
   선수 이름은 운영자가 넣은 두 팀 명단에 있는 이름만 싣는다(그 밖의 이름은 다른 올리기처럼 비운다).
   남이 쓴 값은 esc 로만 넣는다. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSCommunityManager=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  var CAT='manager',CATS=[['a','A매치'],['big','해외 빅매치'],['k','K리그']],POS=['GK','DF','MF','FW'];
  var MAX={players:40,name:20,team:30,title:40,sum:60,xi:11};
  var TID=/^T[0-9a-z]{6,24}$/,GID=/^G[0-9a-z]{6,24}$/,HEX=/^#[0-9a-f]{6}$/;
  var COLS='id,owner,owner_name,title,summary,cat,thumb,views,copies,likes,created_at';
  var DAYS=['일','월','화','수','목','금','토'];
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function array(v){return Array.isArray(v)?v:[];}
  function text(v,n){return String(v==null?'':v).replace(/\s+/g,' ').trim().slice(0,n);}
  function color(v){v=String(v||'').toLowerCase();return HEX.test(v)?v:'#14213d';}
  function light(hex){var n=parseInt(color(hex).slice(1),16);return ((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>170;}
  var POSMAP={GK:'GK',DF:'DF',CB:'DF',LB:'DF',RB:'DF',WB:'DF',LWB:'DF',RWB:'DF',LCB:'DF',RCB:'DF',MF:'MF',DM:'MF',CM:'MF',AM:'MF',LM:'MF',RM:'MF',LCM:'MF',RCM:'MF',FW:'FW',LW:'FW',RW:'FW',ST:'FW',CF:'FW',SS:'FW'};
  function posOf(v){v=String(v||'').toUpperCase();return Object.prototype.hasOwnProperty.call(POSMAP,v)?POSMAP[v]:'';}
  function playersRead(rows){
    var out=[],seen={};
    array(rows).forEach(function(p){
      if(!p||typeof p!=='object'||out.length>=MAX.players)return;
      var name=text(p.name,MAX.name),no=String(p.no==null?'':p.no).replace(/\D/g,'').slice(0,2);
      if(!name||seen[name])return;seen[name]=1;out.push({no:no,name:name,pos:posOf(p.pos)});
    });
    return out;
  }
  /* 한 줄에 한 명: «7 손흥민 FW» · «손흥민, FW, 7» · 탭 — 차례는 자유, 숫자 = 등번호, 포지션 말 = 포지션, 나머지 = 이름 */
  function parseRoster(src){
    var rows=String(src||'').split(/\r?\n/).map(function(line){
      var no='',pos='',name=[];
      line.split(/[\t,]+|\s+/).forEach(function(w){w=w.trim();if(!w)return;
        if(!no&&/^\d{1,2}$/.test(w))no=w;else if(!pos&&posOf(w))pos=posOf(w);else name.push(w);});
      return {no:no,name:name.join(' '),pos:pos};
    });
    return playersRead(rows);
  }
  function rosterText(players){return array(players).map(function(p){return [p.no,p.name,p.pos].filter(Boolean).join(' ');}).join('\n');}
  function teamsRead(rows){
    var by={},list=[];
    array(rows).forEach(function(t){
      if(!t||!TID.test(t.id||'')||by[t.id])return;var name=text(t.name,MAX.team);if(!name)return;
      by[t.id]={id:t.id,name:name,color:color(t.color),players:playersRead(t.players)};list.push(by[t.id]);
    });
    list.sort(function(a,b){return a.name.localeCompare(b.name,'ko');});
    return {by:by,list:list};
  }
  function matchesRead(rows,teams){
    var seen={},out=[];
    array(rows).forEach(function(g){
      if(!g||!GID.test(g.id||'')||seen[g.id])return;var at=Date.parse(g.kickoff);
      if(!isFinite(at)||!teams.by[g.home]||!teams.by[g.away]||g.home===g.away)return;
      var cat=CATS.some(function(c){return c[0]===g.cat;})?g.cat:'big';
      seen[g.id]=1;out.push({id:g.id,cat:cat,home:teams.by[g.home],away:teams.by[g.away],kickoff:at,hidden:g.hidden===true});
    });
    return out;
  }
  function isOpen(g,now){return !!g&&!g.hidden&&g.kickoff>now;}
  /* 열린 경기는 킥오프가 가까운 차례, 그 뒤에 지난 경기를 최근 차례로 */
  function order(list,now){
    return array(list).slice().sort(function(a,b){var oa=isOpen(a,now),ob=isOpen(b,now);if(oa!==ob)return oa?-1:1;return oa?a.kickoff-b.kickoff:b.kickoff-a.kickoff;});
  }
  function pad(n){return (n<10?'0':'')+n;}
  function when(ms){var d=new Date(ms);return (d.getMonth()+1)+'월 '+d.getDate()+'일 ('+DAYS[d.getDay()]+') '+pad(d.getHours())+':'+pad(d.getMinutes());}
  function deadline(g,now){return isOpen(g,now)?when(g.kickoff)+' 킥오프에 마감':when(g.kickoff)+' · 마감';}
  function catName(k){for(var i=0;i<CATS.length;i++)if(CATS[i][0]===k)return CATS[i][1];return '';}
  function vs(g){return g.home.name+' vs '+g.away.name;}
  function sideTeam(g,s){return s==='a'?g.away:g.home;}
  function mgrRead(v,g){
    if(!v||typeof v!=='object'||v.m!==g.id||(v.s!=='h'&&v.s!=='a'))return null;
    return {m:g.id,s:v.s};
  }
  function listRead(rows,g){
    var seen={};
    return array(rows).filter(function(p){if(!p||typeof p.id!=='string'||!p.id||seen[p.id]||p.cat!==CAT||p.deleted===true||!mgrRead(p.mgr,g))return false;seen[p.id]=1;return true;})
      .map(function(p){return {id:p.id,owner:p.owner,by:text(p.owner_name,16)||'코치',title:text(p.title,MAX.title),summary:text(p.summary,MAX.sum),thumb:typeof p.thumb==='string'?p.thumb:'',
        side:p.mgr.s,views:+p.views||0,copies:+p.copies||0,likes:+p.likes||0,created_at:p.created_at};});
  }
  /* 선발 고르기: 앞의 11명이 기본. 골키퍼는 한 명 */
  function xiDefault(team){return array(team&&team.players).slice(0,MAX.xi).map(function(p){return p.name;});}
  function xiCheck(team,names){
    var by={};array(team&&team.players).forEach(function(p){by[p.name]=p;});
    var xi=array(names).map(function(n){return by[n];}).filter(Boolean);
    if(xi.length!==MAX.xi)return {ok:false,why:'선발은 11명을 골라 주세요 (지금 '+xi.length+'명)'};
    var gk=xi.filter(function(p){return p.pos==='GK';}).length;
    if(gk>1)return {ok:false,why:'골키퍼는 한 명만 골라 주세요'};
    return {ok:true,xi:xi.slice().sort(function(a,b){return POS.indexOf(a.pos||'MF')-POS.indexOf(b.pos||'MF');})};
  }
  /* 올릴 미팅의 선수 이름: 두 팀 명단에 있는 이름만 남긴다. 돌려주는 값 = 비운 이름들(그림에서도 지우려고) */
  function keepNames(item,allowed){
    var ok={},dropped=[];array(allowed).forEach(function(n){ok[n]=1;});
    function snap(sn){array(sn&&sn.players).forEach(function(p){if(!p)return;var n=String(p.name||'').trim();if(n&&!ok[n]){if(dropped.indexOf(n)<0)dropped.push(n);p.name='';}
      if(Array.isArray(p.depth))delete p.depth;});}
    array(item&&item.slides).forEach(function(sl){if(!sl)return;snap(sl.snap);array(sl.frames).forEach(function(f){if(f)snap(f.snap);});});
    if(item)snap(item.snap);
    return dropped;
  }
  function thumbDrop(svg,names){
    var t=String(svg||'');
    array(names).forEach(function(n){t=t.replace(new RegExp('<text[^>]*>\\s*'+n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*<\\/text>','g'),'');});
    return t;
  }
  function dot(t){return '<i class="mg-dot'+(light(t.color)?' mg-light':'')+'" style="background:'+esc(color(t.color))+'"></i>';}
  function matchCardHTML(g,now,on){
    return '<button type="button" class="mg-match'+(on?' on':'')+(isOpen(g,now)?'':' mg-closed')+'" data-mg-match="'+esc(g.id)+'" aria-pressed="'+(on?'true':'false')+'">'
      +'<small>'+esc(catName(g.cat))+' · '+esc(deadline(g,now))+'</small><b>'+dot(g.home)+esc(g.home.name)+' <em>vs</em> '+dot(g.away)+esc(g.away.name)+'</b></button>';
  }
  function postCardHTML(p,g,thumb){
    var t=sideTeam(g,p.side);
    return '<button type="button" class="mg-post" data-mg-post="'+esc(p.id)+'" aria-label="'+esc(p.title)+' — 미팅 보기">'
      +'<span class="mg-th">'+(thumb?thumb(p.thumb):'')+'</span><span class="mg-copy"><span class="mg-side">'+dot(t)+esc(t.name)+' 감독</span><strong>'+esc(p.title)+'</strong>'
      +(p.summary?'<span class="mg-sum">'+esc(p.summary)+'</span>':'')+'<span class="mg-meta"><span>@'+esc(p.by)+'</span><span>♥ '+p.likes+' · 담기 '+p.copies+'</span></span></span></button>';
  }
  var CSS=''
    +'html body.pr-manager #wrap#wrap#wrap .comm-nav{display:none!important}'
    +'.mg{max-width:1080px;margin:0 auto;display:flex;flex-direction:column;gap:14px}.mg-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:4px}.mg-head h2{font-size:18px;margin:0}'
    +'.mg-head p{margin:2px 0 0;font-size:13px;opacity:.65}.mg-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}'
    +'.mg-btn,.mg-chip{font:inherit;border:1px solid var(--line,#E3E6EA);background:var(--surface,#fff);color:inherit;cursor:pointer}'
    +'.mg-btn{font-weight:600;border-radius:10px;min-height:44px;padding:0 16px}.mg-btn.primary{background:var(--ps-navy,#14213D);border-color:var(--ps-navy,#14213D);color:#fff}.mg-btn[disabled]{opacity:.5;cursor:default}.mg-btn.sm{min-height:36px;padding:0 12px;font-size:13px}'
    +'.mg-chip{border-radius:999px;min-height:36px;padding:0 13px;font-size:13px}.mg-chip[aria-pressed=true]{background:var(--ps-navy,#14213D);border-color:var(--ps-navy,#14213D);color:#fff}'
    +'.mg-matches{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(240px,100%),1fr));gap:10px}'
    +'.mg-match{font:inherit;color:inherit;text-align:left;display:flex;flex-direction:column;gap:4px;border:1.5px solid var(--line,#E3E6EA);background:var(--surface,#fff);border-radius:12px;padding:10px 12px;min-height:64px;cursor:pointer;min-width:0}'
    +'.mg-match.on{border-color:var(--ps-navy,#14213D);background:var(--accent-soft,rgba(20,33,61,.09))}.mg-match small{font-size:12px;opacity:.65}.mg-match b{font-weight:600;display:flex;align-items:center;gap:6px;flex-wrap:wrap}.mg-match em{font-style:normal;font-weight:400;opacity:.5}.mg-closed{opacity:.72}'
    +'.mg-dot{display:inline-block;width:12px;height:12px;border-radius:50%;flex:none;vertical-align:-1px;margin-right:4px}.mg-dot.mg-light{box-shadow:inset 0 0 0 1px rgba(0,0,0,.35)}'
    +'.mg-theme{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:var(--accent-soft,rgba(20,33,61,.09));border-radius:12px;padding:14px 16px}'
    +'.mg-theme small{display:block;font-size:12px;opacity:.65}.mg-theme b{font-size:18px;font-weight:600;letter-spacing:-.3px}.mg-theme span{display:block;font-size:13px;opacity:.75;font-variant-numeric:tabular-nums}'
    +'.mg-posts{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(250px,100%),1fr));gap:14px}'
    +'.mg-post{font:inherit;color:inherit;text-align:left;display:flex;flex-direction:column;background:var(--surface,#fff);border:1px solid var(--line,#E3E6EA);border-radius:14px;overflow:hidden;padding:0;cursor:pointer;min-width:0}.mg-post:hover{border-color:var(--ps-navy,#14213D)}'
    +'.mg-th{display:block;aspect-ratio:3/2;background:#15172b;overflow:hidden}.mg-th img{width:100%;height:100%;object-fit:cover;display:block}.mg-th .noimg{display:grid;place-items:center;height:100%;color:#fff;opacity:.5;font-size:12px}'
    +'.mg-copy{display:flex;flex-direction:column;gap:4px;padding:10px 12px 12px;min-width:0}.mg-copy strong{font-weight:600;line-height:1.4}.mg-side{font-size:12px;font-weight:600}.mg-sum{font-size:13px;opacity:.75}'
    +'.mg-meta{display:flex;justify-content:space-between;gap:8px;font-size:12px;opacity:.6;font-variant-numeric:tabular-nums}'
    +'.mg-status{padding:44px 16px;text-align:center;opacity:.75}.mg-status button{margin-top:10px}'
    +'.mg-panel{max-width:760px;margin:0 auto;width:100%;background:var(--surface,#fff);border:1px solid var(--line,#E3E6EA);border-radius:16px;padding:18px clamp(14px,3vw,28px) 24px;display:flex;flex-direction:column;gap:14px;box-sizing:border-box}'
    +'.mg-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.mg-back{font:inherit;background:none;border:0;color:inherit;opacity:.7;cursor:pointer;min-height:40px;padding:0 6px}'
    +'.mg-panel h3{margin:0;font-size:15px}.mg-panel label,.mg-lab{display:block;font-size:13px;font-weight:600;opacity:.7;margin-bottom:6px}'
    +'.mg-panel input[type=text],.mg-panel input[type=datetime-local],.mg-panel select,.mg-panel textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;color:inherit;background:var(--surface,#fff);border:1px solid var(--line,#E3E6EA);border-radius:10px;padding:9px 12px;min-height:44px}'
    +'.mg-panel textarea{min-height:200px;line-height:1.6;resize:vertical;font-variant-numeric:tabular-nums}.mg-panel input[type=color]{width:56px;height:44px;padding:2px;border:1px solid var(--line,#E3E6EA);border-radius:10px;background:var(--surface,#fff)}'
    +'.mg-teams{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:10px}'
    +'.mg-team{font:inherit;color:inherit;text-align:left;display:flex;align-items:center;gap:10px;border:1.5px solid var(--line,#E3E6EA);background:var(--surface,#fff);border-radius:12px;padding:12px 14px;min-height:60px;cursor:pointer}'
    +'.mg-team[aria-pressed=true]{border-color:var(--ps-navy,#14213D);background:var(--accent-soft,rgba(20,33,61,.09))}.mg-team .mg-dot{width:22px;height:22px}.mg-team small{display:block;font-size:12px;opacity:.6}'
    +'.mg-xi{border:1px solid var(--line,#E3E6EA);border-radius:12px;overflow:hidden}.mg-xi h4{margin:0;font-size:12px;letter-spacing:.04em;padding:7px 12px;background:var(--surface-2,#F1F2F4);opacity:.8;display:flex;justify-content:space-between}'
    +'.mg-xi label{display:flex;align-items:center;gap:10px;margin:0;padding:0 12px;min-height:44px;border-top:1px solid var(--line,#E3E6EA);font-size:15px;font-weight:400;opacity:1;cursor:pointer}'
    +'.mg-xi input{width:20px;height:20px;flex:none;accent-color:var(--ps-navy,#14213D)}.mg-xi .n{width:26px;text-align:right;opacity:.55;font-variant-numeric:tabular-nums;flex:none}.mg-xi .nm{flex:1;min-width:0}'
    +'.mg-note{font-size:13px;line-height:1.6;opacity:.65;margin:0}.mg-count{font-size:13px;font-weight:600;font-variant-numeric:tabular-nums}'
    +'.mg-pick{border:1px solid var(--line,#E3E6EA);border-radius:12px;max-height:300px;overflow:auto}.mg-pick button{font:inherit;color:inherit;display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line,#E3E6EA);padding:8px 10px;min-height:56px;cursor:pointer}'
    +'.mg-pick button[aria-pressed=true]{background:var(--accent-soft,rgba(20,33,61,.09))}.mg-pick img{width:72px;height:48px;object-fit:cover;border-radius:6px;flex:none}.mg-pick .noimg{width:72px;font-size:11px;opacity:.5;flex:none}.mg-pick small{opacity:.6;margin-left:auto;flex:none}'
    +'.mg-list{display:flex;flex-direction:column;border:1px solid var(--line,#E3E6EA);border-radius:12px;overflow:hidden}.mg-li{display:flex;align-items:center;gap:8px;padding:8px 12px;min-height:48px;border-top:1px solid var(--line,#E3E6EA);flex-wrap:wrap}.mg-li:first-child{border-top:0}.mg-li>span:first-child{flex:1;min-width:140px}.mg-li small{opacity:.6}'
    +'.mg-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:10px}'
    +'@media(max-width:640px){.mg-panel{border-radius:0;border-left:0;border-right:0;margin:0 -12px;width:auto}.mg-theme .mg-btn{flex:1 1 100%}}';

  function create(options){
    var doc=options.doc,win=doc.defaultView,D=options.deps,host=doc.getElementById('grid'),count=doc.getElementById('commCount');
    var teams=null,matches=null,loading=null,error=false,missing=false,admin=false,adminAsked='';
    var catF='all',sel='',sideF='all',posts={},postsLoading='',mode='',busy=false,seq=0;
    var make=null,up=null,adm=null,ctx=null;   /* make 만들기 · up 올리기 · adm 관리 화면 상태, ctx = 작전판으로 건너간 동안 쥐는 {m,s} */
    if(!doc.getElementById('ps-manager-css')){var st=doc.createElement('style');st.id='ps-manager-css';st.textContent=CSS;doc.head.appendChild(st);}
    var diag=null;function note(e){diag=e;}
    function active(){return options.active();}
    function now(){return options.now?options.now():Date.now();}
    function me(){try{return D.sess()||null;}catch(e){note(e);return null;}}
    function say(m){try{D.toast(m);}catch(e){note(e);}}
    function api(path,init,auth){return options.fetch(D.base()+path,Object.assign({headers:D.hd(auth)},init||{}));}
    function find(id){for(var i=0;matches&&i<matches.length;i++)if(matches[i].id===id)return matches[i];return null;}
    function phone(){try{return !!(win.matchMedia&&win.matchMedia('(max-width:767px)').matches);}catch(e){note(e);return false;}}
    function status(msg,retry){host.innerHTML='<div class="mg-status" role="status"><p>'+esc(msg)+'</p>'+(retry?'<button type="button" class="mg-btn" data-mg-retry>다시 시도</button>':'')+'</div>';if(count)count.textContent='';}
    function askAdmin(){
      var s=me(),uid=(s&&s.uid)||'';if(adminAsked===uid)return;adminAsked=uid;admin=false;
      if(!s||!s.at)return;
      api('/rest/v1/rpc/ps_mgr_admin',{method:'POST',body:'{}'},s.at).then(function(r){return r.ok?r.json():false;}).then(function(v){
        var m=me();if(v===true&&m&&m.uid===uid){admin=true;if(active()&&!mode)paint();}
      }).catch(note);
    }
    function load(force){
      if(loading)return loading;
      error=false;missing=false;if(force){matches=null;}
      loading=api('/rest/v1/ps_mgr_teams?select=id,name,color,players&limit=200').then(function(r){if(r.status===404){missing=true;return [];}if(!r.ok)throw Error('teams');return r.json();}).then(function(rows){
        teams=teamsRead(rows);
        if(missing){matches=[];return;}
        return api('/rest/v1/ps_mgr_matches?select=id,cat,home,away,kickoff,hidden&order=kickoff.desc&limit=80').then(function(r){if(!r.ok)throw Error('matches');return r.json();}).then(function(rows){
          matches=matchesRead(rows,teams);
          if(!find(sel)){var first=order(matches.filter(function(g){return !g.hidden;}),now())[0];sel=first?first.id:'';}
        });
      }).catch(function(e){note(e);error=true;}).then(function(){loading=null;if(active())paint();});
      return loading;
    }
    function loadPosts(id,force){
      var g=find(id);if(!g||postsLoading===id||(posts[id]&&!force))return;
      postsLoading=id;
      api('/rest/v1/ps_community?select='+COLS+',mgr:item->mgr&cat=eq.'+CAT+'&item->mgr->>m=eq.'+encodeURIComponent(id)+'&deleted=eq.false&order=likes.desc,created_at.desc&limit=100')
        .then(function(r){if(!r.ok)throw Error('posts');return r.json();}).then(function(rows){posts[id]=listRead(rows,g);},function(e){note(e);if(!posts[id])posts[id]=[];})
        .then(function(){if(postsLoading===id)postsLoading='';if(active()&&!mode&&sel===id)paint();});
    }
    function mine(id){var s=me(),rows=posts[id]||[];if(!s)return null;for(var i=0;i<rows.length;i++)if(rows[i].owner===s.uid)return rows[i];return null;}
    function paint(){
      var split=win.communitySplit,pane=split.detail;
      if(!active())return;
      host.classList.toggle('cs-editing',!!mode);
      if(mode){split.list();pane.replaceChildren();}
      doc.body.classList.add('pr-manager');
      if(mode==='make'){paintMake();return;}
      if(mode==='up'){paintUp();return;}
      if(mode==='admin'){paintAdmin();return;}
      if(!matches){status(error?'경기 목록을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.':'경기 목록을 불러오는 중…',error);if(!error)load();return;}
      askAdmin();
      var t=now(),shown=order(matches.filter(function(g){return (admin||!g.hidden)&&(catF==='all'||(catF==='past'?!isOpen(g,t):g.cat===catF&&isOpen(g,t)));}),t);
      if(catF==='all')shown=shown.filter(function(g,i){return isOpen(g,t)||i<6||g.id===sel;});
      var g=find(sel);if(shown.indexOf(g)<0&&shown.length){g=shown[0];sel=g.id;}
      var h='<div class="mg"><div class="mg-head"><div><h2>내가 감독이라면</h2><p>경기를 고르고 한 팀의 감독이 되어 미팅을 만들어 올립니다.</p></div>'
        +(admin?'<button type="button" class="mg-btn sm" data-mg-admin>경기 · 팀 명단 관리</button>':'')+'</div>';
      h+='<div class="mg-row" role="group" aria-label="경기 종류">'+[['all','전체']].concat(CATS,[['past','지난 경기']]).map(function(c){return '<button type="button" class="mg-chip" data-mg-cat="'+c[0]+'" aria-pressed="'+(catF===c[0]?'true':'false')+'">'+esc(c[1])+'</button>';}).join('')+'</div>';
      if(!shown.length){
        split.reset();
        h+='<div class="mg-status"><p>'+(missing?'«감독» 칸을 준비하고 있습니다.':catF==='all'?'열려 있는 경기가 없습니다. 다음 경기를 준비하고 있습니다.':'이 종류의 경기가 없습니다.')+'</p></div></div>';
        host.innerHTML=h;if(count)count.textContent='';return;
      }
      h+='<div class="mg-matches">'+shown.map(function(x){return matchCardHTML(x,t,g&&x.id===g.id);}).join('')+'</div>';
      host.innerHTML=h+'</div>';
      h='<div class="mg">';
      split.select(Array.from(host.querySelectorAll('[data-mg-match]')).find(b=>b.dataset.mgMatch===sel),false);
      if(g){
        var rows=posts[g.id],open=isOpen(g,t),my=mine(g.id),nh=0,na=0;
        (rows||[]).forEach(function(p){if(p.side==='a')na++;else nh++;});
        h+='<div class="mg-theme"><div><small>'+esc(catName(g.cat))+' · '+esc(deadline(g,t))+'</small><b>'+esc(vs(g))+'</b>'
          +'<span>'+(rows?esc(g.home.name)+' 감독 '+nh+'명 · '+esc(g.away.name)+' 감독 '+na+'명':'미팅을 불러오는 중…')+'</span></div>'
          +(open?'<span class="mg-row"><button type="button" class="mg-btn primary" data-mg-make>'+(my?'＋ 새로 만들기':'＋ 내 미팅 만들기')+'</button><button type="button" class="mg-btn" data-mg-up>'+(my?'내 미팅 고쳐 올리기':'보관함 미팅 올리기')+'</button>'+(my?'<button type="button" class="mg-btn" data-mg-del>내 미팅 지우기</button>':'')+'</span>':'')+'</div>';
        h+='<div class="mg-row" role="group" aria-label="맡은 팀">'+[['all','두 팀 모두'],['h',g.home.name+' 감독'],['a',g.away.name+' 감독']].map(function(c){return '<button type="button" class="mg-chip" data-mg-side="'+c[0]+'" aria-pressed="'+(sideF===c[0]?'true':'false')+'">'+esc(c[1])+'</button>';}).join('')+'</div>';
        if(!rows){h+='<div class="mg-status"><p>미팅을 불러오는 중…</p></div>';loadPosts(g.id);}
        else{
          var q=String(options.query?options.query():'').trim().toLowerCase();
          var list=rows.filter(function(p){return (sideF==='all'||p.side===sideF)&&(!q||[p.title,p.summary,p.by].join(' ').toLowerCase().indexOf(q)>=0);});
          h+=list.length?'<div class="mg-posts">'+list.map(function(p){return postCardHTML(p,g,D.thumbImg);}).join('')+'</div>'
            :'<div class="mg-status"><p>'+(rows.length?'찾는 미팅이 없습니다.':open?'아직 올라온 미팅이 없습니다. 첫 감독이 되어 보세요.':'올라온 미팅이 없습니다.')+'</p></div>';
          if(count)count.textContent='미팅 '+list.length+'개';
        }
      }
      pane.innerHTML=h+'</div>';
    }
    /* ── 만들기: 팀 고르기 → 선발 11 → 작전판 미팅 모드로 ── */
    function startMake(){
      var g=find(sel),s=me();if(!g||!isOpen(g,now())){say('이 경기는 마감됐습니다');return;}
      if(!s||!s.uid||!s.at){say('로그인한 뒤 만들 수 있습니다');return;}
      if(!D.inShell){say('앱 안에서 열면 여기서 바로 만들 수 있습니다');return;}
      if(phone()){say('미팅 만들기는 아이패드 · 컴퓨터에서 합니다');return;}
      if(!D.communityLibraryRequireUnlocked(true))return;
      make={g:g.id,side:'h',xi:{h:xiDefault(g.home),a:xiDefault(g.away)}};mode='make';paint();win.scrollTo(0,0);
    }
    function xiHTML(team,names){
      var on={};names.forEach(function(n){on[n]=1;});
      return '<div class="mg-xi">'+POS.concat(['']).map(function(pos){
        var rows=team.players.filter(function(p){return p.pos===pos;});if(!rows.length)return '';
        return '<h4><span>'+(pos||'포지션 없음')+'</span></h4>'+rows.map(function(p){return '<label><input type="checkbox" data-mg-xi="'+esc(p.name)+'"'+(on[p.name]?' checked':'')+'><span class="n">'+esc(p.no)+'</span><span class="nm">'+esc(p.name)+'</span></label>';}).join('');
      }).join('')+'</div>';
    }
    function paintMake(){
      var g=find(make.g);if(!g){mode='';make=null;paint();return;}
      var us=sideTeam(g,make.side),names=make.xi[make.side];
      if(count)count.textContent='미팅 만들기';
      host.innerHTML='<div class="mg-panel"><div class="mg-bar"><button type="button" class="mg-back" data-mg-cancel>← 경기 목록</button><span class="mg-note">'+esc(vs(g))+' · '+esc(deadline(g,now()))+'</span></div>'
        +'<h3>1 · 어느 팀 감독을 맡을까요</h3><div class="mg-teams">'+['h','a'].map(function(s){var t=sideTeam(g,s);return '<button type="button" class="mg-team" data-mg-pickside="'+s+'" aria-pressed="'+(make.side===s?'true':'false')+'">'+dot(t)+'<span><b>'+esc(t.name)+'</b><small>'+(make.side===s?'내가 맡는 팀':'상대 팀')+'</small></span></button>';}).join('')+'</div>'
        +'<div class="mg-bar"><h3>2 · 선발 11명</h3><span class="mg-count" id="mgXiN">'+names.length+' / 11</span></div>'
        +(us.players.length?xiHTML(us,names):'<p class="mg-note">이 팀은 아직 명단이 없습니다. 번호 토큰으로 시작하고, 이름은 미팅에서 직접 적을 수 있습니다.</p>')
        +'<p class="mg-note">«미팅 만들기»를 누르면 작전판이 열리고, 포메이션과 운동장을 고른 뒤 기본 장이 깔립니다. 장을 더하거나 빼고, 화살표와 장면, 선수에게 할 말을 적습니다. 다 만들면 위쪽 «커뮤니티에 올리기»를 누릅니다.</p>'
        +'<div class="mg-row" style="justify-content:flex-end"><button type="button" class="mg-btn primary" data-mg-go>미팅 만들기 →</button></div></div>';
    }
    function goMake(){
      var g=find(make.g);if(!g)return;
      var us=sideTeam(g,make.side),op=sideTeam(g,make.side==='h'?'a':'h'),xi=[];
      if(us.players.length){var c=xiCheck(us,make.xi[make.side]);if(!c.ok){say(c.why);return;}xi=c.xi;}
      var oc=xiCheck(op,xiDefault(op));
      ctx={m:g.id,s:make.side};
      try{win.parent.postMessage({source:'community',type:'managerMeeting',payload:{name:text(us.name+' 감독 · '+vs(g),40),us:{name:us.name,color:us.color,xi:xi},op:{name:op.name,color:op.color,xi:oc.ok?oc.xi:[]}}},'*');}catch(e){note(e);say('작전판을 열지 못했습니다');return;}
      mode='';make=null;
    }
    /* ── 올리기: 보관함의 미팅 하나 → 이 경기 · 이 팀으로 ── */
    function startUp(libId){
      var g=find((ctx&&ctx.m)||sel),s=me();
      if(!g){say('경기를 먼저 골라 주세요');return;}
      if(!isOpen(g,now())){say('이 경기는 마감됐습니다');return;}
      if(!s||!s.uid||!s.at){say('로그인한 뒤 올릴 수 있습니다');return;}
      if(!D.communityLibraryRequireUnlocked(true))return;
      sel=g.id;var my=mine(g.id);
      up={g:g.id,side:(ctx&&ctx.m===g.id&&ctx.s)||(my&&my.side)||'h',lib:null,pick:libId||'',title:my?my.title:'',summary:my?my.summary:'',post:my?my.id:'',handle:null,hin:''};
      mode='up';paint();win.scrollTo(0,0);
      var u=up;
      D.libStore.get(D.LIB_KEY).then(function(lib){
        if(up!==u)return;u.lib=array(lib).filter(function(x){return x&&x.libId&&x.type==='meeting'&&Array.isArray(x.slides)&&x.slides.length;}).slice(0,60);
        if(!u.lib.some(function(x){return x.libId===u.pick;}))u.pick=u.lib[0]?u.lib[0].libId:'';
        if(active())paintUp();
      },function(e){note(e);if(up===u){u.lib=[];if(active())paintUp();}});
      Promise.resolve().then(function(){return D.handleGet(s);}).then(function(h){if(up===u){u.handle=h||'';if(active())paintUp();}},function(e){note(e);if(up===u){u.handle='';if(active())paintUp();}});
      if(!posts[g.id])loadPosts(g.id);
    }
    function paintUp(){
      var g=find(up.g);if(!g){mode='';up=null;paint();return;}
      var a=doc.activeElement,keep=a&&host.contains(a)&&a.id?{id:a.id,s:a.selectionStart,e:a.selectionEnd}:null;
      if(count)count.textContent='미팅 올리기';
      var h='<div class="mg-panel"><div class="mg-bar"><button type="button" class="mg-back" data-mg-cancel>← 경기 목록</button><span class="mg-note">'+esc(vs(g))+' · '+esc(deadline(g,now()))+'</span></div>'
        +'<div><span class="mg-lab">맡은 팀</span><div class="mg-row">'+['h','a'].map(function(s){var t=sideTeam(g,s);return '<button type="button" class="mg-chip" data-mg-upside="'+s+'" aria-pressed="'+(up.side===s?'true':'false')+'">'+esc(t.name)+' 감독</button>';}).join('')+'</div></div>'
        +'<div><span class="mg-lab">올릴 미팅 (보관함)</span>';
      if(!up.lib)h+='<p class="mg-note">보관함을 여는 중…</p>';
      else if(!up.lib.length)h+='<p class="mg-note">보관함에 미팅 자료가 없습니다. «＋ 내 미팅 만들기»로 먼저 만들어 주세요.</p>';
      else h+='<div class="mg-pick" role="listbox" aria-label="보관함 미팅">'+up.lib.map(function(x){return '<button type="button" data-mg-lib="'+esc(x.libId)+'" aria-pressed="'+(up.pick===x.libId?'true':'false')+'">'+D.thumbImg(x.thumb)+'<span>'+esc(x.name||'미팅 자료')+'</span><small>슬라이드 '+x.slides.length+'</small></button>';}).join('')+'</div>';
      h+='</div><div><label for="mgTitle">제목</label><input type="text" id="mgTitle" maxlength="'+MAX.title+'" value="'+esc(up.title)+'" placeholder="예: 바깥으로 몰아서 뺏는다"></div>'
        +'<div><label for="mgSum">한 줄 소개</label><input type="text" id="mgSum" maxlength="'+MAX.sum+'" value="'+esc(up.summary)+'" placeholder="어떻게 압박하고 어떻게 공격할지 한 줄로"></div>';
      if(up.handle==='')h+='<div><label for="mgHandle">커뮤니티 아이디 (모두에게 보이는 이름)</label><input type="text" id="mgHandle" maxlength="16" value="'+esc(up.hin)+'" placeholder="한글 · 영문 · 숫자 · _ · . 2~16자"></div>';
      h+='<p class="mg-note">선수 이름은 두 팀 명단에 있는 이름만 올라갑니다. 사진과 그 밖의 이름은 자동으로 빠집니다. 한 경기에 한 개만 올릴 수 있고, 킥오프 전까지 고쳐 올릴 수 있습니다.</p>'
        +'<div class="mg-row" style="justify-content:flex-end"><button type="button" class="mg-btn primary" data-mg-publish'+(busy||!up.lib||!up.lib.length||up.handle===null?' disabled':'')+'>'+(busy?'올리는 중…':up.post?'고친 내용 올리기':'올리기')+'</button></div></div>';
      host.innerHTML=h;
      if(keep){var el=doc.getElementById(keep.id);if(el){el.focus();try{el.setSelectionRange(keep.s,keep.e);}catch(e){note(e);}}}
    }
    function buildItem(sel0,g,side){
      D.pubKeep(true);
      var slides=null;try{slides=D.stripSlides(sel0);}finally{D.pubKeep(false);}
      if(!slides)return null;
      var us=sideTeam(g,side),op=sideTeam(g,side==='h'?'a':'h');
      var item={type:'meeting',name:text(sel0.name,60),slides:slides,snap:slides[0].snap,mgr:{m:g.id,s:side,t:us.name,o:op.name}};
      var dropped=keepNames(item,us.players.concat(op.players).map(function(p){return p.name;}));
      return {item:item,thumb:thumbDrop(D.sanSvg(D.stripThumbPhotos(sel0.thumb))||'',dropped)};
    }
    function publish(){
      var u=up,s=me(),g=u&&find(u.g);if(busy||!u||!g)return;
      if(!s||!s.uid||!s.at){say('로그인이 만료됐습니다. 다시 로그인해 주세요');return;}
      if(!isOpen(g,now())){say('킥오프가 지나 마감됐습니다');return;}
      var src=null;array(u.lib).forEach(function(x){if(x.libId===u.pick)src=x;});
      if(!src){say('올릴 미팅을 골라 주세요');return;}
      var title=text(u.title,MAX.title);if(!title){say('제목을 적어 주세요');var t=doc.getElementById('mgTitle');if(t)t.focus();return;}
      var hin=text(u.hin,16);
      if(!u.handle&&!D.handleValid(hin)){say('커뮤니티 아이디는 한글 · 영문 · 숫자 · _ · . 으로 2~16자입니다');var hi=doc.getElementById('mgHandle');if(hi)hi.focus();return;}
      var built=null;try{built=buildItem(src,g,u.side);}catch(e){note(e);}
      if(!built){say('이 미팅은 올릴 수 없습니다');return;}
      busy=true;paintUp();
      var named=u.handle?Promise.resolve(u.handle):api('/rest/v1/ps_handles',{method:'POST',body:JSON.stringify({uid:s.uid,handle:hin})},s.at).then(function(r){if(r.status===409)throw 'dup';if(r.status===401)throw 'auth';if(!r.ok)throw 0;u.handle=hin;return hin;});
      named.then(function(handle){
        var body={title:title,summary:text(u.summary,MAX.sum),thumb:built.thumb,item:built.item};
        if(!u.post){body.id='M'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);body.owner=s.uid;body.owner_name=handle;body.cat=CAT;body.age='';body.players='';}
        var payload=JSON.stringify(body);if(D.commBytes(payload)>D.COMM_MAX_BYTES)throw 'big';
        return api(u.post?'/rest/v1/ps_community?id=eq.'+encodeURIComponent(u.post)+'&owner=eq.'+s.uid:'/rest/v1/ps_community',{method:u.post?'PATCH':'POST',body:payload},s.at)
          .then(function(r){if(r.status===401)throw 'auth';if(r.status===409)throw 'one';if(r.status===403)throw 'closed';if(!r.ok)throw r.status;});
      }).then(function(){
        busy=false;say(u.post?'고친 미팅을 올렸습니다':'미팅을 올렸습니다');
        if(up===u){up=null;mode='';ctx=null;sideF='all';}
        loadPosts(g.id,true);if(active())paint();
      },function(e){
        busy=false;
        say(e==='big'?'용량이 커서 올릴 수 없습니다. 슬라이드나 장면 수를 줄여 주세요':e==='auth'?'로그인이 만료됐습니다. 다시 로그인해 주세요':e==='dup'?'이미 사용 중인 아이디입니다':e==='one'?'이 경기에 이미 올린 미팅이 있습니다. 목록을 다시 불러옵니다':e==='closed'?'킥오프가 지나 마감됐습니다':'올리지 못했습니다. 잠시 뒤 다시 시도해 주세요');
        if(e==='one'){loadPosts(g.id,true);if(up===u){up=null;mode='';}}
        if(active())paint();
      });
    }
    function removeMine(){
      var g=find(sel),my=g&&mine(g.id),s=me();if(!my||!s||!s.at||busy||!win.confirm('올린 미팅을 지울까요?'))return;
      busy=true;
      api('/rest/v1/ps_community?id=eq.'+encodeURIComponent(my.id)+'&owner=eq.'+s.uid,{method:'DELETE'},s.at).then(function(r){if(!r.ok)throw r.status;say('미팅을 지웠습니다');},function(e){note(e);say('지우지 못했습니다');})
        .then(function(){busy=false;loadPosts(g.id,true);});
    }
    function openPost(id){
      var g=find(sel),rows=posts[sel]||[],p=null;rows.forEach(function(x){if(x.id===id)p=x;});if(!g||!p)return;
      var ticket=++seq;
      api('/rest/v1/ps_community?id=eq.'+encodeURIComponent(id)+'&select='+COLS+',age,players,item').then(function(r){if(!r.ok)throw Error('post');return r.json();}).then(function(j){
        var row=j&&j[0];if(ticket!==seq||!active()||!row||!row.item||row.item.type!=='meeting')throw Error('shape');
        D.openPost(row);
      }).catch(function(e){note(e);if(ticket===seq&&active())say('미팅을 열지 못했습니다');});
    }
    /* ── 관리: 팀 명단 · 경기 걸기(관리자만 — 서버 정책이 판정한다) ── */
    function id(prefix){return prefix+Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
    function localInput(ms){var d=new Date(ms);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());}
    function paintAdmin(){
      if(count)count.textContent='경기 · 팀 명단 관리';
      var t=now(),h='<div class="mg-panel"><div class="mg-bar"><button type="button" class="mg-back" data-mg-cancel>← 경기 목록</button></div>';
      if(adm.team){
        var e=adm.team;
        h+='<h3>'+(e.id?'팀 명단 고치기':'새 팀')+'</h3><div class="mg-grid2"><div><label for="mgTName">팀 이름</label><input type="text" id="mgTName" maxlength="'+MAX.team+'" value="'+esc(e.name)+'"></div>'
          +'<div><label for="mgTColor">팀 색</label><input type="color" id="mgTColor" value="'+esc(color(e.color))+'"></div></div>'
          +'<div><label for="mgTRoster">명단 — 한 줄에 한 명 «번호 이름 포지션(GK · DF · MF · FW)». 앞의 11명이 기본 선발입니다.</label><textarea id="mgTRoster" spellcheck="false" placeholder="1 홍길동 GK&#10;2 김철수 DF">'+esc(e.roster)+'</textarea></div>'
          +'<p class="mg-note">공개된 프로 · 대표 선수의 이름만 넣어 주세요. 엠블럼 · 사진은 넣지 않습니다.</p>'
          +'<div class="mg-row" style="justify-content:flex-end"><button type="button" class="mg-btn" data-mg-tcancel>취소</button><button type="button" class="mg-btn primary" data-mg-tsave'+(busy?' disabled':'')+'>저장</button></div></div>';
        host.innerHTML=h;return;
      }
      h+='<h3>경기 걸기</h3><div class="mg-grid2"><div><label for="mgGCat">종류</label><select id="mgGCat">'+CATS.map(function(c){return '<option value="'+c[0]+'"'+(adm.g.cat===c[0]?' selected':'')+'>'+esc(c[1])+'</option>';}).join('')+'</select></div>'
        +'<div><label for="mgGAt">킥오프 (이 시각에 마감)</label><input type="datetime-local" id="mgGAt" value="'+esc(adm.g.at)+'"></div>'
        +['home','away'].map(function(k){return '<div><label for="mgG'+k+'">'+(k==='home'?'홈 팀':'원정 팀')+'</label><select id="mgG'+k+'"><option value="">팀 고르기</option>'+teams.list.map(function(x){return '<option value="'+esc(x.id)+'"'+(adm.g[k]===x.id?' selected':'')+'>'+esc(x.name)+'</option>';}).join('')+'</select></div>';}).join('')+'</div>'
        +'<div class="mg-row" style="justify-content:flex-end"><button type="button" class="mg-btn primary" data-mg-gsave'+(busy?' disabled':'')+'>경기 걸기</button></div>';
      h+='<h3>걸린 경기</h3>'+(matches.length?'<div class="mg-list">'+order(matches,t).map(function(g){return '<div class="mg-li"><span>'+esc(vs(g))+' <small>'+esc(catName(g.cat))+' · '+esc(deadline(g,t))+(g.hidden?' · 숨김':'')+'</small></span>'
        +'<button type="button" class="mg-btn sm" data-mg-ghide="'+esc(g.id)+'">'+(g.hidden?'보이기':'숨기기')+'</button><button type="button" class="mg-btn sm" data-mg-gdel="'+esc(g.id)+'">삭제</button></div>';}).join('')+'</div>':'<p class="mg-note">걸린 경기가 없습니다.</p>');
      h+='<div class="mg-bar"><h3>팀 명단</h3><button type="button" class="mg-btn sm" data-mg-tnew>＋ 새 팀</button></div>'+(teams.list.length?'<div class="mg-list">'+teams.list.map(function(x){return '<div class="mg-li"><span>'+dot(x)+esc(x.name)+' <small>'+x.players.length+'명</small></span><button type="button" class="mg-btn sm" data-mg-tedit="'+esc(x.id)+'">고치기</button></div>';}).join('')+'</div>':'<p class="mg-note">팀이 없습니다. 먼저 팀과 명단을 넣어 주세요.</p>');
      host.innerHTML=h+'</div>';
    }
    function adminCall(path,init,okMsg){
      var s=me();if(busy||!s||!s.at)return;busy=true;
      api(path,init,s.at).then(function(r){if(!r.ok)throw r.status;}).then(function(){busy=false;say(okMsg);adm.team=null;matches=null;posts={};return load(true);},
        function(e){busy=false;say(e===403||e===401?'관리자만 할 수 있습니다':e===409?'올라온 미팅이나 걸린 경기가 있어 지울 수 없습니다':'저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요');if(active())paint();});
    }
    function adminRead(){
      var f=function(i){var el=doc.getElementById(i);return el?el.value:'';};
      if(adm.team){if(doc.getElementById('mgTName')){adm.team.name=f('mgTName');adm.team.color=f('mgTColor');adm.team.roster=f('mgTRoster');}}
      else if(doc.getElementById('mgGCat')){adm.g={cat:f('mgGCat'),at:f('mgGAt'),home:f('mgGhome'),away:f('mgGaway')};}
    }
    function teamSave(){
      adminRead();var e=adm.team,name=text(e.name,MAX.team),players=parseRoster(e.roster);
      if(!name){say('팀 이름을 적어 주세요');return;}
      var body={name:name,color:color(e.color),players:players};
      if(e.id){body.updated_at=new Date(now()).toISOString();adminCall('/rest/v1/ps_mgr_teams?id=eq.'+encodeURIComponent(e.id),{method:'PATCH',body:JSON.stringify(body)},'팀 명단을 저장했습니다 · '+players.length+'명');}
      else{body.id=id('T');adminCall('/rest/v1/ps_mgr_teams',{method:'POST',body:JSON.stringify(body)},'팀을 만들었습니다 · '+players.length+'명');}
    }
    function matchSave(){
      adminRead();var g=adm.g,at=Date.parse(g.at);
      if(!teams.by[g.home]||!teams.by[g.away]||g.home===g.away){say('서로 다른 두 팀을 골라 주세요');return;}
      if(!isFinite(at)||at<=now()){say('킥오프 시각을 앞날로 정해 주세요');return;}
      adminCall('/rest/v1/ps_mgr_matches',{method:'POST',body:JSON.stringify({id:id('G'),cat:g.cat,home:g.home,away:g.away,kickoff:new Date(at).toISOString(),hidden:false})},'경기를 걸었습니다');
    }
    host.addEventListener('input',function(e){
      if(!active())return;var t=e.target;
      if(mode==='up'&&up){if(t.id==='mgTitle')up.title=t.value;else if(t.id==='mgSum')up.summary=t.value;else if(t.id==='mgHandle')up.hin=t.value;}
    });
    host.addEventListener('change',function(e){
      if(!active()||mode!=='make'||!make)return;var t=e.target,n=t.getAttribute&&t.getAttribute('data-mg-xi');if(n==null)return;
      var names=make.xi[make.side],i=names.indexOf(n);
      if(t.checked){if(names.length>=MAX.xi){t.checked=false;say('선발은 11명까지 고를 수 있습니다. 먼저 한 명을 빼 주세요');return;}if(i<0)names.push(n);}else if(i>=0)names.splice(i,1);
      var c=doc.getElementById('mgXiN');if(c)c.textContent=names.length+' / 11';
    });
    host.closest('.comm-shell').addEventListener('click',function(e){
      if(!active())return;
      var b=e.target.closest('button');if(!b||!host.closest('.comm-shell').contains(b))return;
      var a=function(n){return b.getAttribute(n);};
      if(b.hasAttribute('data-mg-retry'))load(true);
      else if(b.hasAttribute('data-mg-cat')){catF=a('data-mg-cat');paint();}
      else if(b.hasAttribute('data-mg-match')){sel=a('data-mg-match');sideF='all';ctx=null;paint();win.communitySplit.select(host.querySelector('[data-mg-match][aria-pressed=true]'),true);}
      else if(b.hasAttribute('data-mg-side')){sideF=a('data-mg-side');paint();}
      else if(b.hasAttribute('data-mg-post'))openPost(a('data-mg-post'));
      else if(b.hasAttribute('data-mg-make'))startMake();
      else if(b.hasAttribute('data-mg-up'))startUp('');
      else if(b.hasAttribute('data-mg-del'))removeMine();
      else if(b.hasAttribute('data-mg-cancel')){if(!busy){mode='';make=null;up=null;adm=null;paint();}}
      else if(b.hasAttribute('data-mg-pickside')){if(make){make.side=a('data-mg-pickside');paintMake();}}
      else if(b.hasAttribute('data-mg-go'))goMake();
      else if(b.hasAttribute('data-mg-upside')){if(up){up.side=a('data-mg-upside');paintUp();}}
      else if(b.hasAttribute('data-mg-lib')){if(up){up.pick=a('data-mg-lib');if(!up.title){array(up.lib).forEach(function(x){if(x.libId===up.pick)up.title=text(x.name,MAX.title);});}paintUp();}}
      else if(b.hasAttribute('data-mg-publish'))publish();
      else if(b.hasAttribute('data-mg-admin')){if(admin){adm={team:null,g:{cat:'a',at:localInput(now()+3*864e5),home:'',away:''}};mode='admin';paint();win.scrollTo(0,0);}}
      else if(mode!=='admin'||!adm)return;
      else if(b.hasAttribute('data-mg-tnew')){adminRead();adm.team={id:'',name:'',color:'#14213d',roster:''};paint();}
      else if(b.hasAttribute('data-mg-tedit')){adminRead();var t=teams.by[a('data-mg-tedit')];if(t){adm.team={id:t.id,name:t.name,color:t.color,roster:rosterText(t.players)};paint();}}
      else if(b.hasAttribute('data-mg-tcancel')){adm.team=null;paint();}
      else if(b.hasAttribute('data-mg-tsave'))teamSave();
      else if(b.hasAttribute('data-mg-gsave'))matchSave();
      else if(b.hasAttribute('data-mg-ghide')){var g=find(a('data-mg-ghide'));if(g)adminCall('/rest/v1/ps_mgr_matches?id=eq.'+encodeURIComponent(g.id),{method:'PATCH',body:JSON.stringify({hidden:!g.hidden})},g.hidden?'경기를 다시 보이게 했습니다':'경기를 숨겼습니다');}
      else if(b.hasAttribute('data-mg-gdel')){var d=find(a('data-mg-gdel'));if(d&&win.confirm('«'+vs(d)+'» 경기를 삭제할까요? 올라온 미팅은 지워지지 않습니다.'))adminCall('/rest/v1/ps_mgr_matches?id=eq.'+encodeURIComponent(d.id),{method:'DELETE'},'경기를 삭제했습니다');}
    });
    return {
      render:function(){paint();},
      leave:function(){host.classList.remove('cs-editing');doc.body.classList.remove('pr-manager');seq++;},
      /* 작전판에서 «커뮤니티에 올리기»로 돌아왔다 — 그 미팅을 고른 채 올리기 화면 */
      upload:function(libId){var go=function(){if(active())startUp(String(libId||''));};if(matches)go();else load().then(go);},
      refresh:function(){if(sel)loadPosts(sel,true);},
      state:function(){return {mode:mode,sel:sel,cat:catF,side:sideF,admin:admin,matches:matches?matches.length:null,teams:teams?teams.list.length:null,posts:posts[sel]?posts[sel].length:null,ctx:ctx,busy:busy,error:error,missing:missing,diag:diag?String(diag&&diag.message||diag):''};}
    };
  }
  return {CAT:CAT,CATS:CATS,MAX:MAX,create:create,playersRead:playersRead,parseRoster:parseRoster,rosterText:rosterText,teamsRead:teamsRead,matchesRead:matchesRead,isOpen:isOpen,order:order,when:when,deadline:deadline,
    listRead:listRead,xiDefault:xiDefault,xiCheck:xiCheck,keepNames:keepNames,thumbDrop:thumbDrop,matchCardHTML:matchCardHTML,postCardHTML:postCardHTML,posOf:posOf,tab:null};
});
