/* Training sessions move when a time changes. Never use a display index as
   identity during a merge or when replaying the coach's recovery choice. */
(function(root,factory){
  'use strict';
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSScheduleRecovery=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  var own=Function.call.bind(Object.prototype.hasOwnProperty);
  function record(x){return !!x&&typeof x==='object'&&!Array.isArray(x);}
  function validKey(k){return typeof k==='string'&&!!k.trim()&&k===k.trim()&&['__proto__','prototype','constructor'].indexOf(k)<0;}
  function index(rows,field){
    var map=new Map();
    if(!Array.isArray(rows))throw Error('schedule_sessions_invalid');
    rows.forEach(function(row){
      var key=record(row)&&row[field];
      if(!validKey(key)||map.has(key))throw Error('schedule_session_ambiguous');
      map.set(key,row);
    });
    return map;
  }
  // Throws route ambiguous changes to the existing two-original review.
  function merge(base,local,server,preferLocal,path,conflicts,deep){
    if(base==null)base=[];
    var field=[base,local,server].some(function(rows){return rows.some(function(r){return record(r)&&own(r,'slot');});})?'slot':'id';
    var b=index(base,field),l=index(local,field),s=index(server,field);
    var first=preferLocal?l:s,second=preferLocal?s:l;
    function order(m){return JSON.stringify(Array.from(m.keys()));}
    if(order(first)===order(b)&&order(second)!==order(b)){var tmp=first;first=second;second=tmp;}
    var out=[],keys=new Set(Array.from(first.keys()).concat(Array.from(second.keys())));
    keys.forEach(function(key){
      var before=b.get(key),left=l.get(key),right=s.get(key);
      if(left&&right){
        if(!before&&JSON.stringify(left)!==JSON.stringify(right))throw Error('schedule_session_collision');
        var target=path+'['+field+':'+encodeURIComponent(key)+']';
        out.push(deep(before,left,right,preferLocal,target,conflicts));
      }else if(!before)out.push(left||right);
      else if(JSON.stringify(before)!==JSON.stringify(left||right)){
        // An edit on one device conflicts with deletion on the other.
        throw Error('schedule_session_removed');
      }
    });
    return out;
  }
  function date(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return NaN;
    var t=Date.parse(value+'T00:00:00Z');
    return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===value?t:NaN;
  }
  function find(rows,field,code){
    if(!Array.isArray(rows))return null;
    if(field==='trainings'){
      var m=/^(slot|id):(.+)$/.exec(code);
      if(!m||(m[1]==='id'&&rows.some(function(r){return record(r)&&own(r,'slot');})))return null;
      return index(rows,m[1]).get(decodeURIComponent(m[2]));
    }
    var found=rows.filter(function(row){return record(row)&&row.id!=null&&String(row.id)===code;});
    return found.length===1?found[0]:null;
  }
  // Return a new serialized schedule. Missing, moved-to-another-day, edited,
  // legacy positional and duplicate targets leave both the note and data intact.
  function restore(raw,n){
    try{
      var doc=JSON.parse(raw),anchor=date(doc.anchorMonday),offset=(date(n.ymd)-anchor)/86400000;
      if(!Number.isInteger(offset)||new Date(anchor).getUTCDay()!==1||typeof n.mine!=='string')return null;
      var week=doc.weeks[Math.floor(offset/7)],day=week&&week[(offset%7+7)%7];
      var match=/^w-?\d+\.[0-6]((?:\.[^.\[\]]+|\[[^\[\]]+\])+)$/u.exec(n.path);
      if(!match||!record(day))return null;
      var steps=match[1].match(/\.[^.\[\]]+|\[[^\[\]]+\]/gu),last=steps.pop(),cur=day,field;
      for(var step of steps){
        if(step[0]==='[')cur=find(cur,field,step.slice(1,-1));
        else{
          field=step.slice(1);
          if(!validKey(field)||!record(cur)||!own(cur,field))return null;
          cur=cur[field];
        }
      }
      var leaf=last.slice(1);
      if(last[0]!=='.'||!record(cur)||!validKey(leaf)||['id','slot','trainings'].indexOf(leaf)>=0)return null;
      if(n.absent?own(cur,leaf):!own(cur,leaf)||JSON.stringify(cur[leaf])!==n.expected)return null;
      if(n.remove)delete cur[leaf];else cur[leaf]=JSON.parse(n.mine);
      doc.editedAt=Date.now();return JSON.stringify(doc);
    }catch(_){return null;}
  }
  function create(d){
    var ttl=24*3600*1000;
    function all(){
      var rows=JSON.parse(d.storage.getItem(d.notesKey)||'[]');
      if(!Array.isArray(rows))throw Error('schedule_notes_invalid');
      return rows.filter(function(n){return n&&Date.now()-n.at<ttl;});
    }
    function belongs(n,c){return !!c&&!!c.uid&&!!c.wid&&n.uid===c.uid&&n.wid===c.wid&&n.k===d.key;}
    function list(){
      var c=d.context();
      return all().filter(function(n){return belongs(n,c);});
    }
    function save(rows){
      var raw=JSON.stringify(rows);
      d.storage.setItem(d.notesKey,raw);
      if(d.storage.getItem(d.notesKey)!==raw)throw Error('schedule_notes_write_failed');
      d.notify();
    }
    function dismiss(id){
      var c=d.context(),rows=all();
      if(!rows.some(function(n){return n.id===id&&belongs(n,c);}))return;
      save(rows.filter(function(n){return n.id!==id||!belongs(n,c);}));
    }
    function add(key,ymd,conflicts,by,merged){
      var lost=conflicts.filter(function(x){return x.winner==='s';});
      if(!lost.length)return;
      var c=d.context();
      if(!c||!c.uid||!c.wid||key!==d.key)throw Error('schedule_notes_owner');
      var rows=all(),mine=rows.filter(function(n){return belongs(n,c);});
      // A single merge can span several dates. Preserve the entire batch or
      // leave both documents for review. Never evict a still-recoverable edit.
      var prior=mine.length;
      lost.forEach(function(x){
        var value=JSON.stringify(x.mine===undefined?null:x.mine),expected=JSON.stringify(x.theirs);
        if(value.length>60000||(expected&&expected.length>60000))throw Error('schedule_note_unrecoverable');
        var n={id:'mn'+Date.now().toString(36)+Math.random().toString(36).slice(2,9),
          uid:c.uid,wid:c.wid,k:key,ymd:x.ymd||ymd,path:x.path,mine:value,remove:x.mine===undefined,
          expected:expected,absent:x.theirs===undefined,at:Date.now(),by:by||''};
        if(merged!=null&&!restore(merged,n))throw Error('schedule_note_unrecoverable');
        if(mine.some(function(r){return r.ymd===n.ymd&&r.path===n.path&&r.mine===n.mine&&r.remove===n.remove&&
            r.expected===n.expected&&r.absent===n.absent;}))return;
        if(mine.length>=8)throw Error('schedule_notes_full');
        mine.push(n);
      });
      // Keep other workspaces and older unscoped notes until their normal expiry.
      if(mine.length!==prior)save(rows.concat(mine.slice(prior)));
    }
    async function revert(id){
      try{
        var c=d.context(),n=list().find(function(x){return x.id===id;});
        if(!n||n.mine==null||!belongs(n,c))return false;
        var pinned=JSON.stringify(n);
        function current(){
          return d.writable(c)&&list().some(function(x){return x.id===id&&JSON.stringify(x)===pinned;});
        }
        if(!current())return false;
        var raw=await d.read(d.key);
        if(!raw||!current())return false;
        var next=restore(raw,n);
        if(!next||!await d.commit(raw,next,current)||!current())return false;
        if(await d.read(d.key)!==next||!current())return false;
        dismiss(id);d.sync();return true;
      }catch(e){d.report(e);return false;}
    }
    return {list:list,add:add,dismiss:dismiss,revert:revert};
  }
  return {merge:merge,restore:restore,create:create};
});
