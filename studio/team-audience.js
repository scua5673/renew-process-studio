/* Stable team keys and independent school years. No data is rewritten on read. */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PSTeamAudience=api;})(typeof window!=='undefined'?window:this,function(){
  'use strict';
  var own=function(o,k){return Object.prototype.hasOwnProperty.call(o||{},k);};
  function list(a){return (Array.isArray(a)?a:[]).map(function(x){return String(x==null?'':x).trim();}).filter(function(x,i,all){return x&&all.indexOf(x)===i;});}
  function years(a){return list(a).filter(function(x){return /^[0-6]$/.test(x);}).sort();}
  /* 3.359 학교급(사용자 11/22 «초등학교 중학교 고등학교 대학교 구분 · 성인팀») — 선수단 문서 meta.level. 학년 수 = 졸업 학년, 성인팀은 학년 없음(0).
     고르지 않은 팀('')은 전처럼 3학년제. roster-season.js 의 LEVEL_MAX 와 같은 값(tests/team-level-3359 가 지킨다). 조와는 무관하다 */
  var LEVELS=[['elem','초등학교',6],['mid','중학교',3],['high','고등학교',3],['univ','대학교',4],['adult','성인팀',0]];
  function levelRow(meta){var v=String(meta&&meta.level||'');return LEVELS.filter(function(l){return l[0]===v;})[0]||null;}
  function level(meta){var l=levelRow(meta);return l?l[0]:'';}
  function levelLabel(meta){var l=levelRow(meta);return l?l[1]:'';}
  function maxYear(meta){var l=levelRow(meta);return l?l[2]:3;}
  function yearList(meta){var out=[],m=maxYear(meta);if(!m)return out;for(var i=0;i<=m;i++)out.push(String(i));return out;}
  /* 훈련은 선수 등록 전에도 계획한다. 학교급을 설정하지 않은 옛 명단은 5·6학년이 있으면
     훈련에서만 초등 학년을 연다. 학교급과 진급·졸업 기준은 바꾸지 않는다. */
  function trainingYears(meta,registered,rosterOnly){
    var present=years(registered),school=level(meta);
    if(school==='elem'||(!school&&present.some(function(y){return y==='5'||y==='6';}))){
      return yearList({level:'elem'}).filter(function(y){return y!=='0'||!rosterOnly||present.indexOf(y)>=0;});
    }
    // A legacy roster containing just grade 4 does not identify its school.
    // Offer the lower grades too, without assigning a level or changing promotion.
    if(!school&&present.indexOf('4')>=0){
      return years(present.concat(['1','2','3','4'],rosterOnly?[]:['0']));
    }
    return rosterOnly?present:yearList(meta);
  }
  function yearOpts(meta){return [['','미지정']].concat(yearList(meta).map(function(y){return [y,yearLabel(y)];}));}
  /* 학년 값 '0' = 신입생(입학 전에 합류한 예비 1학년 — 새 시즌 시작 때 1학년). 옛 판 앱은 미지정으로 읽는다. */
  function yearLabel(y){y=String(y==null?'':y);return y==='0'?'신입생':y+'학년';}
  function label(key,meta){var names=meta&&meta.grpLabels;return own(names,key)&&typeof names[key]==='string'?names[key]:String(key||'');}
  function keys(doc){var m=doc&&doc.meta||{},base=Array.isArray(m.grpBase)&&m.grpBase.length?m.grpBase:['A팀','B팀','C팀'];return list(base.concat((doc&&doc.players||[]).filter(function(p){return p&&p.type!=='target';}).map(function(p){return String(p.grp||'').trim();})));}
  function legacy(key){return /^[1-6]학년$/.test(String(key||''));}
  function rename(meta,changes,allKeys){
    var result=Object.assign({},meta),names=Object.assign({},meta&&meta.grpLabels),seen=new Set();
    list(allKeys).forEach(function(key){
      var next=String(own(changes,key)?changes[key]:label(key,meta)).trim();
      if(!next||next.length>40)throw new Error('조 이름은 1~40자로 적어 주세요.');
      if(seen.has(next))throw new Error('같은 조 이름을 두 번 사용할 수 없어요.');
      seen.add(next);Object.defineProperty(names,key,{value:next,enumerable:true,writable:true,configurable:true});
    });
    result.grpLabels=names;return result;
  }
  function yearMatch(item,selected){var wanted=years(selected),scope=years(item&&item.schoolYears);return !wanted.length||!scope.length||scope.some(function(y){return wanted.indexOf(y)>=0;});}
  function playerMatch(player,item,day){
    var raw=item&&item.grp,groups=list(Array.isArray(raw)?raw:raw?[raw]:[]);if(!groups.length)groups=list(day&&day.grp?[day.grp]:[]);
    return (!groups.length||groups.indexOf(String(player&&player.grp||'').trim())>=0)&&(!years(item&&item.schoolYears).length||years(item.schoolYears).indexOf(String(player&&player.schoolYear||''))>=0);
  }
  function yearDay(day,selected){
    if(!day||!years(selected).length)return day;
    var out=JSON.parse(JSON.stringify(day)),removed=[];
    if(Array.isArray(out.trainings))out.trainings=out.trainings.filter(function(t){var keep=yearMatch(t,selected);if(!keep)removed.push(String(t.slot||''));return keep;});
    var b=out.board;
    if(b) [['trains','trainSlot','trainData'],['warms','warmSlot','warmsData'],['meets','meetSlot','meetsData'],['libs','libSlot','libData']].forEach(function(keys){
      var indices=(b[keys[0]]||[]).map(function(_,i){return i;}).filter(function(i){return removed.indexOf(String((b[keys[1]]||[])[i]||''))<0;});
      keys.forEach(function(k){if(Array.isArray(b[k]))b[k]=indices.map(function(i){return b[k][i];});});
    });
    if(day.trainings&&day.trainings.length&&!out.trainings.length&&b&&b.sched==='훈련'){b.sched='';b.theme='';}
    return out;
  }
  function yearText(item){var a=years(item&&item.schoolYears);return a.length?a.map(yearLabel).join(' · '):'전체 학년';}
  return {keys:keys,label:label,legacy:legacy,rename:rename,years:years,yearLabel:yearLabel,yearMatch:yearMatch,playerMatch:playerMatch,yearDay:yearDay,yearText:yearText,LEVELS:LEVELS,level:level,levelLabel:levelLabel,maxYear:maxYear,yearList:yearList,trainingYears:trainingYears,yearOpts:yearOpts};
});
