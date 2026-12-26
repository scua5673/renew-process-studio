/* One reader for the Process curriculum, club library and FIFA sessions.
   Only the presentation is normalized. Copies always use the complete source post. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSCommunityCourse=api;
})(typeof window==='undefined'?null:window,function(){
  'use strict';
  const text=value=>typeof value==='string'||typeof value==='number'?String(value).trim():'';
  const clean=name=>text(name).replace(/^PS\d+\s+/,'');
  const gearNames={goalV:'골대',goalH:'골대',minigoalV:'미니 골대',minigoalH:'미니 골대',cone:'콘',pole:'폴대',dummy:'마네킹',marker:'마커',hurdle:'허들',minihurdle:'미니 허들',ball:'공'};
  function equipment(snap){
    const counts=new Map();
    for(const eq of Array.isArray(snap?.equipment)?snap.equipment:[]){
      const name=gearNames[eq?.team];
      if(typeof name==='string')counts.set(name,(counts.get(name)||0)+1);
    }
    return Array.from(counts,([name,n])=>name+' '+n+'개').join(' · ');
  }
  function course(post,source){
    const base=source.item||{},data=post.item||{},tr=data.trainings?.[0]||data;
    const method=text(tr.method||tr.spDesc||tr.func);
    const setup=text(tr.setup);
    const spec=method.match(/^크기 (.+?) *· *인원 (.+?) *· *(시간|횟수) ([^·\n]+)(.*)$/m);
    const gear=setup.match(/^공과 여분 공.+$/m)?.[0]||text(tr.equipmentList)||equipment(tr.snap)||spec?.[5].replace(/^\s*·\s*/,'');
    const room=text(tr.space||tr.dimensions||tr.areaSize)||spec?.[1]||setup.match(/^권장 크기 (.+)$/m)?.[1];
    const people=spec?.[2]||text(tr.players)||setup.match(/^활동 (.+)$/m)?.[1]||text(source.players);
    const time=setup.match(/^운영 예시 (.+)$/m)?.[1]||(+tr.minutes>0?tr.minutes+'분':spec?.[4]);
    const parts=base.trainings?.length||1;
    const total=+base.minutes||(!source.clubTraining&&base.trainings?.every(t=>+t.minutes>0)&&base.trainings.reduce((n,t)=>n+Number(t.minutes),0));
    const focus=text(tr.overview)||method.split('\n')[0]||text(source.summary)||text(tr.name);
    const objective=source.clubTraining&&text(tr.focus)||focus.split(/(?<=[.!?])\s+|\n/)[0];
    const progression=method.match(/(?:^|\n)\s*((?:쉽게|어렵게)\s*[—–-][\s\S]*)$/);
    const main=method.split(/\n진행\s*\n/).pop().replace(/^진행\s*\n/,'').replace(progression?.[0]||'','').trim();
    const facts=[['인원',/^\d+$/.test(people)?people+'명':people],['권장 크기',room],['시간',time],['준비물',gear]];
    const label=source.clubTraining?clean(source.title).split(' · ')[0]:source.courseLabel;
    const title=source.clubTraining?clean(source.title).replace(/^[^·]+ · /,''):source.title;
    return {facts,parts,total,title,label,objective,main,method,setup,progress:progression?.[1],spec:spec?.[0],focus};
  }
  // A read-only view copy: keep every stage's players and training tools in
  // one fixed rectangle while scrubbing, including the ends of both goals.
  function board(item){
    const snapshots=new Map();
    const look=s=>{
      if(!s||typeof s!=='object')return s;
      if(!snapshots.has(s))snapshots.set(s,{...s,pitchTheme:'grass',tokShape:'shirt'});
      return snapshots.get(s);
    };
    function appearance(data){
      if(!data)return data;
      const view={...data,snap:look(data.snap)};
      if(Array.isArray(data.frames))view.frames=data.frames.map(f=>({...f,snap:look(f?.snap)}));
      return view;
    }
    const copy=appearance(item);
    if(Array.isArray(item.trainings))copy.trainings=item.trainings.map(appearance);
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    function point(p,pad){
      if(!Number.isFinite(p?.x)||!Number.isFinite(p?.y))return;
      left=Math.min(left,p.x-pad);right=Math.max(right,p.x+pad);
      top=Math.min(top,p.y-pad);bottom=Math.max(bottom,p.y+pad);
    }
    const list=v=>Array.isArray(v)?v:[];
    for(const s of snapshots.keys()){
      if(!/^grid/.test(s.pitchSpec)||s.lines||s.pitchN>1)return {copy};
      for(const p of list(s.players))point(p,42);
      for(const e of list(s.equipment))point(e,/goal/i.test(e?.team)?85:35);
      for(const mark of list(s.drawings))for(const p of list(mark?.pts))point(p,28);
    }
    const bounds=right>left&&bottom>top?[left,top,right-left,bottom-top]:null;
    return {copy,bounds};
  }
  function mount(doc,post,source,m){
    const $=id=>doc.getElementById(id),mask=$('cvMask');
    if(!mask.classList.contains('cs-inline')||!['training','fifa'].includes(doc.body.dataset.collection))return;
    const d=course(post,source),head=mask.querySelector('.cv-head'),body=$('cdBody');
    function node(parent,tag,cls,value){
      const e=doc.createElement(tag);e.className=cls;if(value)e.textContent=value;parent.appendChild(e);return e;
    }
    mask.classList.add('ct-reader');
    mask.querySelectorAll('.ct-info,.ct-caption,.cv-head #cdCopy').forEach(n=>n.remove());
    const save=body.querySelector('#cdCopy');
    save.textContent='보관함에 담기';
    save.setAttribute('aria-label','내 보관함에 담기');
    head.insertBefore(save,$('csGrow'));
    head.querySelector('.cd-kicker').textContent=[m.source,d.label].filter(Boolean).join(' · ');
    $('cvTitle').textContent=d.title||m.title;
    const tabs=$('prCvTabs');
    for(const b of tabs.querySelectorAll('button')){
      const name=b.querySelector('.pr-nm'),full=text(name.textContent);
      b.title=full;b.setAttribute('aria-label',b.querySelector('.pr-i').textContent+'단계 '+full);
      name.textContent=full.split(/[:：]| — /)[0]||full;
    }
    if(d.parts>4){
      const part=node(tabs,'span','ct-active-title',m.title);
      part.setAttribute('aria-live','polite');
    }
    const shell=head.parentNode,info=node(shell,'section','ct-info'),cap=node(shell,'div','ct-caption');
    node(cap,'span','',d.parts+'단계'+(d.total>0?' · 총 '+d.total+'분':''));
    node(cap,'span','',m.facts.find(f=>f.label==='권장 연령')?.value);
    node(info,'div','ct-label','훈련디자인');
    node(info,'h3','',d.objective);
    const facts=node(info,'dl','ct-facts');
    for(const [key,val] of d.facts){
      node(facts,'dt','',key);
      node(facts,'dd','',val||'별도 안내 없음');
    }
    $('cd-tab-description').textContent='훈련 방법';
    $('cd-tab-progressions').textContent='난이도 조절';
    const how=$('cd-panel-description'),level=$('cd-panel-progressions');
    function paragraph(host,lines){
      const steps=lines.split(/\n(?=\s*(?:[①-⑳]|\d+[.)]\s))/).map(s=>s.trim()).filter(Boolean);
      if(steps.length&&steps.every(s=>/^(?:[①-⑳]|\d+[.)]\s)/.test(s))){
        const ol=node(host,'ol','ct-steps');
        steps.forEach(s=>node(ol,'li','',s.replace(/^(?:[①-⑳]|\d+[.)])\s*/,'')));
      }else node(host,'p','',lines);
    }
    if(d.main){
      how.replaceChildren();
      paragraph(how,d.main);
      const extra=m.panels.description.filter(r=>r.text!==d.method&&r.text!==d.main);
      const intro=d.spec?d.method.split(d.spec)[0].trim():'';
      if(intro&&intro!==d.objective)extra.unshift({label:'훈련 목표',text:intro});
      if(d.spec)extra.unshift({label:'운영',text:d.spec});
      if(extra.length){
        const details=node(how,'details','ct-details');
        node(details,'summary','','배치와 운영 자세히 보기');
        for(const row of extra){
          node(details,'h3','',row.label);node(details,'p','',row.text);
        }
      }
    }
    if(d.progress){
      level.querySelector('.cd-empty')?.remove();
      node(level,'p','',d.progress);
    }
    const author=body.querySelector('.cd-author');
    author.parentNode.appendChild(author);
    const original=$('grid').querySelector('[aria-current=true] a.fi-go');
    if(post.fifa&&original)author.appendChild(original.cloneNode(true));
    if(d.parts>1)node(author,'span','ct-stage-name',m.title);
  }
  function clear(doc){
    const mask=doc.getElementById('cvMask');
    if(!mask?.classList.contains('ct-reader'))return;
    mask.classList.remove('ct-reader');
    mask.querySelectorAll('.ct-info,.ct-caption,.cv-head #cdCopy').forEach(n=>n.remove());
    mask.querySelector('.cd-kicker').textContent='TRAINING LIBRARY';
  }
  function filter(doc,values,current,choose,rerender){
    const host=doc.getElementById('ctTools'),category=doc.getElementById('ctCategory');
    host.hidden=false;
    category.replaceChildren();
    for(const [id,name] of values){
      const el=doc.createElement('option');el.value=id;el.textContent=name;category.appendChild(el);
    }
    category.value=current;
    category.onchange=()=>choose(category.value);
    doc.getElementById('ctOrder').onchange=rerender;
  }
  function ordered(doc,rows,name){
    const order=doc.getElementById('ctOrder')?.value;
    if(order==='reverse')return rows.slice().reverse();
    if(order==='title')return rows.slice().sort((a,b)=>name(a).localeCompare(name(b),'ko',{numeric:true}));
    return rows;
  }
  return {course,board,mount,clear,filter,ordered};
});
