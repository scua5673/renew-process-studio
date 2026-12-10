/* 3.398 — 커뮤니티 «감독» 칸(«내가 감독이라면»)의 작전판 쪽.
   커뮤니티가 경기 · 맡은 팀 · 선발 11명을 보내면(셸 → __psManagerMeet) 경기 «＋ 새 미팅»과 같은 길(__meetingFromMatch · 포메이션 창 · 기본 장)로
   새 미팅을 만들고, 그 기본 장에 두 팀 색과 선수 이름 · 등번호를 입힌다. 만든 미팅의 편집 막대에 «커뮤니티에 올리기»를 둔다(저장하고 닫은 뒤 «감독» 칸의 올리기 화면으로).
   board.html 은 그대로 — __meetTplSlides 를 처음 쓸 때 맨 바깥에서 감싼다(포메이션 창이 자리를 바꾼 뒤의 판을 받는다). 저장 칸 · 저장 키 없음. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSBoardManager=api;
  if(root&&root.document&&/\/studio\/board\.html/.test(String(root.location&&root.location.pathname)))api.install(root);
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  var LINES=['GK','DF','MF','FW'],HEX=/^#[0-9a-f]{6}$/i;
  function array(v){return Array.isArray(v)?v:[];}
  function text(v,n){return String(v==null?'':v).replace(/\s+/g,' ').trim().slice(0,n);}
  /* 토큰의 포지션 표시(GK · LB · RCB · DM · LW · ST …) → 줄 */
  function lineOf(pos){pos=String(pos||'').toUpperCase();if(pos==='GK')return 'GK';if(/B$/.test(pos)||pos==='DF')return 'DF';if(/M$/.test(pos)||pos==='MF')return 'MF';return 'FW';}
  function teamClean(t){
    t=t&&typeof t==='object'?t:{};
    return {name:text(t.name,30),color:HEX.test(t.color||'')?String(t.color).toLowerCase():'',xi:array(t.xi).slice(0,11).map(function(p){p=p||{};
      return {no:String(p.no==null?'':p.no).replace(/\D/g,'').slice(0,2),name:text(p.name,20),pos:LINES.indexOf(p.pos)>=0?p.pos:''};}).filter(function(p){return p.name;})};
  }
  function clean(p){p=p&&typeof p==='object'?p:{};return {name:text(p.name,40),us:teamClean(p.us),op:teamClean(p.op)};}
  /* tokens = 한 팀의 토큰 [{num,pos}](번호마다 하나) · xi = 고른 선수 [{no,name,pos}] → {옛 번호:{name,num}}.
     같은 줄(GK · DF · MF · FW)끼리 차례대로, 남은 선수는 남은 자리에. 등번호가 하나라도 비었거나 겹치면 번호는 자리 번호 그대로(이름만). */
  function assign(tokens,xi){
    var out={},left=[],free=[],by={},nos={},useNo=xi.length>0;
    xi.forEach(function(p){if(!p.no||nos[p.no])useNo=false;nos[p.no]=1;(by[p.pos||'MF']=by[p.pos||'MF']||[]).push(p);});
    LINES.forEach(function(ln){
      var rows=by[ln]||[];
      tokens.filter(function(t){return lineOf(t.pos)===ln;}).forEach(function(t){var p=rows.shift();if(p)out[t.num]=p;else free.push(t);});
      left=left.concat(rows);
    });
    free.forEach(function(t){var p=left.shift();if(p)out[t.num]=p;});
    Object.keys(out).forEach(function(k){out[k]={name:out[k].name,num:useNo?out[k].no:k};});
    return out;
  }
  function teamTokens(snap,team){
    var seen={},out=[];
    array(snap&&snap.players).forEach(function(p){if(!p||p.coach||p.team!==team)return;var n=String(p.num==null?'':p.num).trim();if(!n||seen[n])return;seen[n]=1;out.push({num:n,pos:p.pos||''});});
    return out;
  }
  function light(hex){var n=parseInt(String(hex).slice(1),16);return ((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>170;}
  /* slides = __meetTplSlides 가 낸 장 [{title,snap}] — 그 자리에서 고친다. 우리 = blue · 상대 = red(미팅 기본 장의 약속) */
  function dress(slides,ctx){
    var list=array(slides).filter(function(s){return s&&s.snap&&typeof s.snap==='object';});
    [['blue',ctx.us],['red',ctx.op]].forEach(function(pair){
      var team=pair[0],t=pair[1],base=null,map={};
      list.forEach(function(s){if(!base&&teamTokens(s.snap,team).length>=11)base=s.snap;});
      if(base&&t.xi.length)map=assign(teamTokens(base,team),t.xi);
      list.forEach(function(s){
        var sn=s.snap;
        if(t.color){sn.teamColors=Object.assign({},sn.teamColors);sn.teamColors[team]=t.color;
          if(light(t.color)){sn.teamTxtC=Object.assign({},sn.teamTxtC);sn.teamTxtC[team]='#14161a';}}
        array(sn.players).forEach(function(p){if(!p||p.coach||p.team!==team||p.meetingRole)return;var m=map[String(p.num==null?'':p.num).trim()];if(m){p.name=m.name;p.num=m.num;}});
      });
    });
    return slides;
  }
  function install(win){
    if(!win||!win.document||win.__psBoardManager)return win&&win.__psBoardManager;
    var doc=win.document,pending=null,made='',want='',wantT=0,diag=null,B={};
    function note(e){diag=e;}
    function say(m){if(typeof win.toast==='function')win.toast(m);}
    function wrapTpl(){
      var t=win.__meetTplSlides;if(typeof t!=='function'||t.__psMgr)return typeof t==='function';
      var g=function(){var out=t.apply(this,arguments);if(pending&&Array.isArray(out))dress(out,pending);return out;};
      g.__psMgr=1;g.__psForm=t.__psForm;g.__psFormRaw=t.__psFormRaw;win.__meetTplSlides=g;return true;
    }
    /* 방금 만든 미팅을 처음 열 때의 «예전에 만든 미팅을 새 규칙으로 맞췄습니다»(리저브 표식 보정)는 새 미팅엔 틀린 말 — 그 한 번만 삼킨다 */
    function quiet(){
      var t=win.__meetUpgradeText;if(typeof t!=='function'||t.__psMgr)return;
      var g=function(){return pending?'':t.apply(this,arguments);};
      g.__psMgr=1;win.__meetUpgradeText=g;
    }
    function bar(){return doc.getElementById('vCreateBar');}
    function editing(){var b=bar();return !!(b&&b.classList.contains('on')&&made&&win.__curVaultId===made&&!win.__vaultReadOnly);}
    function sync(){
      var b=bar(),btn=doc.getElementById('vCreateMgrUp');
      if(b&&!btn){btn=doc.createElement('button');btn.type='button';btn.id='vCreateMgrUp';btn.className='btn ghost';btn.style.display='none';btn.textContent='커뮤니티에 올리기';btn.title='저장하고 닫은 뒤 커뮤니티 «감독» 칸의 올리기 화면으로 갑니다';
        btn.addEventListener('click',function(e){e.stopPropagation();send();});b.insertBefore(btn,doc.getElementById('vCreateSave'));}
      /* 3.424 — hidden 속성은 board.html 의 .btn{display:inline-flex} 에 져서 모든 미팅 편집 막대에 이 단추가 보였다 → display 로 숨긴다 */
      if(btn){var on=editing(),dv=on?'':'none';if(btn.hidden===on)btn.hidden=!on;if(btn.style.display!==dv)btn.style.display=dv;}
      if(want&&b&&!b.classList.contains('on')){var id=want;want='';win.clearTimeout(wantT);
        win.setTimeout(function(){win.parent.postMessage({source:'board',type:'managerUpload',libId:id},'*');},350);}
    }
    function send(){
      var save=doc.getElementById('vCreateSave');if(!editing()||!save)return;
      want=made;win.clearTimeout(wantT);wantT=win.setTimeout(function(){want='';},20000);
      save.click();
    }
    B.open=function(p){
      var c=clean(p),f=win.__meetingFromMatch;
      if(typeof f!=='function'||!wrapTpl()){say('미팅을 만들지 못했습니다. 앱을 새로 고친 뒤 다시 눌러 주세요');return Promise.resolve(false);}
      pending=c;quiet();
      var r;try{r=f({template:true,name:c.name||'내가 감독이라면'});}catch(e){note(e);pending=null;return Promise.resolve(false);}
      return Promise.resolve(r).then(function(ok){pending=null;if(ok){made=(win.__vaultFromMatch&&win.__vaultFromMatch.libId)||'';sync();win.setTimeout(sync,400);}return !!ok;},
        function(e){note(e);pending=null;return false;});
    };
    B.state=function(){return {pending:!!pending,made:made,want:want,diag:diag?String(diag.message||diag):''};};
    win.__psManagerMeet=B.open;
    function boot(){
      var seen=null,mo=new win.MutationObserver(function(){var b=bar();if(b&&b!==seen){seen=b;mo.observe(b,{attributes:true,attributeFilter:['class']});}sync();});
      mo.observe(doc.body,{attributes:true,attributeFilter:['class'],childList:true});
    }
    if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot);else boot();
    win.__psBoardManager=B;return B;
  }
  return {lineOf:lineOf,clean:clean,assign:assign,teamTokens:teamTokens,dress:dress,install:install};
});
