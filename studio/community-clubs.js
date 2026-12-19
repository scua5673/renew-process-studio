/* A local club session always comes from the curated index and a Studio drill.
   User submissions and external video descriptions never supply these fields. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSClubTraining = api;
})(typeof window === 'undefined' ? null : window, function() {
  'use strict';

  const catalog = [
    {"code":"PS001","club":"바르셀로나","coach":"한지 플릭","season":"25/26","title":"5대2 론도","kind":"론도","players":7,"age":"성인","cat":"bp,std_ao_2","question":"6번이 2번을 압박할 때, 3번은 가까이 올까요, 폭을 유지할까요?","reel":"DhHj6UBSF29"},
    {"code":"PS008","club":"바이에른 뮌헨","coach":"뱅상 콤파니","season":"25/26","title":"5대2에서 5대8 전환","kind":"전환 론도","players":13,"age":"성인","cat":"tr_att,std_at_2","question":"6번이 공을 따내는 순간, 바깥의 12번은 어느 쪽으로 움직여야 할까요?","reel":"DhHkD1eyg8E"},
    {"code":"PS021","club":"리버풀","coach":"아르네 슬롯","season":"25/26","title":"3대3 미니게임 + 골키퍼 2명","kind":"미니게임","players":8,"age":"성인","cat":"tr_att,std_at_1","question":"1번이 3번에게 공을 보낼 때 2번은 어디에 남아야 다음 슈팅을 준비할 수 있을까요?","reel":"DhHkJglSCLO"}
  ];

  function tax(entry, tx) {
    return tx.fromCoach(entry, s => String(s || '').split(',').filter(Boolean));
  }

  function matches(rows, filter, tx) {
    const terms = String(filter.q || '').normalize('NFC').trim().toLowerCase().split(/\s+/);
    return rows.filter(p => {
      if ((filter.club && filter.club !== p.club) || (filter.kind && filter.kind !== p.kind)) return false;
      const meta = tax(p, tx);
      const search = [p.code, p.club, p.title, p.kind, p.coach, p.season, p.question, p.age,
        p.players ? p.players+'명' : '', ...(meta.subs || []).map(k => tx.SUBMAP[k].full),
        ...tx.TOPICS.filter(t => meta.topics.includes(t[0])).map(t => t[1])
      ].join(' ').normalize('NFC').toLowerCase().replace(/\s+/g,'');
      return terms.every(term => search.includes(term)) && (!filter.checkTax || tx.ok(meta));
    });
  }

  function asPost(entry, drill) {
    if (!catalog.includes(entry) || !drill || drill.type !== 'train' ||
        !drill.snap || !Array.isArray(drill.snap.players) ||
        drill.snap.players.filter(p => !p.coach).length !== entry.players ||
        !drill.name.startsWith(entry.code+' ')) throw Error('훈련 번호와 인원을 확인해 주세요.');
    return {
      id: 'club-'+entry.code, owner_name:'프로세스', clubTraining:true,
      title:drill.name, cat:entry.cat, age:entry.age, players:entry.players,
      summary:entry.question, item:{ ...drill, trainings:[drill] }
    };
  }

  function create(o) {
    const {doc, TX, rows=catalog} = o;
    let club='', kind='', sequence=0;
    const node=(tag, className, text)=>{
      const n=doc.createElement(tag);
      if (className) n.className=className;
      if (text != null) n.textContent=text;
      return n;
    };
    function select(parent, key, title, selected, change) {
      const label=node('label','',title), field=node('select');
      field.setAttribute('aria-label',title);
      const options=['',...new Set(rows.map(r=>r[key]))];
      for (const val of options) {
        const option=node('option','',val || '전체 '+title);
        option.value=val;
        field.appendChild(option);
      }
      field.value=selected;
      field.onchange=()=>{change(field.value);o.render();};
      label.appendChild(field);
      parent.appendChild(label);
    }
    async function open(p, btn, note) {
      const id=++sequence;
      btn.disabled=true;
      note.textContent='훈련을 불러오는 중…';
      try {
        if (o.preview) return await o.preview(p);
        const res=await o.fetch('club-training/'+p.code+'.json');
        if (!res.ok) throw Error('missing pack');
        const post=asPost(p, await res.json());
        if (id===sequence && btn.isConnected && o.active()) o.open(post);
      } catch (_) {
        note.textContent='훈련을 열지 못했어요. 다시 시도해 주세요.';
        return;
      } finally {
        btn.disabled=false;
        if (note.textContent==='훈련을 불러오는 중…') note.textContent='';
      }
    }
    function render(q, controls, shelf, count) {
      sequence++;
      const fields=node('div','pt-fields pt-club-fields');
      select(fields,'club','구단',club,v=>club=v);
      select(fields,'kind','훈련 형태',kind,v=>kind=v);
      const state=TX.state();
      if (club || kind || state.topic || state.age || !state.any || q) {
        const clear=node('button','ps-btn-text','조건 초기화');
        clear.type='button';
        clear.onclick=()=>{
          club=kind='';
          TX.set({topic:'',sub:'',age:'',any:true});
          const input=doc.getElementById('commSearch');
          input.value='';
          input.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));
        };
        fields.appendChild(clear);
      }
      controls.appendChild(fields);
      const filtered=matches(rows,{club,kind,q},TX);
      o.drawTax(filtered.map(p=>tax(p,TX)));
      const shown=filtered.filter(p=>TX.ok(tax(p,TX)));
      count.textContent='프로팀 훈련 '+shown.length+'개';
      if (!shown.length) shelf.appendChild(node('p','pt-empty','조건에 맞는 훈련이 없어요. 검색어나 인원, 경기 국면을 바꿔 보세요.'));
      for (const p of shown) {
        const card=node('article','pt-club-card');
        const btn=node('button','pt-training'), picture=node('div','pt-picture'), img=node('img');
        img.src=o.picture ? o.picture(p) : 'club-training/'+p.code+'.jpg';
        img.alt=''; img.loading='lazy';
        picture.appendChild(img); btn.appendChild(picture);
        const text=node('div','pt-training-copy'), meta=tax(p,TX);
        text.appendChild(node('span','pt-context',[p.code,p.coach,p.season,p.label].filter(Boolean).join(' · ')));
        text.appendChild(node('strong','',p.club+' '+p.title));
        text.appendChild(node('span','pt-summary',p.question));
        const topics=(meta.subs||[]).map(k=>TX.SUBMAP[k].name);
        if (!topics.length) topics.push(...TX.TOPICS.filter(t=>meta.topics.includes(t[0])).map(t=>t[1]));
        text.appendChild(node('span','pt-types',[p.kind,...topics].join(' · ')));
        TX.badge(text,meta);
        btn.appendChild(text);
        const foot=node('span','pt-training-foot');
        foot.appendChild(node('span','',p.players ? [p.age,p.players+'명'].filter(Boolean).join(' · ') : p.slot));
        const action=p.action || '훈련 설계 보기';
        foot.appendChild(node('span','pt-action',action+' →'));
        btn.appendChild(foot);
        btn.type='button';
        btn.setAttribute('aria-label',p.code+' '+p.club+' '+p.title+' '+action);
        const note=node('span','pt-club-note');
        note.setAttribute('role','status');
        btn.onclick=()=>open(p,btn,note);
        card.appendChild(btn);
        card.appendChild(note);
        if (p.reel && /^[\w-]+$/.test(p.reel)) {
          const link=node('a','pt-club-link','인스타그램 릴스 보기 ↗');
          link.href='https://www.instagram.com/process_football/reel/'+p.reel+'/';
          link.target='_blank';link.rel='noopener noreferrer';
          card.appendChild(link);
        }
        shelf.appendChild(card);
      }
    }
    return {render, cancel(){ sequence++; }};
  }
  return {create, catalog, tax, matches, asPost};
});
