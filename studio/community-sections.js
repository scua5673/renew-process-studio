(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSCommunitySections = api;
})(typeof window !== 'undefined' ? window : null, function() {
  'use strict';

  const groups = {
    field: 'field', coach: 'field', training: 'field', fifa: 'field',
    read: 'read', proc: 'read', podcast: 'read',
    elmiha: 'elmiha', files: 'files', join: 'join', manager: 'join', profiles: 'join'
  };

  function group(view) {
    return Object.hasOwn(groups, view) ? groups[view] : 'field';
  }

  function route(view) {
    return Object.hasOwn(groups, view) ? view : 'field';
  }

  function initial(search, previous) {
    const params = new URLSearchParams(search);
    if (/^(all|[1-9]\d{0,3})$/.test(params.get('podcast') || '')) return 'podcast';
    if (/^[1-9]\d{0,2}$/.test(params.get('letter') || '')) return 'proc';
    return route(previous === 'column' ? 'files' : previous);
  }

  const trainingTitle = '세 번째 사람으로 압박을 넘긴다';
  const fifaPath = 'elite-sessions/in-possession/duenker-passing-under-pressure.php';

  function mount(options) {
    const doc = options.document;
    const primary = doc.getElementById('prSeg');
    const tabs = [...doc.querySelectorAll('[data-pr-tab]')];
    const secondary = [...doc.querySelectorAll('[data-pr-group]')];
    const source = doc.getElementById('commFieldSource');
    const fieldKinds = doc.getElementById('commFieldKinds');
    const overview = doc.getElementById('commOverview');
    const list = doc.querySelector('.comm-shell');
    const search = doc.getElementById('commSearch');
    const share = doc.getElementById('upBtn');
    const picks = doc.getElementById('commFieldPicks');

    overview.innerHTML = `
      <div data-overview="read" hidden>
        <section class="comm-feature" aria-labelledby="commFeatureTitle">
          <h2 id="commFeatureTitle">압박을 넘는 빌드업</h2>
          <p>세 번째 선수는 언제 패스 길을 만들어 줄까?</p>
          <div class="comm-section-actions">
            <button type="button" class="ps-btn-primary" data-feature="letter">레터 읽기</button>
            <button type="button" class="ps-btn-secondary" data-feature="play">팟캐스트 듣기</button>
            <button type="button" class="ps-btn-secondary" data-feature="training">관련 훈련 →</button>
          </div>
        </section>
        <section class="comm-section-card" aria-labelledby="commEpisodeTitle">
          <div>
            <h2 id="commEpisodeTitle">파브레가스의 빌드업</h2>
            <p>팟캐스트 1화 · 21:35</p>
          </div>
          <div class="comm-section-actions">
            <button type="button" class="ps-btn-secondary" data-feature="article">글로 읽기</button>
            <button type="button" class="ps-btn-secondary" data-feature="share">팟캐스트 공유</button>
          </div>
        </section>
      </div>
      <div class="comm-join" data-overview="join" hidden>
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
      const isOverview = view === 'read' || view === 'join';
      doc.body.classList.toggle('pr-overview', isOverview);
      for (const tab of tabs) {
        const selected = primary.contains(tab) ? tab.dataset.prTab === activeGroup : tab.dataset.prTab === view;
        tab.setAttribute('aria-pressed', String(selected));
      }
      for (const nav of secondary) nav.hidden = nav.dataset.prGroup !== activeGroup;
      share.hidden = activeGroup !== 'field' && !(view === 'elmiha' && ownsNotes);
      share.lastChild.textContent = view === 'elmiha' ? '전술노트 올리기' : '자료 공유하기';
      search.hidden = isOverview || view === 'podcast';
      overview.hidden = !isOverview;
      for (const panel of overview.children) panel.hidden = panel.dataset.overview !== view;
      list.hidden = isOverview || view === 'podcast';
      source.value = activeGroup === 'field' ? view : 'field';
      fieldKinds.hidden = view !== 'field' && view !== 'coach';
      if (view !== 'field') picks.hidden = true;
    }

    function handleTab(event) {
      const button = event.target.closest('[data-pr-tab]');
      if (button) options.navigate(button.dataset.prTab);
    }
    primary.addEventListener('click', handleTab);
    secondary.forEach(panel => panel.addEventListener('click', handleTab));
    source.addEventListener('change', () => options.navigate(source.value));
    overview.addEventListener('click', event => {
      const button = event.target.closest('[data-feature]');
      if (button) options.feature(button.dataset.feature, button);
    });
    picks.addEventListener('click', event => {
      const button = event.target.closest('[data-feature="training"]');
      if (button) options.feature('training', button);
    });

    function renderPicks(view, query, showTraining, fifaEntry) {
      if (view !== 'field' || !showTraining) {
        picks.hidden = true;
        return 0;
      }
      const q = query.trim().toLowerCase();
      const trainingMatches = ('프로세스 훈련 작전판 빌드업 패스 ' + trainingTitle).includes(q);
      const fifaMatches = fifaEntry && ('fifa 훈련 패스 ' + fifaEntry.ko + ' ' + fifaEntry.en).toLowerCase().includes(q);
      picks.hidden = !trainingMatches && !fifaMatches;
      picks.querySelector('button').hidden = !trainingMatches;
      const link = picks.querySelector('a');
      link.hidden = !fifaMatches;
      if (fifaMatches) link.href = fifaEntry.url;
      return Number(trainingMatches) + Number(!!fifaMatches);
    }

    return { setView, renderPicks };
  }

  return { group, route, initial, mount, fifaPath };
});
