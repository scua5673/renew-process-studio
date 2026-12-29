/* Session draft lives only on the team picker. Write the existing parallel
   board arrays once, after the picker has checked workspace, day and role. */
window.PSComposer=(()=>{
  const colors=['#51b6a4','#629ae5','#4767bf','#8876ce','#8fa7bb'];
  const copy=x=>JSON.parse(JSON.stringify(x));
  const duration=r=>psSecTot(r.data)/60;
  const total=rows=>rows.reduce((s,r)=>s+duration(r),0);
  const label=n=>Number(n.toFixed(2));
  function needed(name){
    const m=/(?:^|\D)(\d{1,2})\s*(?:vs?\.?|대)\s*(\d{1,2})(?:\s*\+\s*(\d{1,2}))?(?!\d)/i.exec(name);
    return m?+m[1]+ +m[2]+(+m[3]||0):0;
  }
  function stage(name,data){
    const explicit=data?.trainingPlan?.stage;
    if([0,1,2].includes(explicit))return explicit;
    const title=String(name).trim().toLowerCase().replace(/^(warm|cool)[ -]/,'$1');
    if(/^(워밍 *업|웜 *업|준비 *운동|warmup)(?:$|[ ·:/(-])/.test(title))return 0;
    if(/^(쿨 *다운|마무리|정리 *운동|cooldown)(?:$|[ ·:/(-])/.test(title))return 2;
    return 1;
  }
  function history(p){
    const out=[];
    for(const k of Object.keys(weeksMap).map(Number).filter(n=>n<=wk).sort((a,b)=>b-a)){
      const days=weeksMap[k]||[];
      for(let i=days.length-1;i>=0;i--){
        if(k===+wk&&i>p.di)continue;
        const day=days[i],b=day?.board;
        if(!b)continue;
        for(const t of [...(day.trainings||[])].reverse()){
          if(!t||!p.groups.length)continue;
          const groups=schedGrpList(t,i,day);
          if(groups.length&&!groups.every(g=>p.groups.includes(g)))continue;
          if(t.schoolYears?.length&&!PSTeamAudience.years(t.schoolYears).every(y=>p.schoolYears.includes(y)))continue;
          const rows=[];
          for(const [names,slots,data] of [['warms','warmSlot','warmsData'],['trains','trainSlot','trainData']]){
            (b[names]||[]).forEach((name,j)=>{
              if(!name||(b[slots]?.[j]||'')!==(t.slot||''))return;
              rows.push({name:String(name),stage:names==='warms'?0:undefined,theme:names==='trains'?b.trainThemes?.[j]||'':'',data:b[data]?.[j]||{}});
            });
          }
          if(rows.length){
            const date=dateOf(k*7+i);
            out.push({name:(date.getMonth()+1)+'/'+date.getDate()+' '+(t.time||'')+' · '+(t.aims||'훈련'),rows});
          }
        }
      }
    }
    return out;
  }
  function apply(b,t,d){
    t.planMinutes=+d.plan;
    if(d.people)t.availableCount=+d.people;
    if(d.rpe)t.load={rpe:+d.rpe};
    if(d.topic.trim()){t.aims=d.topic.trim();t.topics=['t:'+t.aims];}
    for(const r of d.rows){
      b.trains.push(r.name); b.trainSlot.push(t.slot);
      // A copied warm-up may have a generic name. Preserve its original phase
      // without turning every free-text row into a planner record.
      const data=r.stage==null?r.data:{...r.data,trainingPlan:{...r.data.trainingPlan,stage:r.stage}};
      b.trainData.push(data); b.trainThemes.push(r.theme||'');
    }
  }
  function mount(p,sheet){
    const e=wkbdEsc,date=dateOf(wk*7+p.di);
    const d=p.draft ||= {time:wksNextStart(p.day),plan:90,people:'',topic:'',rpe:5,rows:[],tab:0,q:'',name:'',mins:10};
    const teams=sheet.querySelector('.fmtpick'),years=sheet.querySelectorAll('.wf-sec')[1];
    const root=document.createElement('div');
    root.className='psc';
    root.innerHTML=`<div class="psc-head"><strong>세션 추가</strong><span>${date.getMonth()+1}월 ${date.getDate()}일 (${e(p.day.d)})</span>
      <button class="psc-copy">↶ 이전 세션 복사</button><button aria-label="닫기" class="psc-close">×</button></div>
      <div class="psc-team">참여 팀</div><div class="psc-fields">
      <label>시작 시간<input required type="time" data-k="time"></label>
      <label>계획 시간 (분)<input required type="number" min="1" max="1440" data-k="plan"></label>
      <label>가용 인원 (명)<input type="number" min="1" max="999" placeholder="미정" data-k="people"></label>
      <label>목표 강도<select data-k="rpe">${Array.from({length:10},(_,i)=>'<option value="'+(i+1)+'">RPE '+(i+1)+'</option>').join('')}</select></label>
      <label>훈련 주제<input maxlength="100" placeholder="예) 후방 빌드업과 전진 패스" data-k="topic"></label></div>
      <div class="psc-body"><div class="psc-left"><div class="psc-heading">훈련 구성 <small></small><span></span></div>
      <div class="psc-bar"></div><div class="psc-list"></div>
      <form><input data-k="name" maxlength="100" placeholder="훈련명 직접 입력" aria-label="훈련명"><input type="number" data-k="mins" min="1" max="600" aria-label="분">분<button>＋ 추가</button></form></div>
      <div class="psc-right"><b>훈련 가져오기</b><input data-k="q" placeholder="훈련 이름 검색">
      <div class="psc-tabs"><button>최근 사용</button><button>내 보관함</button><button>이전 세션</button></div><div class="psc-picks"></div></div></div>
      <div class="psc-foot"><div aria-live="polite"></div><button class="psc-reset">초기화</button><button class="psc-save"></button></div>`;
    const $=s=>root.querySelector(s);
    $('.psc-team').append(teams);
    if(years.querySelector('.fmtpick'))$('.psc-team').after(years);
    sheet.replaceChildren(root);
    sheet.scrollTop=0;
    document.getElementById('scrim').classList.add('show');
    const valid=()=>p===__sessionTeamPick&&p.owner!==null&&p.owner===sessionTeamOwner()&&week[p.di]===p.day&&!schedEditBlocked();
    const past=valid()?history(p):[];
    const seen=new Set();
    const recent=past.flatMap(x=>x.rows).filter(r=>!seen.has(r.name)&&seen.add(r.name));
    const doc=valid()?schedAudienceDoc():{};
    const rosterDate=wkDayYmd(wk,p.di);
    function summary(){
      const candidates=p.groups.length&&window.PSSessionPlayers?PSSessionPlayers.roster(doc,rosterDate,'',
        {grp:p.groups,schoolYears:p.schoolYears,time:d.time},window.PSParticipation,p.day):[];
      const count=candidates.length?candidates.filter(x=>x.status==='ok').length:null;
      const available=d.people?Number(d.people):count;
      const sum=total(d.rows),diff=+d.plan-sum;
      $('.psc-heading small').textContent=d.rows.length+'개';
      $('.psc-heading span').textContent=diff?label(Math.abs(diff))+(diff>0?'분 남음':'분 초과'):'✓ 계획 시간 일치';
      $('.psc-heading span').classList.toggle('short',diff<0);
      $('.psc-bar').innerHTML=d.rows.map((r,i)=>`<i style="flex:${duration(r)};background:${colors[i%5]}"></i>`).join('');
      $('.psc-foot div').innerHTML='<b>총 '+label(sum)+'분</b>　'+e(d.time)+(sum?' – '+e(wksEndTime(d.time,Math.ceil(sum))):'')+'　예상 부하 '+label(sum*d.rpe)+' AU';
      $('.psc-save').textContent=d.rows.length?'세션 저장':'세션 만들기';
      $('.psc-save').disabled=!p.groups.length;
      let elapsed=0;
      root.querySelectorAll('.psc-line').forEach((line,i)=>{
        line.querySelector('time').textContent=elapsed?wksEndTime(d.time,Math.floor(elapsed))||d.time:d.time;
        elapsed+=duration(d.rows[i]);
        const n=needed(d.rows[i].name),missing=available!=null&&n>available;
        line.querySelector('small').textContent=n?(missing?(n-available)+'명 부족':n+'명 기준'):'';
        line.querySelector('small').classList.toggle('short',!!missing);
      });
    }
    function render(){
      $('.psc-list').innerHTML=d.rows.map((r,i)=>`<div class="psc-line"><button aria-label="위로 이동" ${i?'':'disabled'}>↑</button><time></time>
        <div style="border-left:4px solid ${colors[i%5]}"><b>${e(r.name)}</b><small></small></div>
        <input type="number" aria-label="${e(r.name)} 분" required min="0" max="600" value="${Number(r.data.minutes)||0}">분${+r.data.secs?' '+Number(r.data.secs)+'초':''}${r.data.sets>1?' × '+Number(r.data.sets):''}
        <button aria-label="훈련 제외">×</button></div>`).join('')||'<p>훈련을 가져오거나 아래에 직접 입력하세요.</p>';
      root.querySelectorAll('.psc-line').forEach((line,i)=>{
        line.firstElementChild.onclick=()=>{d.rows.splice(i-1,0,d.rows.splice(i,1)[0]);render();};
        line.lastElementChild.onclick=()=>{d.rows.splice(i,1);render();};
        line.querySelector('input').oninput=ev=>{d.rows[i].data.minutes=+ev.target.value;summary();};
      });
      summary();
    }
    function picks(){
      if(!valid())return closeSheet();
      const box=$('.psc-picks');
      root.querySelectorAll('.psc-tabs button').forEach((b,i)=>b.setAttribute('aria-pressed',i===d.tab));
      let options=d.tab===2?past:recent;
      if(d.tab===1){
        if(!psLibraryDataUnlocked()){box.textContent='보관함 잠금 해제 후 이용하세요.';return;}
        options=PSLibPage.cardsOf(libDrills()).flatMap(c=>PSLibPage.pagesOf(c).map(pg=>PSLibPage.rowFor(c,pg,typeof FOCUS2THEME==='undefined'?{}:FOCUS2THEME)));
      }
      if(d.tab===1)sheet.dataset.psLibraryFlow='1';
      const matches=options.filter(r=>r.name.toLowerCase().includes(d.q.trim().toLowerCase()));
      box.replaceChildren();
      if(!matches.length)box.textContent=d.q?'검색 결과가 없습니다.':['최근 훈련이 없습니다. 직접 입력하거나 보관함을 열어보세요.','저장한 훈련이 없습니다.','복사할 훈련 구성이 없습니다.'][d.tab];
      for(const r of matches){
        const btn=document.createElement('button'),n=needed(r.name);
        btn.innerHTML='<span>'+e(r.name)+'<small>'+label(r.rows?total(r.rows):duration(r))+'분'+(r.rows?' · '+r.rows.length+'개':n?' · '+n+'명 기준':'')+'</small></span>'+(r.rows?'↶':'＋');
        btn.onclick=()=>{
          if(!valid())return closeSheet();
          if(d.tab===1&&!psLibraryRequireUnlocked(true))return;
          if(r.rows){
            if(d.rows.length&&!confirm('현재 훈련 구성을 교체할까요? 날짜와 팀, 주제는 유지됩니다.'))return;
            d.rows=copy(r.rows);
          }else d.rows.push(copy(r));
          render();
        };
        box.append(btn);
      }
    }
    root.querySelectorAll('[data-k]').forEach(input=>{
      const k=input.dataset.k;input.value=d[k];
      input.oninput=()=>{d[k]=input.value;if(k==='q')picks();else summary();};
    });
    root.querySelectorAll('.psc-tabs button').forEach((b,i)=>b.onclick=()=>{
      d.tab=i;d.q=$('[data-k=q]').value='';picks();
    });
    $('.psc-copy').onclick=()=>{$('.psc-tabs button:last-child').click();$('.psc-right').scrollIntoView({block:'nearest'});};
    $('form').onsubmit=ev=>{
      ev.preventDefault();
      if(!d.name.trim()||!+d.mins)return;
      d.rows.push({name:d.name.trim(),data:{minutes:+d.mins}});
      d.name=$('[data-k=name]').value='';render();$('[data-k=name]').focus();
    };
    $('.psc-close').onclick=()=>closeSheet();
    $('.psc-reset').onclick=()=>{if(confirm('작성 중인 세션을 초기화할까요?')){delete p.draft;wksSessionTeamRender();}};
    $('.psc-save').onclick=()=>{
      if(!valid())return closeSheet();
      if(d.rows.some(r=>r.data.fromLib)&&!psLibraryRequireUnlocked(true))return;
      for(const input of root.querySelectorAll('.psc-fields input,.psc-line input'))if(!input.reportValidity())return;
      if(d.name.trim()){toast('입력한 훈련을 먼저 추가하거나 지워 주세요.');$('[data-k=name]').focus();return;}
      wksConfirmSession();
    };
    render();picks();
  }
  return {mount,apply,stage,needed};
})();
