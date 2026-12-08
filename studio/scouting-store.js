/* Candidate identity and board placements share one executive-only document.
   Pure reconciliation is also used by sync when an older client saves players only. */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PSScoutStore=api;})(typeof window!=='undefined'?window:this,function(){
  'use strict';
  var KEY='cs_scout_targets_v1', MAXLEN=1500000, BASIC=['name','num','foot','club','grade'];
  var own=function(o,k){return Object.prototype.hasOwnProperty.call(o||{},k);};
  var obj=function(x){return !!x&&typeof x==='object'&&!Array.isArray(x);};
  var copy=function(x){return x==null?x:JSON.parse(JSON.stringify(x));};
  var same=function(a,b){return JSON.stringify(a)===JSON.stringify(b);};
  /* 3.107 — 거절마다 분류 코드를 단다(문구는 그대로). 새 판 미뤄짐 기록에 «store_ready» 만 남아 어느 거절인지 몰랐다. */
  var fail=function(message,code){var e=new Error(message);e.psCode=code;return e;};
  function canon(x){
    if(Array.isArray(x))return '['+x.map(canon).join(',')+']';
    if(obj(x))return '{'+Object.keys(x).sort().map(function(k){return JSON.stringify(k)+':'+canon(x[k]);}).join(',')+'}';
    return JSON.stringify(x);
  }
  /* 3.107 — 이 문서를 쓰면 저장된 원문과 내용이 같은가(칸 순서는 보지 않는다). 순서만 다르면 길이가 같다. */
  function sameRaw(doc,raw){
    if(typeof raw!=='string')return false;
    var s=JSON.stringify(doc);if(s===raw)return true;if(s.length!==raw.length)return false;
    try{return canon(JSON.parse(s))===canon(JSON.parse(raw));}catch(_){return false;}
  }
  function safe(k){return typeof k==='string'&&k.length>0&&k!=='__proto__'&&k!=='constructor'&&k!=='prototype';}
  function valid(d){
    if(!obj(d)||(d.v!=null&&d.v!==1)||!Array.isArray(d.players))return false;
    var seen=new Set();
    if(!d.players.every(function(p){
      if(!obj(p)||!safe(p.id)||seen.has(p.id)||p.type&&p.type!=='target'||p.dbId!=null&&p.dbId!==''&&!safe(p.dbId))return false;seen.add(p.id);
      if(p.profile&&(!obj(p.profile)||!Object.keys(p.profile).every(safe)))return false;
      return !p._scoutRef||(obj(p._scoutRef)&&safe(p._scoutRef.id)&&(!p.dbId||p._scoutRef.id==='db:'+p.dbId));
    }))return false;
    if(!own(d,'scoutRegistry'))return true;
    var r=d.scoutRegistry;
    return obj(r)&&r.v===1&&obj(r.candidates)&&obj(r.meta)&&(!r.meta.pointSets||Array.isArray(r.meta.pointSets))&&Object.keys(r.candidates).every(function(k){
      var c=r.candidates[k];return safe(k)&&obj(c)&&c.id===k&&obj(c.info)&&(!c.info.profile||(obj(c.info.profile)&&Object.keys(c.info.profile).every(safe)))&&(!c.variants||Array.isArray(c.variants))&&(!c.edits||obj(c.edits))&&(!c.points||obj(c.points))&&(!c.ratings||obj(c.ratings));
    });
  }
  function idOf(p){return p&&p._scoutRef&&p._scoutRef.id||(p&&p.dbId?'db:'+p.dbId:'target:'+(p&&p.id||''));}
  function infoOf(p){var v={};BASIC.forEach(function(k){v[k]=p[k]==null?'':copy(p[k]);});v.profile=copy(p.profile||{});return v;}
  function variants(c,field,value,source){
    if(value===undefined||same(value,get(c.info,field)))return;
    c.variants=c.variants||[];
    if(!c.variants.some(function(x){return x.field===field&&same(x.value,value);}))c.variants.push({field:field,value:copy(value),source:source||'이전 기록'});
  }
  function get(o,path){return path.split('.').reduce(function(a,k){return a==null?undefined:a[k];},o);}
  function put(o,path,value){var ks=path.split('.');if(!ks.every(safe))throw new Error('지원하지 않는 후보 항목입니다.');var last=ks.pop(),v=o;ks.forEach(function(k){if(!obj(v[k]))v[k]={};v=v[k];});v[last]=copy(value);}
  function fields(info){var f=BASIC.slice();Object.keys(info&&info.profile||{}).filter(safe).forEach(function(k){f.push('profile.'+k);});return f;}
  function union(a,b){var out=copy(a||[]);(b||[]).forEach(function(x){if(!out.some(function(v){return same(v,x);}))out.push(copy(x));});return out;}
  function stampCmp(a,b){return (+a.at||0)-(+b.at||0)||String(a.id||'').localeCompare(String(b.id||''));}
  function mergeCandidate(a,b){
    if(!a)return copy(b);if(!b)return copy(a);
    var c=copy(a);c.info=c.info||{};c.edits=c.edits||{};
    if(c.scoreHistory||b.scoreHistory)c.scoreHistory=union(c.scoreHistory,b.scoreHistory);if(c.sourceHistory||b.sourceHistory)c.sourceHistory=union(c.sourceHistory,b.sourceHistory);
    (b.variants||[]).forEach(function(x){variants(c,x.field,x.value,x.source);});
    Array.from(new Set(fields(b.info||{}).concat(Object.keys(b.edits||{}).filter(function(f){var a=f.split('.');return a.length===2&&a[0]==='profile'&&safe(a[1]);})))).forEach(function(f){
      var x=get(b.info,f),old=get(c.info,f),be=b.edits&&b.edits[f],ae=c.edits[f];
      if(be&&(!ae||stampCmp(be,ae)>0)){put(c.info,f,x);variants(c,f,old,'이전 원본');c.edits[f]=copy(be);}
      else if((old==null||old==='')&&!ae){put(c.info,f,x);}
      else if(!same(old,x))variants(c,f,x,'다른 기기의 기록');
    });
    ['points','ratings'].forEach(function(k){
      c[k]=c[k]||{};Object.keys(b[k]||{}).filter(safe).forEach(function(f){
        var sk=k+'.'+f,be=b.edits&&b.edits[sk],ae=c.edits[sk];
        if(!own(c[k],f)||(be&&(!ae||stampCmp(be,ae)>0))){
          if(own(c[k],f)&&!same(c[k][f],b[k][f])){c.scoreHistory=c.scoreHistory||[];if(!c.scoreHistory.some(function(h){return h.kind===k&&h.key===f&&same(h.value,c[k][f]);}))c.scoreHistory.push({kind:k,key:f,value:c[k][f]});}
          c[k][f]=copy(b[k][f]);if(be)c.edits[sk]=copy(be);
        }else if(!same(c[k][f],b[k][f])){c.scoreHistory=c.scoreHistory||[];if(!c.scoreHistory.some(function(h){return h.kind===k&&h.key===f&&same(h.value,b[k][f]);}))c.scoreHistory.push({kind:k,key:f,value:copy(b[k][f])});}
      });
    });
    if(b.sourceEdit&&(!c.sourceEdit||stampCmp(b.sourceEdit,c.sourceEdit)>0)){if(c.source&&!same(c.source,b.source))c.sourceHistory=union(c.sourceHistory,[c.source]);c.source=copy(b.source);c.sourceEdit=copy(b.sourceEdit);}
    else if(b.source&&!c.source)c.source=copy(b.source);
    else if(b.source&&c.source&&!same(b.source,c.source))c.sourceHistory=union(c.sourceHistory,[b.source]);
    if(b.archiveEdit&&(!c.archiveEdit||stampCmp(b.archiveEdit,c.archiveEdit)>0)){c.archiveEdit=copy(b.archiveEdit);c.archivedAt=b.archivedAt||0;if(b.archivedAt&&b.archiveSeason)c.archiveSeason=String(b.archiveSeason);else delete c.archiveSeason;}
    return c;
  }
  function reconcile(previous,incoming){
    if(!valid(incoming))throw new Error('후보 자료 형식을 확인할 수 없습니다.');
    if(previous!=null&&!valid(previous))throw new Error('기존 후보 자료 형식을 확인할 수 없습니다.');
    var d=copy(incoming),pr=previous&&previous.scoutRegistry,ir=d.scoutRegistry;
    var reg={v:1,candidates:{},meta:copy(pr&&pr.meta||ir&&ir.meta||{}),metaHistory:union(pr&&pr.metaHistory,ir&&ir.metaHistory),placementHistory:{}};
    Object.keys(pr&&pr.placementHistory||{}).filter(safe).forEach(function(id){reg.placementHistory[id]=copy(pr.placementHistory[id]);});
    Object.keys(ir&&ir.placementHistory||{}).filter(safe).forEach(function(id){reg.placementHistory[id]=union(reg.placementHistory[id],ir.placementHistory[id]);});
    Object.keys(pr&&pr.candidates||{}).forEach(function(id){reg.candidates[id]=copy(pr.candidates[id]);});
    Object.keys(ir&&ir.candidates||{}).forEach(function(id){reg.candidates[id]=mergeCandidate(reg.candidates[id],ir.candidates[id]);});
    if(ir&&ir.meta){
      var pe=pr&&pr.metaEdit,ie=ir.metaEdit;
      if(!pr||(ie&&(!pe||stampCmp(ie,pe)>0))){
        if(pr&&!same(pr.meta,ir.meta)){if(!reg.metaHistory.some(function(x){return same(x,pr.meta);}))reg.metaHistory.push(copy(pr.meta));}
        reg.meta=copy(ir.meta);reg.metaEdit=copy(ie);
      }else{reg.metaEdit=copy(pe);if(!same(pr.meta,ir.meta)&&!reg.metaHistory.some(function(x){return same(x,ir.meta);}))reg.metaHistory.push(copy(ir.meta));}
    }else if(pr){reg.metaEdit=copy(pr.metaEdit);}
    /* Registry clients express removal with explicit hidden/archive stamps, never
       by omitting an ID they may not have received. Only a players-only legacy
       winner uses omission as a deletion; preserve that record as hidden. */
    var incomingIds=new Set();d.players.forEach(function(p){incomingIds.add(p.id);});
    (previous&&previous.players||[]).forEach(function(p){if(!incomingIds.has(p.id)){var q=copy(p);if(!ir)q._scoutHidden=true;d.players.push(q);}});
    d.players.forEach(function(p){
      var prior=(previous&&previous.players||[]).find(function(q){return q.id===p.id;});
      function observation(q){var x={};Object.keys(q).filter(function(k){return BASIC.indexOf(k)<0&&['id','type','profile','_scoutRef'].indexOf(k)<0;}).sort().forEach(function(k){x[k]=copy(q[k]);});return x;}
      if(prior){
        var before=observation(prior),after=observation(p);
        if(!same(before,after)){reg.placementHistory[p.id]=reg.placementHistory[p.id]||[];if(!reg.placementHistory[p.id].some(function(x){return same(x,before);}))reg.placementHistory[p.id].push(before);}
        if((prior._scoutHidden||prior._scoutMove)&&(!p._scoutMove||(prior._scoutMove&&stampCmp(prior._scoutMove,p._scoutMove)>0))){
          ['posId','posName','sbSeat','_scoutHidden','_scoutMove'].forEach(function(k){if(own(prior,k))p[k]=copy(prior[k]);else delete p[k];});
          if(!same(before,after)&&!reg.placementHistory[p.id].some(function(x){return same(x,after);}))reg.placementHistory[p.id].push(after);
          var applied=observation(p);if(!same(before,after)&&!reg.placementHistory[p.id].some(function(x){return same(x,applied);}))reg.placementHistory[p.id].push(applied);
        }
      }
      var id=idOf(p),c=reg.candidates[id];
      if(!c){c={id:id,info:infoOf(p),points:{},ratings:{},variants:[],edits:{}};reg.candidates[id]=c;}
      else fields(infoOf(p)).forEach(function(f){var val=get(infoOf(p),f);if(!same(val,get(c.info,f)))variants(c,f,val,'다른 배치의 기록');});
      if(prior&&idOf(prior)===id)fields(infoOf(prior)).forEach(function(f){var val=get(infoOf(prior),f);if(!same(val,get(c.info,f)))variants(c,f,val,'이전 배치의 기본정보');});
      p.type='target';p._scoutRef={id:id,base:{}};
      BASIC.forEach(function(k){p[k]=copy(c.info[k]==null?'':c.info[k]);p._scoutRef.base[k]=copy(p[k]);});
      p.profile=copy(c.info.profile||{});
      /* Photos live once in the private candidate registry. Old clients keep the
         text compatibility mirror; current clients resolve the photo by ID. */
      if(own(p.profile,'photo')){delete p.profile.photo;p._scoutRef.profilePhoto=true;}
      if(c.archivedAt)p._scoutHidden=true;
    });
    d.scoutRegistry=reg;return copy(d);
  }
  function edit(d,id,field,value,stamp){var c=d.scoutRegistry.candidates[id];if(!c)throw new Error('후보를 찾을 수 없습니다.');if(same(get(c.info,field),value))return;var before=get(c.info,field);put(c.info,field,value);variants(c,field,before,'수정 전');c.edits=c.edits||{};c.edits[field]=copy(stamp);}
  function score(d,id,key,value,stamp){var c=d.scoutRegistry.candidates[id];if(!c)throw new Error('후보를 찾을 수 없습니다.');if(!safe(key)||!Number.isInteger(value)||value<0||value>5)throw new Error('점수 형식을 확인해 주세요.');c.points=c.points||{};if(own(c.points,key)&&c.points[key]!==value){c.scoreHistory=c.scoreHistory||[];var prior={kind:'points',key:key,value:c.points[key]};if(!c.scoreHistory.some(function(x){return same(x,prior);}))c.scoreHistory.push(prior);}c.points[key]=value;c.edits=c.edits||{};c.edits['points.'+key]=copy(stamp);}
  /* season(선택) — 시즌에 담아 둔 보관(꼬리표 archiveSeason). 꼬리표 없는 보관은 예전 «후보 보관» 그대로, 보관을 풀면 꼬리표도 걷는다 */
  function archive(d,id,at,stamp,season){var c=d.scoutRegistry.candidates[id];if(!c)throw new Error('후보를 찾을 수 없습니다.');c.archivedAt=at;c.archiveEdit=copy(stamp);if(at&&season)c.archiveSeason=String(season);else delete c.archiveSeason;d.players.forEach(function(p){if(idOf(p)===id){p._scoutHidden=!!at;p._scoutMove=copy(stamp);}});}
  function importLegacy(d,legacy,ids,includeMeta){
    if(!obj(legacy)||!Array.isArray(legacy.players))throw new Error('이 기기의 후보 자료를 읽을 수 없습니다.');
    var reg=d.scoutRegistry;
    legacy.players.filter(function(p){return ids.indexOf(p.id)>=0;}).forEach(function(p){
      var id='db:'+p.id,info={name:p.nameKr||p.nameEn||'',num:p.num||'',foot:p.foot||'',club:p.club||p.formerClub||'',grade:p.grade||'',profile:{}};
      ['nameEn','nat','height','weight','photo'].forEach(function(k){if(p[k])info.profile[k]=copy(p[k]);});
      if(p.year)info.profile.dob=String(p.year);if(p.bio)info.profile.career=p.bio;
      var c={id:id,info:info,points:copy(p.points||{}),ratings:copy(p.ratings||{}),source:copy(p),variants:[],edits:{}};
      reg.candidates[id]=mergeCandidate(reg.candidates[id],c);
    });
    if(includeMeta){
      var source=copy(legacy.meta||{});reg.metaHistory=reg.metaHistory||[];
      if(!reg.metaHistory.some(function(x){return same(x,source);}))reg.metaHistory.push(source);
      reg.meta.pointSets=reg.meta.pointSets||[];
      (source.pointSets||[]).forEach(function(set){if(!reg.meta.pointSets.some(function(x){return same(x,set);}))reg.meta.pointSets.push(copy(set));});
    }
    return d;
  }
  /* ══ 3.386 · 겹친 «자리 없음» 줄 접기 + 화면 쪽 줄 지키기(제보 a1e2b866 «자꾸 중복이 뜨기도 합니다») ════════════
     운영 실측(11/29): 한 후보에 배치 줄 3(자리 하나 + 자리 없음 둘) · 새로 등록한 후보에 1분 30초 동안 자리 없는 줄 6.
     경로: 동기화 회차 동안(후보 문서 scout_not_ready) 선수단 문서가 다시 읽히면(scout.html load) 화면 쪽 후보 줄이 통째로 빠졌고,
           그 상태에서 프로필을 열면(scOpenCandidate) 문서에 줄이 있는데도 새 줄을 만들었다. 저장은 빠진 줄을 지우지 않으므로 쌓이기만 했다.
     ① keeper — 지금만 못 읽는 다시 읽기에서는 화면에 있던 후보 줄을 그대로 둔다(같은 계정 · 같은 팀일 때만).
     ② fold — 이미 쌓인 줄은 지우지 않고 화면에 올릴 때만 접는다: 같은 후보의 자리 없는 줄 가운데, 적힌 것이 다른 줄에 다 들어 있는 줄.
        문서(다른 기기 · 옛 판 앱이 같이 읽는다)는 손대지 않는다. 자리에 붙은 줄 · 다른 내용이 적힌 줄은 그대로 보인다. */
  var SHELL=['id','type','posId','posName','dbId','profile','_scoutRef','_scoutHidden','_scoutMove'].concat(BASIC);
  function blank(v){
    if(v==null||v===''||v===false)return true;
    if(typeof v==='string')return !v.trim();
    if(Array.isArray(v))return v.every(blank);
    return obj(v)&&Object.keys(v).every(function(k){return blank(v[k]);});
  }
  function extra(p){var o={};Object.keys(p).forEach(function(k){if(SHELL.indexOf(k)<0&&!blank(p[k]))o[k]=p[k];});return o;}
  function spare(rows){
    var by={},out={};
    (rows||[]).forEach(function(p){if(!obj(p))return;var id=idOf(p);(by[id]=by[id]||[]).push(p);});
    Object.keys(by).forEach(function(id){
      var g=by[id];if(g.length<2)return;
      var kept=g.filter(function(p){return !!p.posId;});
      g.filter(function(p){return !p.posId;}).map(function(p,i){var x=extra(p);return {p:p,x:x,n:Object.keys(x).length,i:i};})
        .sort(function(a,b){return b.n-a.n||a.i-b.i;})   /* 적힌 것이 많은 줄부터 남긴다 · 같으면 먼저 만든 줄 */
        .forEach(function(r){
          if(kept.some(function(k){return Object.keys(r.x).every(function(f){return same(r.x[f],k[f]);});}))out[r.p.id]=1;
          else kept.push(r.p);
        });
    });
    return out;
  }
  function fold(rows){var s=spare(rows);return (rows||[]).filter(function(p){return !obj(p)||!s[p.id];});}
  function keeper(){
    var scope=null,why='';
    return {
      ok:function(now){scope=String(now||'');why='';},
      lost:function(e){why=String(e&&e.psCode||'unknown');return [];},
      why:function(){return why;},
      /* prev = 다시 읽기 직전 화면의 후보 줄 · players = 다시 읽은 명단 · now = 지금 계정 · 팀 */
      back:function(prev,players,now){
        if(why!=='scout_not_ready'||!scope||scope!==String(now||''))return [];
        var ids={};(players||[]).forEach(function(p){if(p)ids[p.id]=1;});
        return (prev||[]).filter(function(p){return p&&p.type==='target'&&!ids[p.id];});
      }
    };
  }
  function project(d,p,onEdit){
    var id=idOf(p),current=function(){return (typeof d==='function'?d():d).scoutRegistry.candidates[id];};if(!current())return p;
    BASIC.forEach(function(k){Object.defineProperty(p,k,{configurable:true,enumerable:true,get:function(){var value=current().info[k];return value==null?'':value;},set:function(v){onEdit(id,k,v);}});});
    var pf=new Proxy({},{get:function(o,k){return (current().info.profile||{})[k];},ownKeys:function(){return Object.keys(current().info.profile||{});},getOwnPropertyDescriptor:function(){return {enumerable:true,configurable:true};},set:function(o,k,v){onEdit(id,'profile.'+k,v);return true;},deleteProperty:function(o,k){onEdit(id,'profile.'+k,undefined);return true;}});
    Object.defineProperty(p,'profile',{configurable:true,enumerable:true,get:function(){return pf;},set:function(v){Object.keys(v||{}).forEach(function(k){onEdit(id,'profile.'+k,v[k]);});}});
    return p;
  }
  function parsePoints(text){var sections=[],cur={name:'',qs:[]};String(text||'').split(/\r?\n/).forEach(function(s){s=s.trim();if(!s)return;if(s.indexOf('##')===0){if(cur.qs.length)sections.push(cur);cur={name:s.replace(/^#+\s*/,''),qs:[]};}else cur.qs.push(s.replace(/^[-*·]\s*/,''));});if(cur.qs.length)sections.push(cur);return sections;}
  function context(win,requireReady){
    var ls=win.localStorage,s=JSON.parse(ls.getItem('ps_sync_session')||'null'),wid=ls.getItem('ps_active_ws'),seal=ls.getItem('ps_cache_owner_v1'),owner=JSON.parse(seal||'null');
    var ws=JSON.parse(ls.getItem('ps_ws_list')||'[]').find(function(w){return w.id===wid;});
    var sync=win.PSSync;try{var host=win;for(var i=0;i<4&&!sync;i++){if(host.parent===host)break;host=host.parent;sync=host.PSSync;}}catch(_){}
    var perms=win.PSPerms,role=perms&&perms.role&&perms.role();
    var why=!s||!s.uid||!wid||!owner||owner.uid!==s.uid||owner.wid!==wid||!ws||ws.kind!=='team'?'scout_session'
      :!sync||!sync.dataUnlocked||!sync.dataUnlocked()?'scout_locked'
      :!sync.keyReady||(requireReady!==false&&!sync.keyReady(KEY,wid))?'scout_not_ready'
      :!perms||!perms.canEdit||!perms.canEdit('scout')||(role!=='executive'&&role!=='admin')?'scout_role':'';
    if(why)throw fail('팀의 후보 자료와 권한을 확인 중이에요.',why);
    return JSON.stringify([wid,s.uid,seal]);
  }
  function createClient(win){
    var state={doc:null,raw:undefined,owner:null,verified:false,pending:null},counter=0;
    function stamp(){return {at:Date.now(),id:Math.random().toString(36).slice(2)+'-'+(++counter)};}
    function read(){
      var owner=context(win),raw=win.localStorage.getItem(KEY);
      if(state.owner!==owner||state.raw!==raw||!state.doc){
        state.owner=owner;state.raw=raw;state.doc=reconcile(null,raw==null?{v:1,players:[]}:JSON.parse(raw));state.verified=false;
      }
      return state.doc;
    }
    function prepare(){
      try{read();}catch(e){return Promise.reject(e);}   /* 2.796 — 세션·권한 없을 때 context() 의 동기 throw 를 거부로(호출부 catch 가 받게) */
      var owner=state.owner,raw=state.raw;
      if(!win.PSStorage||!win.PSStorage.sharedReady||!win.PSStorage.sharedVerified)return Promise.reject(new Error('기기 저장소를 확인할 수 없습니다.'));
      return win.PSStorage.sharedReady(KEY).then(function(){
        if(raw!=null)return win.PSStorage.sharedVerified(KEY,raw);
        return win.storage.get(KEY).then(function(v){if(v&&v.value)throw new Error('후보 저장소가 서로 다릅니다.');});
      }).then(function(){if(context(win)!==owner||win.localStorage.getItem(KEY)!==raw)throw new Error('후보 자료가 바뀌었습니다. 다시 열어 주세요.');state.verified=true;return state.doc;});
    }
    function check(){
      var why=!state.doc?'scout_unread':!state.verified?'scout_unverified':context(win)!==state.owner?'scout_owner':win.localStorage.getItem(KEY)!==state.raw?'scout_raw_changed':'';
      if(why)throw fail('후보 자료가 갱신됐습니다. 다시 열어 주세요.',why);
    }
    /* 3.107 — 이 문서를 지금 기준(state.raw)에 저장해도 바뀌는 것이 없는가. 확인 중(check 거절)이어도 판정할 수 있다. */
    /* 3.305 — 후보 문서가 아직 없는 팀(raw 없음 = 후보를 한 번도 저장하지 않은 팀)도 «쓸 후보가 하나도 없으면» 바뀐 것이 없다.
       예전엔 raw 가 글이 아니면 늘 «바뀜»이라, 선수단 저장(선수 기준 · 출석 · 메모 …)마다 빈 후보 문서를 쓰려 했고
       그 순간 후보 자료가 확인 중이면 거절된 실패가 재시도 없이 남았다(3.107 과 같은 길 — CI team-criteria «확인 중» 30초 · 저장 확인과 새 판 적용이 막힘).
       빈 문서 기준은 read() 가 raw 없음에서 만드는 것과 같은 reconcile(null,{v:1,players:[]}). 후보가 하나라도 있으면 예전처럼 «바뀜». */
    function unchanged(doc){
      if(!state.doc)return false;
      try{
        var next=reconcile(state.doc,doc);
        if(typeof state.raw==='string')return sameRaw(next,state.raw);
        return state.raw==null&&sameRaw(next,JSON.stringify(reconcile(null,{v:1,players:[]})));
      }catch(_){return false;}
    }
    function save(doc){
      check();var next=reconcile(state.doc,doc),raw=JSON.stringify(next),owner=state.owner;
      if(raw.length>MAXLEN){state.doc=reconcile(null,state.raw==null?{v:1,players:[]}:JSON.parse(state.raw));throw fail('후보 자료가 저장 한도를 넘었습니다. 방금 추가한 사진이나 가져올 자료를 줄여 다시 시도해 주세요. 기존 저장은 그대로 있습니다.','scout_too_large');}
      if(!win.psSaveShared||!win.psSaveShared(KEY,raw))throw fail('후보 자료를 저장하지 못했습니다.','scout_write_failed');
      state.doc=next;state.raw=raw;
      var p=win.PSStorage.sharedReady(KEY).then(function(){
        /* Sync may temporarily close keyReady after this write was accepted.
           Completion verifies the admitted owner's current exact draft, while
           check() still requires keyReady before every subsequent mutation. */
        if(context(win,false)!==owner)throw new Error('팀이 바뀌어 저장 확인을 중단했습니다.');
        var expected=state.raw;if(win.localStorage.getItem(KEY)!==expected)throw new Error('후보 저장 확인 중 자료가 바뀌었습니다.');
        return win.PSStorage.sharedVerified(KEY,expected).then(function(){
          if(context(win,false)!==owner||win.localStorage.getItem(KEY)!==expected)throw new Error('후보 저장 확인 중 팀이나 자료가 바뀌었습니다.');
        });
      });state.pending=p;p.catch(function(){if(state.owner===owner&&state.pending===p)state.verified=false;});return p;
    }
    function retry(){var owner=state.owner,raw=state.raw;if(context(win,false)!==owner||win.localStorage.getItem(KEY)!==raw)return Promise.reject(new Error('후보 자료가 바뀌어 이전 저장을 다시 쓰지 않습니다.'));return win.PSStorage.sharedVerified(KEY,raw).then(function(){if(context(win,false)!==owner||win.localStorage.getItem(KEY)!==raw)throw new Error('후보 저장 확인 중 팀이나 자료가 바뀌었습니다.');state.verified=true;return true;});}
    return {read:read,prepare:prepare,check:check,unchanged:unchanged,save:save,retry:retry,stamp:stamp,state:state};
  }
  /* 3.419 — 제보 ccf54027 «추천에서 확정을 누르면 적용이 안 됩니다 · 포지션도»: 후보 문서가 «확인 중»일 때 누른 변경은
     거절되고 다시 시도하지 않아 값이 버려졌다. 누른 뜻(run)을 쥐고 있다가 확인이 풀리면 그때 적용한다.
     o:{key,check(던지면 아직),kick(다시 확인 깨우기),run,wait(처음 기다릴 때 한 번),fail(끝내 안 풀림),tries,every,timer}
     같은 key 의 앞선 대기는 새 누름이 대신한다. 돌려주는 값: 바로 했으면 true, 기다리면 false. */
  var holds={};
  function whenReady(o){
    var key=o.key||'',tok={},n=0,max=o.tries==null?50:o.tries,timer=o.timer||setTimeout;
    function ok(){try{o.check();return true;}catch(e){return false;}}
    if(ok()){delete holds[key];o.run();return true;}
    holds[key]=tok;if(o.wait)o.wait();
    (function go(){
      if(holds[key]!==tok)return;
      if(ok()){delete holds[key];o.run();return;}
      if(n++>=max){delete holds[key];if(o.fail)o.fail();return;}
      if(o.kick)try{o.kick();}catch(e){tok.err=e;}
      timer(go,o.every||300);
    })();
    return false;
  }
  /* ══ 3.421 · 같은 id 가 선수단과 후보 문서에 함께 있던 줄(제보 a749a44d «마지막 선수를 확정을 누르면 적용되지 않습니다») ══
     후보 프로필 «구분 › 우리 선수»(와 옛 «합류»)는 후보 줄의 type 만 바꿔 선수단 문서로 옮겼고, 후보 문서의 줄은 지우지 않아
     (reconcile — 빠진 줄은 지우지 않는다) 같은 id 가 두 문서에 남았다. 다시 열면 화면에 같은 id 가 둘이라, 스카우팅 줄에서 누른
     단계 · 포지션이 먼저 찾힌 선수단 줄에 적혔다(운영: 한 팀 11명 · 다른 팀 1명).
     joined  — 이 후보가 이미 선수단에 있는가(불러오기 표식 · 옛 방식으로 옮긴 줄의 dbId · 옛 후보 id)
     joinCopy — 후보 줄 → 새 id 의 선수단 선수(후보 줄은 그대로 둔다 — «스카우팅에서 불러오기»와 같은 뜻)
     untwin  — 이미 겹친 줄: 후보 문서의 그 줄은 숨기고(_scoutHidden) 같은 내용을 새 id(옛 id + 'sc' — 기기마다 같은 값이라
               두 기기가 같이 풀어도 한 줄)로 둔다. 후보 줄에 단계 · 포지션이 비어 있으면 선수단 줄에 잘못 적힌 값을 옮긴다.
               풀 것이 없으면 null. 선수단 문서는 건드리지 않는다. */
  function joined(roster,cid){return (roster||[]).some(function(x){return obj(x)&&x.type!=='target'&&!x.grad&&(obj(x.joinedFrom)&&x.joinedFrom.cid===cid||!!x.dbId&&'db:'+x.dbId===cid||'target:'+x.id===cid);});}
  function joinCopy(p,id,now){
    var c=copy(p),cid=idOf(p);['_scoutRef','_scoutHidden','_scoutMove','sbSeat','dbId','scout','scoutSt'].forEach(function(k){delete c[k];});
    c.id=id;c.type='ours';c.manual=true;if(c.status==null)c.status='ok';if(!obj(c.profile))c.profile={};if(c.club&&!c.profile.team)c.profile.team=c.club;
    c.joinedFrom={at:now,cid:cid,scoutSt:p.scoutSt||'',grade:p.grade||''};return c;
  }
  function untwin(doc,roster){
    if(!valid(doc))return null;
    var ours={};(roster||[]).forEach(function(x){if(obj(x)&&x.type!=='target'&&safe(x.id))ours['='+x.id]=x;});
    var hit=doc.players.filter(function(p){return !p._scoutHidden&&own(ours,'='+p.id);});if(!hit.length)return null;
    var d=copy(doc);
    hit.forEach(function(h){
      var p=d.players.find(function(q){return q.id===h.id;}),o=ours['='+h.id],nid=p.id+'sc';
      if(!d.players.some(function(q){return q.id===nid;})){
        var n=copy(p);n.id=nid;delete n._scoutMove;delete n._scoutHidden;
        if(!n.scoutSt&&o.scoutSt)n.scoutSt=o.scoutSt;
        if(!n.posId&&o.posId){n.posId=o.posId;if(o.posName)n.posName=o.posName;else delete n.posName;}
        d.players.push(n);
      }
      p._scoutHidden=true;
    });
    return d;
  }
  return {joined:joined,joinCopy:joinCopy,untwin:untwin,whenReady:whenReady,KEY:KEY,MAXLEN:MAXLEN,BASIC:BASIC,valid:valid,idOf:idOf,copy:copy,sameRaw:sameRaw,reconcile:reconcile,edit:edit,score:score,archive:archive,importLegacy:importLegacy,project:project,parsePoints:parsePoints,context:context,createClient:createClient,spare:spare,fold:fold,keeper:keeper};
});
