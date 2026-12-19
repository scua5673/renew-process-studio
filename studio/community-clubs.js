/* A local club session always comes from the curated index and a Studio drill.
   User submissions and external video descriptions never supply these fields. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSClubTraining = api;
})(typeof window === 'undefined' ? null : window, function() {
  'use strict';

  const catalog = typeof module === 'object' && module.exports
    ? require('./club-training/catalog.js') : window.PSClubCatalog;

  function tax(entry, tx) {
    return tx.fromCoach(entry, s => String(s || '').split(',').filter(Boolean));
  }

  function matches(rows, filter, tx) {
    const terms = String(filter.q || '').normalize('NFC').trim().toLowerCase().split(/\s+/);
    return rows.filter(p => {
      if ((filter.club && filter.club !== p.club) || (filter.kind && filter.kind !== p.kind)) return false;
      if ((filter.group && filter.group !== p.group) || (filter.theme && filter.theme !== p.theme)) return false;
      const meta = tax(p, tx);
      const search = [p.code, p.club, p.title, p.kind, p.coach, p.season, p.question, p.age,
        p.theme, p.focus, p.group==='rondo'?'론도':'게임 형태',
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
    const initial=new URLSearchParams(doc.location.search).get('club');
    let group=['rondo','game'].includes(initial)?initial:'';
    let club='', theme='', sequence=0, previous='', limit=18;
    const node=(tag, className, text)=>{
      const n=doc.createElement(tag);
      if (className) n.className=className;
      if (text != null) n.textContent=text;
      return n;
    };
    function select(parent, key, title, selected, change) {
      const label=node('label','',title), field=node('select');
      field.setAttribute('aria-label',title);
      const options=['',...[...new Set(rows.map(r=>r[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'))];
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
      const state=TX.state();
      const key=JSON.stringify([q,group,club,theme,state]);
      if (previous!==key) limit=18;
      previous=key;
      const pool=matches(rows,{club,theme,q},TX);
      const filtered=pool.filter(p=>!group || p.group===group);
      o.drawTax(filtered.map(p=>tax(p,TX)));
      const available=pool.filter(p=>TX.ok(tax(p,TX)));
      const types=node('div','pr-src pt-collections pt-club-types');
      types.setAttribute('role','group');
      types.setAttribute('aria-label','훈련 분류');
      for (const [id,label] of [['','전체'],['rondo','론도'],['game','게임 형태']]) {
        const b=node('button','',label);
        b.type='button';
        b.setAttribute('aria-pressed',String(id===group));
        b.appendChild(node('span','',available.filter(p=>!id || p.group===id).length));
        b.onclick=()=>{group=id;o.render();};
        types.appendChild(b);
      }
      controls.appendChild(types);
      const fields=node('div','pt-fields pt-club-fields');
      select(fields,'club','구단',club,v=>club=v);
      select(fields,'theme','코칭 주제',theme,v=>theme=v);
      if (club || group || theme || state.topic || state.age || !state.any || q) {
        const clear=node('button','ps-btn-text','조건 초기화');
        clear.type='button';
        clear.onclick=()=>{
          club=group=theme='';
          TX.set({topic:'',sub:'',age:'',any:true});
          const input=doc.getElementById('commSearch');
          input.value='';
          input.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));
        };
        fields.appendChild(clear);
      }
      controls.appendChild(fields);
      const shown=available.filter(p=>!group || p.group===group);
      count.textContent='프로팀 훈련 '+shown.length+'개';
      if (!shown.length) shelf.appendChild(node('p','pt-empty','조건에 맞는 훈련이 없어요. 검색어나 인원, 경기 국면을 바꿔 보세요.'));
      for (const p of shown.slice(0,limit)) {
        const card=node('article','pt-club-card');
        const btn=node('button','pt-training'), picture=node('div','pt-picture'), img=node('img');
        img.src=o.picture ? o.picture(p) : 'club-training/'+p.code+'.jpg';
        img.alt=''; img.loading='lazy';
        picture.appendChild(img); btn.appendChild(picture);
        const text=node('div','pt-training-copy'), meta=tax(p,TX);
        text.appendChild(node('span','pt-context',[p.code,p.coach,p.season,p.label].filter(Boolean).join(' · ')));
        text.appendChild(node('strong','',[p.club,p.title].filter(Boolean).join(' ')));
        text.appendChild(node('span','pt-summary',p.question));
        const topics=(meta.subs||[]).map(k=>TX.SUBMAP[k].name);
        if (!topics.length) topics.push(...TX.TOPICS.filter(t=>meta.topics.includes(t[0])).map(t=>t[1]));
        text.appendChild(node('span','pt-types',[p.theme,p.kind,...topics].filter(Boolean).join(' · ')));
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
        const video=p.reel || p.sourceId;
        if (video && /^[\w-]+$/.test(video)) {
          const link=node('a','pt-club-link',p.reel?'인스타그램 릴스 보기 ↗':'실사 원본 보기 ↗');
          link.href='https://www.instagram.com/'+(p.reel?'process_football/reel/':'p/')+video+'/';
          link.target='_blank';link.rel='noopener noreferrer';
          card.appendChild(link);
        }
        shelf.appendChild(card);
      }
      if (shown.length>limit) {
        const more=node('button','ps-btn-secondary pt-club-more','훈련 더 보기');
        more.type='button';
        more.onclick=()=>{
          const next=limit;
          limit+=18;
          o.render();
          const first=doc.querySelectorAll('.pt-club-card .pt-training')[next];
          if (first) first.focus({preventScroll:true});
        };
        shelf.appendChild(more);
      }
    }
    return {render, cancel(){ sequence++; }};
  }
  return {create, catalog, tax, matches, asPost};
});
