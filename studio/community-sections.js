(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSCommunitySections = api;
})(typeof window !== 'undefined' ? window : null, function() {
  'use strict';

  const groups = {
    field: 'field', coach: 'field', ideas: 'field', training: 'field', fifa: 'field',
    read: 'read', proc: 'read', podcast: 'read',
    elmiha: 'elmiha', files: 'files', join: 'join', manager: 'join', profiles: 'join'
  };

  function group(view) {
    return Object.hasOwn(groups, view) ? groups[view] : 'field';
  }

  function route(view) {
    if (view === 'read') return 'podcast';
    return Object.hasOwn(groups, view) ? view : 'field';
  }

  function initial(search, previous) {
    const params = new URLSearchParams(search);
    if (params.get('ideas') === 'clubs') return 'ideas';
    if (/^(all|[1-9]\d{0,3})$/.test(params.get('podcast') || '')) return 'podcast';
    if (/^[1-9]\d{0,2}$/.test(params.get('letter') || '')) return 'proc';
    if (/^(all|rondo|game|PS[0-9]{3,6})$/.test(params.get('club') || '')) return 'training';
    return route(previous === 'column' ? 'files' : previous);
  }

  function mount(options) {
    const doc = options.document;
    const primary = doc.getElementById('prSeg');
    const tabs = [...doc.querySelectorAll('[data-pr-tab]')];
    const secondary = [...doc.querySelectorAll('[data-pr-group]')];
    const fieldKinds = doc.getElementById('commFieldKinds');
    const articleKinds = doc.getElementById('commArticleKinds');
    const overview = doc.getElementById('commOverview');
    const list = doc.querySelector('.comm-shell');
    const search = doc.getElementById('commSearch');
    const share = doc.getElementById('upBtn');
    const header = doc.getElementById('commHeader');
    const fitScrollPadding = () => {
      doc.documentElement.style.setProperty('--comm-scroll-padding', `${header.offsetHeight}px`);
    };
    fitScrollPadding();
    if (doc.defaultView.ResizeObserver) new doc.defaultView.ResizeObserver(fitScrollPadding).observe(header);

    overview.innerHTML = `
      <div class="comm-join">
        <section class="comm-section-card" aria-labelledby="commManagerTitle">
          <div><h2 id="commManagerTitle">내가 감독이라면</h2><p>경기 전에 내 팀의 미팅을 만들어 공유합니다.</p></div>
          <button type="button" class="ps-btn-secondary" data-feature="manager">경기 둘러보기 →</button>
        </section>
        <section class="comm-section-card" aria-labelledby="commProfilesTitle">
          <div><h2 id="commProfilesTitle">선수·코치 찾기</h2><p>팀을 찾는 선수와 자리를 찾는 코치의 프로필</p></div>
          <button type="button" class="ps-btn-secondary" data-feature="profiles">프로필 둘러보기 →</button>
        </section>
      </div>`;

    function setView(view, ownsNotes) {
      const activeGroup = group(view);
      const selectedView = view === 'coach' ? 'field' : view;
      const isOverview = view === 'join';
      doc.body.classList.toggle('pr-overview', isOverview);
      doc.body.classList.toggle('pr-field', activeGroup === 'field');
      for (const tab of tabs) {
        const selected = primary.contains(tab) ? tab.dataset.prTab === activeGroup : tab.dataset.prTab === selectedView;
        tab.setAttribute('aria-pressed', String(selected));
      }
      for (const nav of secondary) nav.hidden = nav.dataset.prGroup !== activeGroup;
      share.hidden = selectedView !== 'field' && !(view === 'ideas' && options.canPublishIdeas()) && !(view === 'elmiha' && ownsNotes);
      share.lastChild.textContent = view === 'elmiha' ? '전술노트 올리기' : view === 'ideas' ? '아이디어 올리기' : '자료 공유하기';
      search.hidden = isOverview || view === 'podcast';
      overview.hidden = !isOverview;
      list.hidden = isOverview || view === 'podcast';
      fieldKinds.hidden = selectedView !== 'field';
      articleKinds.hidden = view !== 'proc';
    }

    function handleTab(event) {
      const button = event.target.closest('[data-pr-tab]');
      if (button) options.navigate(button.dataset.prTab);
    }
    primary.addEventListener('click', handleTab);
    secondary.forEach(panel => panel.addEventListener('click', handleTab));
    overview.addEventListener('click', event => {
      const button = event.target.closest('[data-feature]');
      if (button) options.navigate(button.dataset.feature);
    });
    return { setView };
  }

  return { group, route, initial, mount };
});
