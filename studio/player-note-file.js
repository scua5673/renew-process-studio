/* Read exported JSON in memory. The caller must still compare every candidate
   with the live roster and obtain consent. No session, archive or file keys
   are returned to the writer. */
(function(root,factory){
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSPlayerNoteFile=api;
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  var MAX_FILE=120*1024*1024,MAX_RAW=1500000; // team-files.js
  var INVALID='선수 프로필을 확인할 수 없습니다. 원본 JSON 파일을 다시 선택해 주세요.';
  var SIZE='파일이나 선수 자료가 너무 큽니다. 선수 메뉴에서 저장한 파일을 선택해 주세요.';
  var CORRUPT='파일이 변경되었거나 손상됐습니다. 원본 파일을 다시 선택해 주세요.';
  var TEAM='현재 선택한 팀과 다른 팀의 파일입니다.';
  var ACCOUNT='이 백업을 만든 계정으로 로그인해 주세요.';
  var AMBIGUOUS='선수 ID가 없거나 중복되어 선수를 구분할 수 없습니다.';
  var labels=Object.freeze({strengths:'장점',develop:'보완점',dob:'생년월일',height:'키(cm)',weight:'몸무게(kg)'});
  class NoteError extends Error{
    constructor(message){super(message);this.noteMessage=message;}
  }
  function requireValid(ok,message){if(!ok)throw new NoteError(message||INVALID);}
  function own(o,k){return Object.prototype.hasOwnProperty.call(o,k);}
  function record(o){return !!o&&typeof o==='object'&&!Array.isArray(o);}
  function id(k){
    return typeof k==='string'&&k.length>0&&k.length<=512&&k.trim()===k&&
      !/[\u0000-\u001f\u007f]/.test(k)&&!own(Object.prototype,k)&&k!=='prototype';
  }
  function safe(o,depth){
    if(!o||typeof o!=='object')return;
    requireValid(depth<=40);
    Object.keys(o).forEach(function(k){
      requireValid(k!=='__proto__'&&k!=='prototype'&&k!=='constructor');
      safe(o[k],depth+1);
    });
  }
  function decode(raw,limit){
    requireValid(typeof raw==='string'&&raw.length>0);
    requireValid(raw.length<=limit,SIZE);
    var obj=JSON.parse(raw);
    requireValid(record(obj));safe(obj,0);
    return obj;
  }
  function distinct(seen,key){
    requireValid(id(key)&&!seen.has(key),AMBIGUOUS);
    seen.add(key);
  }
  // A saved edit can be a single keystroke. Validate complete dates and
  // measurements without reformatting the coach's original text.
  function validField(field,value){
    if(typeof field!=='string'||!own(labels,field)||typeof value!=='string'||value.includes('\u0000'))return false;
    if(field==='strengths'||field==='develop')return !!value.trim();
    if(value.length>32||/[\u0000-\u001f\u007f]/.test(value))return false;
    var s=value.trim();
    if(field==='dob'){
      var m=/^(\d{4})(\d{2})(\d{2})$/.exec(s)||
        /^(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\.?$/.exec(s)||
        /^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일$/.exec(s)||
        /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s)||
        /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(s);
      if(!m||+m[1]<1900)return false;
      var date=new Date(+m[1],+m[2]-1,+m[3]);
      return date.getFullYear()===+m[1]&&date.getMonth()+1===+m[2]&&date.getDate()===+m[3]&&date<=new Date();
    }
    // Same units and bounds as idp-body.js. The profile displays its own units.
    if(!/^[1-9]\d{1,2}(?:\.\d{1,2})?$/.test(s))return false;
    return field==='height'?+s>=100&&+s<=220:+s>=20&&+s<=150;
  }
  function extract(out,p,prior){
    if(p._del||p.type==='target'||p.grad)return;
    requireValid(typeof p.name==='string'&&p.name.trim());
    if(p.profile==null)return;
    requireValid(record(p.profile));
    if(prior&&prior.profile!=null)requireValid(record(prior.profile));
    Object.keys(labels).forEach(function(field){
      var value=p.profile[field];
      if(value==null)return;
      if(field==='strengths'||field==='develop')requireValid(typeof value==='string'&&!value.includes('\u0000'));
      if(!validField(field,value)||prior&&prior.profile&&prior.profile[field]===value)return;
      out.push({id:p.id,name:p.name,field:field,value:value});
    });
  }
  function roster(doc){
    requireValid(record(doc)&&Array.isArray(doc.players));
    var seen=new Set(),out=[];
    doc.players.forEach(function(p){
      requireValid(record(p));
      distinct(seen,p.id);
      extract(out,p);
    });
    return out;
  }
  function fromKeys(keys){
    requireValid(record(keys)&&own(keys,'scout_tool_v1'),'파일에 선수 명단이 없습니다. 선수 메뉴에서 다시 저장해 주세요.');
    return roster(decode(keys.scout_tool_v1,MAX_RAW));
  }

  // Full section replacement in PSTeamFiles.validate is restricted to team
  // administrators. A coach reading notes needs the same file checksums only.
  async function checkDigest(raw,expected){
    requireValid(typeof expected==='string'&&/^[0-9a-f]{64}$/.test(expected),CORRUPT);
    var bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
    var hex=Array.from(new Uint8Array(bytes),function(n){return n.toString(16).padStart(2,'0');}).join('');
    requireValid(hex===expected,CORRUPT);
  }
  async function section(pkg,scope,files){
    requireValid(pkg.schema===2&&pkg.section==='players'&&files&&files.isPackage(pkg));
    requireValid(record(pkg.workspace)&&pkg.workspace.kind==='team'&&pkg.workspace.id===scope.wid,TEAM);
    var p=pkg.payload,refs=pkg.refs,images=pkg.images,h=pkg.hashes;
    requireValid(record(p)&&record(p.playersDoc)&&record(p.keys)&&!Object.keys(p.keys).length&&
      record(refs)&&record(images)&&record(h)&&record(h.images));
    requireValid(Array.isArray(p.playersDoc.attrs)&&Array.isArray(p.playersDoc.positions)&&record(p.playersDoc.meta));
    requireValid(JSON.stringify(p.playersDoc).length<=MAX_RAW,SIZE);
    var names=Object.keys(images),out=roster(p.playersDoc);
    requireValid(Object.keys(h.images).length===names.length,CORRUPT);
    var checks=names.map(function(k){
      requireValid(/^psimg_[A-Za-z0-9_-]+$/.test(k)&&typeof images[k]==='string'&&
        images[k].startsWith('data:image/')&&own(h.images,k),CORRUPT);
      return [images[k],h.images[k]];
    });
    checks.unshift([JSON.stringify(p),h.payload],[JSON.stringify(refs),h.refs]);
    // Avoid allocating buffers for every image at once on mobile.
    for(var pair of checks)await checkDigest(pair[0],pair[1]);
    return out;
  }

  function heldPlayer(raw,key){
    if(raw===null)return null;
    var player=decode(raw,MAX_RAW);
    requireValid(player.id===key||player._del&&player.id==null,AMBIGUOUS);
    return player;
  }
  function archive(pkg,scope,journal){
    var m=pkg.metadata;
    requireValid(pkg.schema===1&&record(m)&&m.k==='scout_tool_v1'&&m.reason==='items-stale-device'&&
      id(m.id)&&Number.isFinite(m.at)&&m.at>=0&&m.cupd===0);
    requireValid(m.wid===scope.wid,TEAM);
    requireValid(journal&&typeof pkg.localRaw==='string'&&typeof pkg.remoteRaw==='string'&&
      journal.hash(pkg.localRaw)===m.localHash&&journal.hash(pkg.remoteRaw)===m.remoteHash,CORRUPT);
    var p=decode(pkg.localRaw,MAX_FILE),b=decode(pkg.remoteRaw,MAX_FILE);
    requireValid(p.v===1&&p.kind===m.reason&&record(p.owner)&&typeof p.owner.seal==='string'&&p.owner.seal&&
      Number.isSafeInteger(p.sequence)&&p.sequence>0&&Number.isFinite(p.at)&&p.at>=0&&Array.isArray(p.written));
    requireValid(p.owner.wid===scope.wid,TEAM);
    requireValid(p.owner.uid===scope.uid,ACCOUNT);
    if(p.intent!=null){
      requireValid(record(p.intent)&&record(p.intent.owner));
      requireValid(p.intent.owner.wid===scope.wid,TEAM);
      requireValid(p.intent.owner.uid===scope.uid,ACCOUNT);
    }
    requireValid(b.v===1&&b.kind==='items-stale-device-comparison'&&b.provenance==='device-idb');
    requireValid(Array.isArray(p.ids)&&p.ids.length);
    var maps=[p.authored,p.expected,b.values],seen=new Set(),out=[];
    maps.forEach(function(map){requireValid(record(map)&&Object.keys(map).length===p.ids.length);});
    p.ids.forEach(function(k){
      distinct(seen,k);
      maps.forEach(function(map){requireValid(own(map,k));});
      var authored=heldPlayer(p.authored[k],k),prior=heldPlayer(p.expected[k],k);
      heldPlayer(b.values[k],k);
      requireValid(authored);
      extract(out,authored,prior);
    });
    return out;
  }
  async function read(pkg,scope,files,journal){
    try{
      requireValid(scope&&id(scope.wid)&&id(scope.uid)&&record(pkg));
      safe(pkg,0);
      requireValid(JSON.stringify(pkg).length<=MAX_FILE,SIZE);
      switch(pkg.type){
        case 'process-studio-team-export':
          requireValid(pkg.version===1&&record(pkg.workspace));
          requireValid(pkg.workspace.id===scope.wid,TEAM);
          return fromKeys(pkg.keys);
        case 'process-studio-section':
          return await section(pkg,scope,files);
        case 'process-studio-backup':
          requireValid(pkg.version===2);
          requireValid(pkg.workspaceId===scope.wid,TEAM);
          requireValid(pkg.ownerUid===scope.uid,ACCOUNT);
          return fromKeys(pkg.data);
        case 'process-studio-autosave-recovery':
          return archive(pkg,scope,journal);
        default:
          throw new NoteError('선수 파일, 팀 전체 내보내기 또는 선수 프로필이 담긴 백업 JSON을 선택해 주세요.');
      }
    }catch(e){
      if(e instanceof NoteError)throw e;
      throw new NoteError(INVALID);
    }
  }
  return {read:read,MAX_FILE:MAX_FILE,labels:labels,validField:validField};
});
