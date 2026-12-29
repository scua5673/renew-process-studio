(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSCommunitySections = api;
})(typeof window !== 'undefined' ? window : null, function() {
  'use strict';

  const groups = {
    library: 'field',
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
    doc.getElementById('csSearch').insertAdjacentHTML('afterend',`
      <nav id="librarySources" aria-label="훈련 출처" hidden>
        <button type="button" data-pr-tab="library">전체</button>
        <button type="button" id="prTabIdeas" data-pr-tab="ideas" aria-pressed="false">프로세스 아이디어</button>
        <button type="button" id="prTabTraining" data-pr-tab="training" aria-pressed="false">프로세스 훈련</button>
        <button type="button" id="prTabFifa" data-pr-tab="fifa" aria-pressed="false">FIFA 훈련</button>
      </nav>
      <div id="libraryFilters" hidden>
        <select aria-label="훈련 시간" id="libTime"><option value="">시간 전체</option><option value="20">20분 이하</option><option value="40">21–40분</option><option value="60">41–60분</option><option value="more">60분 초과</option></select>
        <select aria-label="훈련 구성" id="libFormat"><option value="">구성 전체</option><option value="single">단일 훈련</option><option value="session">전체 세션</option></select>
        <select aria-label="난이도" id="libLevel"><option value="">난이도 전체</option></select>
        <button type="button" id="libReset">초기화</button>
      </div>
      <div id="libraryStatus" role="status" hidden></div>
`);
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
      const library = ['library','ideas','training','fifa'].includes(view);
      for(const id of ['librarySources','libraryFilters'])doc.getElementById(id).hidden=!library;
      doc.getElementById('libraryStatus').hidden=true;
      for (const tab of tabs) {
        const selected = tab.id==='prTabLibrary' ? library : primary.contains(tab) ? tab.dataset.prTab === activeGroup : tab.dataset.prTab === selectedView;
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
    doc.getElementById('librarySources').addEventListener('click', handleTab);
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
