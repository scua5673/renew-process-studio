/* One field resource card. Thumbnails are either a local/catalog URL or the
   community page's sanitized SVG. Titles, handles and notes are always text. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSCommunityField = api;
})(typeof window === 'undefined' ? null : window, function() {
  'use strict';

  function join(parts) {
    return parts.filter(Boolean).join(' · ');
  }

  function players(meta) {
    if (!meta || !meta.min) return '';
    return (meta.max && meta.max !== meta.min ? meta.min+'–'+meta.max : meta.min)+'명';
  }

  function normalize(value) {
    return String(value || '').normalize('NFC').toLowerCase().replace(/\s+/g,'');
  }

  function match(query, parts) {
    const text = normalize(parts.join(' '));
    return String(query || '').trim().split(/\s+/).every(word => text.includes(normalize(word)));
  }

  function card(doc, o) {
    const make = (tag, cls, text) => {
      const el = doc.createElement(tag);
      el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    };
    const button = (cls, text, action) => {
      const b = make('button', cls, text);
      b.type = 'button';
      b.onclick = action;
      return b;
    };
    const trs = o.trainings || [];
    const entry = make('article', 'field-card '+o.className);
    entry.setAttribute('aria-label',o.title);
    if(o.courseKey){
      entry.dataset.courseKey=o.courseKey;
      entry.openCourse=()=>o.open(entry,selected,action,true);
    }
    const picture = make('div','field-picture');
    const copy = make('div','field-copy');
    const foot = make('div','field-foot foot');
    const author = make('span','who',o.author);
    const open = () => o.open(entry, selected, action);
    const label = o.action || '훈련 보기';
    const action = button('field-open open-cue '+(o.actionClass || ''),label+' →',open);
    action.setAttribute('aria-label',o.title+' — '+label);
    let selected = o.selected || 0;
    if (o.image) {
      const image = make('img','');
      image.alt = o.alt || '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.referrerPolicy = 'no-referrer';
      image.src = o.image(selected);
      picture.appendChild(image);
    } else if (o.thumbnail) {
      picture.innerHTML = o.thumbnail;
    }
    entry.appendChild(picture);
    entry.appendChild(copy);
    copy.appendChild(make('div','field-context',o.context));
    copy.appendChild(make('strong','field-title tt',o.title));
    const minutes = trs.length
      ? trs.every(t=>+t.minutes>0) && trs.reduce((n,t)=>n+Number(t.minutes),0)
      : Number(o.minutes);
    const number = trs.length || o.count;
    const info = join([o.age,players(o.meta),number && number+'개 훈련',
      minutes > 0 && Number.isFinite(minutes) && minutes+'분',o.info]);
    if (info) copy.appendChild(make('div','field-facts',info));
    if(o.courseKey){
      const attendance=players(o.meta);
      const detail=join([attendance&&((o.link?'도식 ':'')+attendance),number>1&&number+'단계',minutes>0&&((o.link?'예시 ':'')+minutes+'분')]);
      const context=o.courseLabel||o.context;
      copy.appendChild(make('div','ct-meta',join([context,detail])));
      action.setAttribute('aria-label',join([o.title,detail,label]));
    }
    if (o.summary) copy.appendChild(make('div','field-summary',o.summary));
    if (trs.length) {
      const picker = make('div','field-pick');
      picker.setAttribute('role','group');
      picker.setAttribute('aria-label','훈련 그림 선택');
      const buttons = trs.map((t,i) => {
        const choose = () => {
          selected = i;
          picture.firstChild.src = o.image(i);
          buttons.forEach((el,j) => el.setAttribute('aria-pressed',String(i === j)));
        };
        const row = make('div','field-step');
        const b = button('field-number',String(i+1),choose);
        b.setAttribute('aria-pressed',String(i === selected));
        b.setAttribute('aria-label','훈련 '+(i+1)+' 그림 · '+t.name);
        const exercise = button('field-exercise',t.name,()=>{choose();open();});
        exercise.setAttribute('aria-label',t.name+' — 훈련 보기');
        row.appendChild(b);
        row.appendChild(exercise);
        if (t.minutes) row.appendChild(make('span','field-duration',t.minutes+'분'));
        picker.appendChild(row);
        return b;
      });
      copy.appendChild(picker);
    }
    if (o.badge) o.badge(copy);
    if (o.stats) copy.appendChild(o.stats);
    foot.appendChild(author);
    if (o.link) {
      const a = make('a','field-link '+o.link.className,o.link.text);
      a.href = o.link.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      foot.appendChild(a);
    }
    foot.appendChild(action);
    copy.appendChild(foot);
    entry.onclick = e => {
      if (!e.target.closest('button,a') && !action.disabled) action.click();
    };
    return entry;
  }

  return {card, join, match, players};
});
