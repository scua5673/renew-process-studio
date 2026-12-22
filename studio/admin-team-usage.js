/* Read-only usage of team operations. Inspect the same admin audit metadata
   as Recent activity, scoped by workspace so one busy team can't hide another. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.PSAdminTeamUsage=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  var DAY=86400000,LIMIT=1000;
  // Only shared operational documents. Permissions, settings, personal IDP,
  // library metadata and generic workspace timestamps don't establish use.
  var areas=new Map([
    ['process_coach_v1','일정·훈련 계획'],['cs_assign_v1','담당자 배정'],
    ['cs_squad_v1','선수단'],['scout_tool_v1','선수단·평가'],
    ['cs_scout_targets_v1','스카우팅'],['cs_team_notice_v1','팀 공지'],
    ['cs_team_matches_v1','팀 경기'],['cs_gamemodel_v1','게임모델'],['cs_terms_v1','공용어']
  ]);
  function inspect(team,rows,now){
    var ok=Array.isArray(rows),capped=ok&&rows.length>=LIMIT,entries=[];
    if(ok)rows.forEach(function(r){
      if(!r||r.workspace_id!==team.id||!r.user_id||!areas.has(r.k)||!['insert','update'].includes(r.action))return;
      var at=Date.parse(r.at);
      if(at>=now-30*DAY&&at<=now)entries.push({at:at,area:areas.get(r.k),actor:r.user_id});
    });
    entries.sort(function(a,b){return b.at-a.at;});
    var last=entries.length?entries[0].at:0;
    var status=last?(last>=now-7*DAY?'week':'month'):(!ok||capped?'unknown':'none');
    var modules=new Map(),actors=new Set(),days=new Set();
    entries.forEach(function(e){
      if(!modules.has(e.area))modules.set(e.area,{area:e.area,last:e.at,count:0});
      modules.get(e.area).count++;actors.add(e.actor);
      days.add(new Date(e.at).toDateString());
    });
    return {team:team,status:status,last:last,capped:capped,ok:ok,days:days.size,actors:actors.size,
      modules:Array.from(modules.values()),recent:entries.slice(0,8)};
  }
  function filter(rows,period,search){
    var q=String(search||'').trim().toLowerCase();
    return rows.filter(function(r){
      var t=r.team;
      return (period==='all'||r.status===period||period==='month'&&r.status==='week')&&
        (!q||[t.name,t.owner_name,t.owner_email].join(' ').toLowerCase().includes(q));
    }).sort(function(a,b){return b.last-a.last||String(a.team.name).localeCompare(String(b.team.name),'ko');});
  }
  async function collect(teams,request,current,progress){
    var list=teams.filter(function(t){return t&&t.id&&t.kind==='team';}),next=0,done=0,out=[];
    async function worker(){
      while(current()&&next<list.length){
        var t=list[next++],rows=[];
        // No recent write to *any* key rules out a recent operational write.
        var last=Date.parse(t.last_kv);
        if(t.last_kv!==null&&(!Number.isFinite(last)||last>=Date.now()-30*DAY)){
          try{
            rows=await request('rpc/ps_admin_recent_activity?select=workspace_id,k,action,at,user_id',
              {method:'POST',body:JSON.stringify({p_wid:t.id,p_days:30,p_limit:LIMIT})});
          }catch(_){rows=null;}
        }
        if(!current())return;
        out.push(inspect(t,rows,Date.now()));
        if(progress)progress(++done,list.length);
      }
    }
    await Promise.all([worker(),worker(),worker()]);
    return out;
  }
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  var labels={week:'최근 7일',month:'8~30일 전',none:'기록 없음',unknown:'미확인'};
  function status(r){return '<span class="atu-status atu-'+r.status+'">'+labels[r.status]+'</span>';}
  function name(t){return esc(t.name||'이름 없는 팀');}
  function owner(t){return esc(t.owner_name||t.owner_email||'소유자 미확인');}
  function metric(label,v){return '<div><dt>'+label+'</dt><dd>'+(v==null?'미확인':esc(v))+'</dd></div>';}
  function create(o){
    var host=o.host,round=0,rows=[],selected='',period='month',search='',stamp='';
    function context(){var c=o.context();return c&&c.ready?c.uid+':'+c.epoch:'';}
    function valid(){return !!stamp&&context()===stamp;}
    function deactivate(){round++;stamp='';rows=[];selected='';search='';period='month';host.replaceChildren();}
    function details(r){
      if(!r)return '';
      var t=r.team,plus=r.capped?'+':'';
      return '<div class="atu-title"><div>'+status(r)+'<h2>'+name(t)+'</h2><p>소유자 · '+owner(t)+'</p></div>'+
        '<div class="atu-actions"><button type="button" class="hbtn" data-atu-go="team">팀 관리</button>'+
        (t.lib_count>0?'<button type="button" class="hbtn" data-atu-go="library">팀 콘텐츠</button>':'')+'</div></div>'+
        '<dl class="atu-kpi">'+metric('멤버',t.member_count??t.members)+metric('콘텐츠',t.lib_count)+
        metric('저장한 멤버',r.ok?r.actors+plus:null)+metric('활동 일수',r.ok?r.days+plus:null)+'</dl>'+
        (!r.ok?'<p class="atu-warn">변경 기록을 조회하지 못했습니다. 새로고침해 주세요.</p>':'')+
        (r.capped?'<p class="atu-warn">최근 변경 1,000건까지만 확인했습니다. 실제 활동은 더 많을 수 있습니다.</p>':'')+
        (!r.last?(r.status==='none'?'<p class="empty">최근 30일간 팀운영 자료를 저장한 기록이 없습니다.</p>':''):
          '<h3>운영 항목별 최근 저장 · 30일</h3><ul class="atu-modules">'+r.modules.map(function(m){
            return '<li><b>'+esc(m.area)+'</b><span>'+m.count+plus+'건</span><time>'+esc(o.date(m.last))+'</time></li>';
          }).join('')+'</ul><h3>최근 변경</h3><ul class="atu-log">'+r.recent.map(function(e){
            return '<li><b>'+esc(o.person(e.actor)||'이름 미확인')+'</b><span>'+esc(e.area)+'</span><time>'+esc(o.date(e.at))+'</time></li>';
          }).join('')+'</ul>');
    }
    function paint(){
      if(!valid())return;
      var visible=filter(rows,period,search),r=visible.find(function(r){return r.team.id===selected;})||visible[0];
      selected=r?r.team.id:'';
      host.querySelectorAll('[data-atu-period]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.atuPeriod===period));});
      var list=host.querySelector('.atu-list'),scroll=list.scrollTop;
      list.innerHTML=visible.map(function(item){
        var t=item.team;
        return '<button type="button" data-atu-id="'+esc(t.id)+'" aria-pressed="'+(selected===t.id)+'"><span><b>'+name(t)+'</b>'+status(item)+'</span>'+
          '<small>'+owner(t)+'</small><small>'+(item.last?esc(item.modules[0].area)+' · '+esc(o.date(item.last)):labels[item.status])+'</small></button>';
      }).join('')||'<p class="empty">조건에 맞는 팀이 없습니다.</p>';
      list.scrollTop=scroll;
      var detail=host.querySelector('.atu-detail');
      detail.hidden=!r;detail.innerHTML=details(r);detail.scrollTop=0;
    }
    function render(){
      var partial=rows.filter(function(r){return r.status==='unknown';}).length;
      var groups=[['month','최근 30일'],['week','최근 7일'],['all','전체 팀'],['none','기록 없음']];
      if(partial)groups.push(['unknown','미확인']);
      if(period==='unknown'&&!partial)period='month';
      if(!filter(rows,period).length&&period==='month')period='all';
      host.innerHTML='<div class="atu-summary"><h2>팀운영 현황</h2>'+
        '<p>최근 30일간 일정·훈련, 선수단, 경기 등 팀운영 자료를 저장한 기록을 집계합니다. 개인 공간과 보관함 저장은 제외합니다.</p>'+
        '<div class="atu-controls"><div>'+groups.map(function(g){
          return '<button type="button" data-atu-period="'+g[0]+'">'+g[1]+' <b>'+filter(rows,g[0]).length+'</b></button>';
        }).join('')+'</div><input type="search" aria-label="팀 이름 또는 소유자 검색" placeholder="팀 이름 또는 소유자 검색"></div></div>'+
        '<section class="atu-list panel" aria-label="팀 목록"></section><section class="atu-detail panel" aria-label="팀운영 상세" tabindex="-1"></section>';
      host.querySelector('input').value=search;
      paint();
    }
    async function load(teams){
      var ticket=++round;stamp=context();rows=[];
      if(!valid())return;
      if(teams===null){host.innerHTML='<p class="atu-warn">팀 목록을 불러오지 못했습니다. 새로고침해 주세요.</p>';return;}
      host.innerHTML='<p class="loading" role="status">팀운영 기록을 확인하고 있습니다…</p>';
      if(!teams)return;
      var live=function(){return ticket===round&&valid();};
      var data=await collect(teams,o.request,live,function(n,total){
        if(live())host.firstElementChild.textContent='팀운영 기록 확인 중 · '+n+' / '+total;
      });
      if(!live())return;
      rows=data;render();
    }
    host.oninput=function(e){if(valid()&&e.target.tagName==='INPUT'){search=e.target.value;selected='';paint();}};
    host.onclick=function(e){
      var b=e.target.closest('button');
      if(!valid()||!b||!host.contains(b))return;
      if(b.dataset.atuPeriod){period=b.dataset.atuPeriod;selected='';paint();host.querySelector('.atu-list').scrollTop=0;host.querySelector('[data-atu-period="'+period+'"]').focus({preventScroll:true});}
      else if(b.dataset.atuId){
        selected=b.dataset.atuId;paint();
        var detail=host.querySelector('.atu-detail');
        if(window.innerWidth<=900)detail.scrollIntoView({block:'start'});
        detail.focus({preventScroll:true});
      }else if(b.dataset.atuGo&&selected)o.open(b.dataset.atuGo,selected);
    };
    return {load:load,deactivate:deactivate};
  }
  return {create:create,inspect:inspect,collect:collect,filter:filter};
});
