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
  const gearNames={goalV:'골대',goalH:'골대',minigoalV:'미니 골대',minigoalH:'미니 골대',minigoal:'미니 골대',goal:'골대',ladder:'사다리',cone:'콘',pole:'폴대',dummy:'마네킹',marker:'마커',hurdle:'허들',minihurdle:'미니 허들',ball:'공'};
  function equipment(snap,addition){
    const counts=new Map();
    if(snap?.ball&&!snap.ball.hidden)counts.set('공',1);
    for(const eq of Array.isArray(snap?.equipment)?snap.equipment:[]){
      const name=gearNames[eq?.team];
      if(typeof name==='string')counts.set(name,(counts.get(name)||0)+1);
    }
    // Goals on a regulation pitch are painted, while grid goals are props.
    // When a written list exists, prefer it over counting the same goals twice.
    const goal=text(addition).replace(/^·\s*/,'').replace(/^골\s+/,'');
    if(/^(큰|작은|미니) 골/.test(goal)){
      counts.delete('골대');counts.delete('미니 골대');
    }
    const items=Array.from(counts,([name,n])=>name+' '+n+'개');
    if(/^(큰|작은|미니) 골/.test(goal))items.push(goal);
    return items.join(' · ');
  }
  // The written activity may need substitutes or parallel grids. Never derive it
  // from the number of visible markers. Keep the two counts labelled separately.
  function stageInfo(tr,source,spec){
    const rows=source.item?.trainings||[];
    const index=rows.findIndex(t=>t?.name===tr.name);
    const snaps=tr.frames||[],figures=Array.isArray(tr.snap?.players)?tr.snap.players:[];
    const coaches=figures.filter(p=>p?.coach===true).length;
    const pitch=figures.length?(source.fifa?'선수 알 '+figures.length+'개':'도식 '+(figures.length-coaches)+'명'+(coaches?' + 코치 '+coaches+'명':'')):'';
    const clip=snaps.length>1?'장면 '+snaps.length+'개':figures.length?'정지 도식':'';
    const rep=spec?.[4]?.match(/(\d+)분\s*×\s*(\d+)회/);
    const conflict=!!(rep&&+tr.minutes>0&&rep[1]*rep[2]>+tr.minutes);
    const verified=source.fifa&&rows.length===4&&['fifa-006','fifa-007'].includes(source.id)&&!!tr.setup;
    const originalTime=verified&&source.id==='fifa-007'&&index===3;
    const timeNote=originalTime?'원문':'운영 예시';
    const notes=[];
    // A 4v4 label describes the contest, not necessarily everyone in the picture.
    const matchup=spec?.[2].match(/^(\d+)v(\d+)(?:\s*\+\s*(\d+))?\s*(?:\(|$)/);
    const written=matchup?+matchup[1]+Number(matchup[2])+(+matchup[3]||0):0;
    const different=written>0&&figures.length>0&&written!==figures.length-coaches;
    if(source.fifa){
      if(verified)notes.push('FIFA 원문 4부 구성 확인 · 배치, 색상, 동선과 난이도 제안은 스튜디오 예시입니다.');
      else if(source.sourcePart>rows.length)notes.push('원문에 '+source.sourcePart+'부까지 확인됩니다. 여기서는 '+rows.length+'단계로 재구성했습니다. 원문과 인원, 규칙을 비교해 보세요.');
      else notes.push('FIFA 자료를 재구성했습니다. 원문과 단계 수, 인원, 규칙이 다를 수 있습니다.');
      if(different)notes.push('경기 인원과 도식 수가 다릅니다. 중립, 골키퍼, 교대조와 구역 수를 확인하세요.');
      if(conflict)notes.push('반복 시간의 합이 표시 시간보다 깁니다. 진행 전에 횟수와 휴식을 조정해 주세요.');
    }
    if(source.clubTraining&&rows.length>1)notes.push('같은 훈련을 나눠 보여 줍니다. 단계별 시간을 더하지 않습니다.');
    if(source.localPractice)notes.push('작전판의 장면 번호와 아래 선수 과제, 코칭 질문을 함께 보세요.');
    return {pitch,clip,conflict,different,notes,timeNote,verified};
  }
  function course(post,source){
    const base=source.item||{},data=post.item||{},tr=data.trainings?.[0]||data;
    const method=text(tr.method||tr.spDesc||tr.func);
    const setup=text(tr.setup);
    const spec=method.match(/^크기 (.+?) *· *인원 (.+?) *· *(시간|횟수) ([^·\n]+)(.*)$/m);
    const stage=stageInfo(tr,source,spec);
    const gear=setup.match(/^공과 여분 공.+$/m)?.[0]||text(tr.equipmentList)||(source.clubTraining&&setup.split(' · ').slice(1).join(' · '))||equipment(tr.snap,spec?.[5]);
    const room=text(tr.space||tr.dimensions||tr.areaSize)||spec?.[1]||setup.match(/^권장 크기 (.+)$/m)?.[1]||setup.match(/^(?:시작 공간[:：]\s*)?(\d+\s*[x×]\s*\d+\s*m)/m)?.[1];
    const people=spec?.[2]||text(tr.players)||setup.match(/^활동 (.+)$/m)?.[1]||text(source.players);
    const duration=setup.match(/^운영 예시 (.+)$/m)?.[1]||(+tr.minutes>0?tr.minutes+'분':spec?.[4]);
    const time=source.fifa&&duration?[duration+' ('+stage.timeNote+')',spec?.[4]?.trim()!==duration&&spec?.[4]?.trim()].filter(Boolean).join(' · '):duration;
    const parts=base.trainings?.length||1;
    const total=+base.minutes||(!source.clubTraining&&base.trainings?.every(t=>+t.minutes>0)&&base.trainings.reduce((n,t)=>n+Number(t.minutes),0));
    const focus=text(tr.overview)||method.replace(/^(?:(?:훈련 )?목적|목표|진행)\s*\n/,'').split('\n')[0]||text(source.summary)||text(tr.name);
    const objective=source.clubTraining&&text(tr.focus)||focus.split(/(?<=[.!?])\s+|\n/)[0];
    const progression=method.match(/(?:^|\n)\s*((?:쉽게|어렵게)\s*[—–-][\s\S]*)$/);
    const main=method.split(/\n진행\s*\n/).pop().replace(/^진행\s*\n/,'').replace(progression?.[0]||'','').trim();
    const facts=[['인원',/^\d+$/.test(people)?people+'명':people],['권장 크기',room],['시간',time],['준비물',gear]];
    const label=source.clubTraining?clean(source.title).split(' · ')[0]:source.courseLabel;
    const title=source.clubTraining?clean(source.title).replace(/^[^·]+ · /,''):source.title;
    return {stage,facts,parts,total,title,label,objective,main,method,setup,progress:progression?.[1],spec:spec?.[0],focus};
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
  // Stage changes rebuild both the buttons and the viewer synchronously.
  // Keep keyboard focus and the chosen guide (e.g. coaching) within this post.
  const wired=new WeakSet();
  function navigation(doc,tabs,mask){
    if(wired.has(tabs))return;
    wired.add(tabs);
    tabs.addEventListener('keydown',ev=>{
      if(!mask.classList.contains('ct-reader')||!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;
      const steps=[...tabs.querySelectorAll('button')],i=steps.indexOf(ev.target);
      if(i<0)return;
      ev.preventDefault();
      const next=ev.key==='Home'?0:ev.key==='End'?steps.length-1:(i+(ev.key==='ArrowRight'?1:steps.length-1))%steps.length;
      steps[next].click();
    });
    tabs.addEventListener('click',ev=>{
      if(!mask.classList.contains('ct-reader')||!ev.target.closest('button[aria-pressed=false]'))return;
      const focus=tabs.contains(doc.activeElement),id=mask.querySelector('.cd-tabs [aria-selected=true]')?.id;
      queueMicrotask(()=>{
        if(!mask.classList.contains('ct-reader'))return;
        if(id)doc.getElementById(id)?.click();
        if(focus)tabs.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      });
    },true);
  }
  function mount(doc,post,source,m){
    const $=id=>doc.getElementById(id),mask=$('cvMask');
    const idea=doc.body.dataset.collection==='ideas'&&source.processIdea&&source.item?.type==='train';
    if(!mask.classList.contains('cs-inline')||(!idea&&!['training','fifa'].includes(doc.body.dataset.collection)&&!(doc.body.dataset.collection==='library'&&(source.fifa||source.curriculum||source.clubTraining||source.localPractice||source.item?.type==='train'))))return;
    const d=course(post,source),head=mask.querySelector('.cv-head'),body=$('cdBody');
    function node(parent,tag,cls,value){
      const e=doc.createElement(tag);e.className=cls;if(value)e.textContent=value;parent.appendChild(e);return e;
    }
    mask.classList.add('ct-reader');
    mask.querySelectorAll('.ct-info,.ct-caption,.cv-head #cdCopy').forEach(n=>n.remove());
    const save=body.querySelector('#cdCopy');
    save.textContent=d.parts>1?'전체 '+d.parts+'단계 담기':'보관함에 담기';
    save.setAttribute('aria-label',(d.parts>1?'전체 '+d.parts+'단계를 ':'')+'내 보관함에 담기');
    save.setAttribute('aria-live','polite');
    head.insertBefore(save,$('csGrow'));
    head.querySelector('.cd-kicker').textContent=[m.source,d.label].filter(Boolean).join(' · ');
    $('cvTitle').textContent=d.title||m.title;
    const tabs=$('prCvTabs');
    navigation(doc,tabs,mask);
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
    const selected=tabs.querySelector('[aria-pressed=true] .pr-i')?.textContent||'1';
    node(cap,'span','',[d.parts>1?selected+' / '+d.parts+'단계':'',d.stage.pitch,d.stage.clip].filter(Boolean).join(' · '));
    node(cap,'span','',[m.facts.find(f=>f.label==='권장 연령')?.value,d.total>0&&(source.fifa?'예시 총 ':'총 ')+d.total+'분'].filter(Boolean).join(' · '));
    const label=node(info,'div','ct-label',d.parts>1?selected+'단계 · '+m.title:source.localPractice?'선수 과제와 목표':'훈련 목표');
    label.setAttribute('aria-live','polite');
    node(info,'h3','',d.objective);
    const facts=node(info,'dl','ct-facts');
    for(const [key,val] of d.facts){
      node(facts,'dt','',key);
      node(facts,'dd','',val||'별도 안내 없음');
    }
    if(d.setup&&source.fifa)node(info,'p','ct-prep',d.setup.replace(d.spec||'','').trim());
    for(const note of d.stage.notes)node(info,'p','ct-origin',note);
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
    if(d.main&&!source.localPractice){
      how.replaceChildren();
      paragraph(how,d.main);
      const extra=m.panels.description.filter(r=>r.text!==d.method&&r.text!==d.main&&r.text!==d.setup);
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
    if(how&&!source.fifa&&d.setup&&!source.localPractice){
      const prep=node(how,'details','ct-details ct-plan');
      node(prep,'summary','','준비와 배치');node(prep,'p','',d.setup);
      how.prepend(prep);
    }
    const author=body.querySelector('.cd-author');
    author.parentNode.appendChild(author);
    if(source.fifa){
      const entry=doc.defaultView.PSCommFifa.list().find(e=>e.url===source.src);
      if(entry){
        const link=node(author,'a','fi-go','FIFA 원문 ↗');
        link.href=entry.url;link.target='_blank';link.rel='noopener noreferrer';
        const by=body.querySelector('.cd-author b');
        if(by&&entry.by)by.textContent=entry.by;
        const quick=link.cloneNode(true);
        quick.textContent='원문 ↗';quick.setAttribute('aria-label','FIFA 원문 새 탭에서 열기');
        cap.appendChild(quick);
      }
    }
    if(d.parts>1)node(author,'span','ct-stage-name',m.title);
    const frames=post.item?.trainings?.[0]?.frames||post.item?.frames;
    if(frames?.length>1){
      const cue=node(cap,'span','ct-cue');
      function explain(index){
        const caption=text(frames[index]?.cap);
        cue.hidden=!caption;
        cue.textContent=caption?'장면 '+(index+1)+' · '+caption:'';
      }
      explain(0);
      $('cvFrame').addEventListener('studio-scene',event=>explain(event.detail));
    }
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
