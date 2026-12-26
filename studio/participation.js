/* Pure date-specific participation model. No clock, storage, or status mutation.
 * A direct day record is an observation; a status run is an inferred state.
 * Current availability is authoritative for an explicitly supplied today only.
 * Callers supply the player's schedule kind and local calendar date explicitly.
 */
(function(root,factory){var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.PSParticipation=api;})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  var own=Function.call.bind(Object.prototype.hasOwnProperty),DAY=86400000;
  function object(v){return v!==null&&typeof v==='object'&&!Array.isArray(v);}
  function has(o,k){return object(o)&&own(o,k);}
  function state(v){return v==='ok'||v==='rest'||v==='rehab'||v==='injury'||v==='out';}
  function kind(v){return v==='train'||v==='match'||v==='off'||v==='none';}
  function player(v){return typeof v==='string'&&v.trim().length>0&&v.length<=256&&!/[\u0000-\u001f\u007f]/.test(v)&&v!=='__proto__'&&v!=='constructor'&&v!=='prototype';}
  function dateNumber(v){
    if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;
    var y=+v.slice(0,4),m=+v.slice(5,7),d=+v.slice(8,10);
    if(y<1||m<1||m>12||d<1||d>31)return null;
    var at=new Date(0);at.setUTCFullYear(y,m-1,d);at.setUTCHours(0,0,0,0);
    return at.getUTCFullYear()===y&&at.getUTCMonth()===m-1&&at.getUTCDate()===d?at.getTime()/DAY:null;
  }
  function dateString(n){return new Date(n*DAY).toISOString().slice(0,10);}
  function copy(o){
    var out={};Object.keys(o).forEach(function(k){Object.defineProperty(out,k,{value:o[k],enumerable:true,writable:true,configurable:true});});return out;
  }
  function note(o){return object(o)&&typeof o.n==='string'?o.n:'';}
  function none(k){return {s:'',kind:kind(k)?k:'none',source:'none',note:''};}
  function validRecord(v){return object(v)&&state(v.s)&&kind(v.kind)&&typeof v.at==='number'&&Number.isFinite(v.at)&&v.at>=0;}
  // Each training slot gets its own row of player cells. The server merges
  // participationDays by row + player + timestamp. Keep the YYYY-MM-DD rows
  // intact for day totals, continuing availability and older clients.
  function rowKey(day,slot){
    if(slot==null||slot==='')return day;
    if(['새벽','오전','오후','저녁'].indexOf(slot)<0)return null;
    return day+'@'+slot;
  }
  function record(meta,pid,day,s,k,at,today,n,slot){
    return writeCell(meta,pid,day,s,k,at,today,n,slot,false);
  }
  function writeCell(meta,pid,day,s,k,at,today,n,slot,isPlan){
    if(!player(pid))throw new TypeError('Invalid participation player ID');
    if(dateNumber(day)===null||dateNumber(today)===null||(!isPlan&&day>today))throw new RangeError('Invalid participation date');
    day=isPlan?planKey(day,slot):rowKey(day,slot);
    if(!day)throw new TypeError('Invalid participation slot');
    if(!state(s)||!kind(k))throw new TypeError('Invalid participation state or kind');
    if(typeof at!=='number'||!Number.isFinite(at)||at<0)throw new TypeError('Invalid participation timestamp');
    if(n!==undefined&&typeof n!=='string')throw new TypeError('Invalid participation note');
    if(meta==null)meta={};
    if(!object(meta))throw new TypeError('Invalid participation metadata');
    if(has(meta,'participationDays')&&!object(meta.participationDays))throw new TypeError('Invalid participation days');
    var days=has(meta,'participationDays')?meta.participationDays:{};
    if(has(days,day)&&!object(days[day]))throw new TypeError('Invalid participation day');
    var entries=has(days,day)?days[day]:{};
    if(has(entries,pid)&&!object(entries[pid]))throw new TypeError('Invalid participation record');
    var cell=has(entries,pid)?copy(entries[pid]):{};
    cell.s=s;cell.kind=s==='ok'&&(k==='off'||k==='none')?'train':k;cell.at=at;
    if(n!==undefined)cell.n=n;
    var nextMeta=copy(meta),nextDays=copy(days),nextEntries=copy(entries);
    nextEntries[pid]=cell;nextDays[day]=nextEntries;nextMeta.participationDays=nextDays;
    return nextMeta;
  }
  function model(meta,pid,currentStatus,today,assumeTraining){
    var runsRoot=has(meta,'statusRuns')?meta.statusRuns:null;
    var arr=has(runsRoot,pid)&&Array.isArray(runsRoot[pid])?runsRoot[pid]:[];
    function validRun(r){return object(r)&&state(r.s)&&dateNumber(r.from)!==null&&dateNumber(r.to)!==null&&r.from<=r.to;}
    var runs=arr.filter(validRun),last=arr.length&&validRun(arr[arr.length-1])?arr[arr.length-1]:null;
    var days=has(meta,'participationDays')?meta.participationDays:null;
    // A newly written run may cover only one player. Retain exact legacy days
    // for everyone else, without inferring state between legacy observations.
    var legacy=has(meta,'statusLog')?meta.statusLog:null;
    return function(day,k){
      if(dateNumber(day)===null||(today!==undefined&&(dateNumber(today)===null||day>today)))return none(k);
      var current=dateNumber(today)!==null&&day===today&&state(currentStatus)?{s:currentStatus,kind:kind(k)?k:'none',source:'current',note:''}:null;
      // Availability owns today's state. Keep matching observations and their
      // notes; a stale, conflicting state must not override current availability.
      function preferCurrent(result){return current&&current.s!==result.s?current:result;}
      var entries=has(days,day)?days[day]:null;
      if(has(entries,pid)){
        var cell=entries[pid];
        // A malformed explicit observation must not appear as a valid inference.
        return validRecord(cell)?preferCurrent({s:cell.s,kind:cell.kind,source:'record',note:note(cell)}):none(k);
      }
      for(var i=runs.length-1;i>=0;i--){
        var r=runs[i];if(r.from<=day&&day<=r.to)return preferCurrent({s:r.s,kind:kind(k)?k:'none',source:'status',note:note(r)});
      }
      // Extend only the last known matching state, never backfill earlier gaps.
      if(last&&state(currentStatus)&&last.s===currentStatus&&dateNumber(today)!==null&&last.to<day&&day<=today){
        return {s:last.s,kind:kind(k)?k:'none',source:'status',note:note(last)};
      }
      var old=has(legacy,day)?legacy[day]:null;
      if(has(old,pid)&&state(old[pid]))return preferCurrent({s:old[pid],kind:kind(k)?k:'none',source:'status',note:''});
      // Today's availability is useful without creating a historical observation.
      // Opt-in availability defaults fill unmarked past dates as participation,
      // without writing observations or replacing invalid records/future dates.
      return current||(assumeTraining===true&&state(currentStatus)&&dateNumber(today)!==null?{s:'ok',kind:kind(k)?k:'none',source:'default',note:''}:none(k));
    };
  }
  // 2.901 — A team OFF day is a rest day for everyone (user rule). An inferred
  // "available" (status run, today's availability, default) becomes rest; injury,
  // rehab and absence keep their own state. A coach's explicit record for that
  // date (e.g. a personal session) is an observation and is kept.
  function offRest(r,k){return k==='off'&&r&&r.s==='ok'&&r.source!=='record'?{s:'rest',kind:'off',source:r.source,note:r.note}:r;}
  function resolve(meta,pid,day,k,currentStatus,today,assumeTraining,slot){
    if(!player(pid))return none(k);
    if(slot!=null&&slot!==''){
      if(dateNumber(day)===null||(today!==undefined&&(dateNumber(today)===null||day>today)))return none(k);
      var key=rowKey(day,slot);if(!key)return none(k);
      var days=has(meta,'participationDays')?meta.participationDays:null,entries=has(days,key)?days[key]:null;
      if(has(entries,pid)){
        var cell=entries[pid];
        return validRecord(cell)?{s:cell.s,kind:cell.kind,source:'session',note:note(cell),slot:slot}:Object.assign(none(k),{slot:slot});
      }
    }
    // Until the coach makes a slot-specific observation, show the day as
    // a labelled fallback. Never manufacture a historical session record.
    var result=offRest(model(meta,pid,currentStatus,today,assumeTraining)(day,k),k);
    if(slot)result.slot=slot;
    return result;
  }
  function totals(meta,pid,from,to,kindOf,currentStatus,today,assumeTraining){
    var out={training:0,match:0,exercise:0,rest:0,injury:0,rehab:0,out:0,unknown:0,recorded:0,statusDays:0,currentDays:0,days:0,first:null,last:null,scheduled:0,missed:{rest:0,out:0,rehab:0,injury:0}};
    var start=dateNumber(from),end=dateNumber(to),limit=today===undefined?null:dateNumber(today);
    if(!player(pid)||start===null||end===null||(today!==undefined&&limit===null))return out;
    if(limit!==null)end=Math.min(end,limit);
    var read0=model(meta,pid,currentStatus,today,assumeTraining),read=function(day,k){return offRest(read0(day,k),k);};
    for(var d=start;d<=end;d++){
      var day=dateString(d),k=typeof kindOf==='function'?kindOf(day,pid):kindOf,result=read(day,k);
      var scheduled=result.kind==='train'||result.kind==='match';out.days++;if(scheduled)out.scheduled++;
      if(result.source==='none'){if(scheduled)out.unknown++;continue;}
      if(out.first===null)out.first=day;out.last=day;
      if(result.source==='record')out.recorded++;
      else if(result.source==='status')out.statusDays++;
      else if(result.source==='current')out.currentDays++;
      if(result.s==='ok'){
        if(result.kind==='train')out.training++;
        else if(result.kind==='match')out.match++;
      }else{
        if(scheduled){out.rest++;if(own(out.missed,result.s))out.missed[result.s]++;}
        if(result.s==='injury')out.injury++;
        else if(result.s==='rehab')out.rehab++;
        else if(result.s==='out')out.out++;
      }
    }
    out.exercise=out.training+out.match;return out;
  }
  // 2.943 — Injury episodes. Consecutive injury/rehab status runs form one
  // episode (an injury that moves into rehab is still the same injury). Length
  // is counted in calendar days from the first day to the return (or today if
  // still open) — the international injury-epidemiology convention. Details
  // (part, side, when) live beside the runs in meta.injuryInfo[pid][from].
  function span(v){return v==='injury'||v==='rehab';}
  function episodes(meta,pid,currentStatus,today){
    if(!player(pid))return [];
    var runsRoot=has(meta,'statusRuns')?meta.statusRuns:null;
    var arr=has(runsRoot,pid)&&Array.isArray(runsRoot[pid])?runsRoot[pid]:[];
    var t=dateNumber(today);
    var runs=arr.filter(function(r){return object(r)&&state(r.s)&&dateNumber(r.from)!==null&&dateNumber(r.to)!==null&&r.from<=r.to;})
      .map(function(r){var a=dateNumber(r.from),b=dateNumber(r.to);if(t!==null&&b>t)b=t;return {s:r.s,a:a,b:b,n:note(r)};})
      .filter(function(r){return r.a<=r.b;})
      .sort(function(x,y){return x.a-y.a;});
    var last=runs.length?runs[runs.length-1]:null;
    // A status that is still current extends its run to today (same rule as model()).
    if(last&&t!==null&&span(last.s)&&span(currentStatus)&&last.b<t)last.b=t;
    var infoRoot=has(meta,'injuryInfo')?meta.injuryInfo:null,info=has(infoRoot,pid)&&object(infoRoot[pid])?infoRoot[pid]:{};
    var out=[],cur=null;
    function close(next){
      if(!cur)return;
      // Earlier clients sometimes stamped both injury and return on the last day.
      // The return day counts as available and is shown separately.
      var back=next&&next.s==='ok'&&next.a>=cur.a&&next.a<=cur.b+1?next.a:null;
      if(back!==null&&back<=cur.b&&back>cur.a){
        var overlap=cur.b-back+1;
        cur.b=back-1;
        var rehab=Math.min(cur.rehab,overlap);
        cur.rehab-=rehab;cur.injury=Math.max(0,cur.injury-overlap+rehab);
      }
      var from=dateString(cur.a),to=dateString(cur.b),hit=null;
      if(has(info,from)&&object(info[from]))hit=info[from];
      else Object.keys(info).sort().forEach(function(k){var d=dateNumber(k);if(!hit&&d!==null&&d>=cur.a&&d<=cur.b&&object(info[k]))hit=info[k];});
      var open=t!==null&&cur.b===t&&span(currentStatus);
      var e={from:from,to:to,open:open,days:cur.b-cur.a+1,injury:cur.injury,rehab:cur.rehab,notes:cur.notes,part:'',side:'',when:'',memo:''};
      if(hit){['part','side','when','z'].forEach(function(k){if(typeof hit[k]==='string')e[k]=hit[k];});if(typeof hit.n==='string')e.memo=hit.n;}
      if(back!==null){e.returnedOn=dateString(back);e.open=false;}
      out.push(e);cur=null;
    }
    runs.forEach(function(r){
      if(!span(r.s)){close(r);return;}
      if(cur&&r.a<=cur.b+1){if(r.b>cur.b)cur.b=r.b;}
      else{close();cur={a:r.a,b:r.b,injury:0,rehab:0,notes:[]};}
      cur[r.s]+=r.b-r.a+1;
      if(r.n&&cur.notes.indexOf(r.n)<0)cur.notes.push(r.n);
    });
    close();
    Object.keys(info).forEach(function(day){
      var d=dateNumber(day),same=info[day]?.sameDay;
      if(d===null||(t!==null&&d>t)||!same||!span(same.s)||out.some(function(e){return e.from<=day&&day<=e.to;}))return;
      cur={a:d,b:d,injury:0,rehab:0,notes:note(same)?[same.n]:[]};
      cur[same.s]=1;
      close({s:'ok',a:d});
    });
    return out.sort(function(a,b){return a.from.localeCompare(b.from);});
  }
  // Plans share the team's timestamped cell merge but never a date key
  // used by attendance, injury episodes or daily/season totals.
  function planKey(day,slot){
    var key=rowKey(day,slot);
    if(!key||dateNumber(day)===null)throw new RangeError('Invalid forecast date or slot');
    return 'plan:'+key;
  }
  function plan(meta,pid,day,s,k,at,today,n,slot){
    if(dateNumber(today)===null||dateNumber(day)===null||day<=today)throw new RangeError('Expected a future day');
    return writeCell(meta,pid,day,s,k,at,today,n,slot,true);
  }
  function forecast(meta,pid,day,k,current,today,slot,until){
    if(!player(pid)||dateNumber(day)===null||dateNumber(today)===null||day<=today)return none(k);
    var days=meta&&meta.participationDays;
    for(var period of (slot?[slot,'']:[''])){
      var key=planKey(day,period),row=has(days,key)?days[key]:null;
      if(has(row,pid)){
        var cell=row[pid];
        if(!validRecord(cell))throw new Error('Invalid availability plan');
        return {s:cell.s,kind:cell.kind,source:period?'session':'record',slot:slot||'',note:note(cell),planned:true};
      }
    }
    var base=resolve(meta,pid,day,k,current,undefined,false,slot);
    if(base.s)return base;
    if((current==='rest'||current==='out')&&until&&until<day)current='ok';
    return Object.assign(offRest({s:state(current)?current:'',kind:k,source:'estimate',note:''},k),{slot:slot||''});
  }
  return {plan:plan,forecast:forecast,planKey:planKey,record:record,resolve:resolve,totals:totals,episodes:episodes};
});
