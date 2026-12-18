/* PROCESS FOOTBALL 공식 회차의 글과 음원을 스튜디오에서 이용한다. */
(function (root) {
  'use strict';

  const source = 'https://processfootball.com/podcast/';
  const seriesTitle = '프로세스 팟캐스트';
  const episodes = [
    [7, 'john-wooden-coaching', '존 우든', '부드러움보다 강한 것은 없다', '코칭과 리더십', '23:18'],
    [6, 'emery-europa-league-final', '우나이 에메리', '세비야는 결승에서 어떻게 흐름을 바꿨나', '경기 중 전술 조정', '11:00'],
    [5, 'thomas-frank-brentford', '토마스 프랑크', '브렌트퍼드는 어떻게 팀을 키웠나', '구단 운영과 선수 성장', '15:54'],
    [4, 'xavi-barcelona', '차비', '바르셀로나의 두 시대', '팀 문화와 지도 방식', '15:21'],
    [3, 'maresca-inverted-fullbacks', '엔초 마레스카', '풀백은 왜 중앙으로 들어갈까', '인버티드 풀백', '13:18'],
    [2, 'thiago-midfield', '티아고 알칸타라', '세 감독, 세 가지 미드필더 역할', '미드필더의 역할', '16:12'],
    [1, 'fabregas-build-up', '세스크 파브레가스', '압박을 끌어들여 전진하는 빌드업', '빌드업', '21:35']
  ].map(([number, slug, speaker, title, topic, duration]) => ({
    number, slug, speaker, title, topic, duration, label: `${speaker} · ${title}`,
    url: new URL(slug + '/', source).href
  }));

  const icons = {
    play: '<path d="m8 5 12 7-12 7z"/>',
    pause: '<path d="M9 5v14m6-14v14"/>',
    book: '<path d="M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1v13"/>',
    back: '<path d="M19 12H5m7-7-7 7 7 7"/>',
    share: '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>'
  };
  function icon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  }
  function playbackIcons() {
    return `<span data-icon-play>${icon('play')}</span><span data-icon-pause hidden>${icon('pause')}</span>`;
  }
  function playbackIconState(button, playing) {
    button.querySelector('[data-icon-play]').hidden = playing;
    button.querySelector('[data-icon-pause]').hidden = !playing;
  }
  function time(seconds) {
    const rounded = Math.floor(seconds);
    return Math.floor(rounded / 60) + ':' + String(rounded % 60).padStart(2, '0');
  }
  function shareFeedback() {
    return '<p class="podcast-share-status" role="status"></p><input class="podcast-share-link" aria-label="팟캐스트 공유 링크" readonly hidden>';
  }
  function row(episode) {
    return `<li class="podcast-episode" data-episode="${episode.number}">
      <button type="button" class="podcast-row-title" data-select="${episode.number}">
        <strong>${episode.label}</strong><span>${episode.number}화 · ${episode.duration}</span>
      </button>
      <button type="button" class="podcast-row-play" data-row-play="${episode.number}" aria-label="${episode.number}화 재생">${playbackIcons()}</button>
    </li>`;
  }

  function create(host) {
    const players = new Map();
    const failed = new Set();
    const shellFrame = root.frameElement?.id === 'fComm' ? root.frameElement : null;
    const shell = shellFrame ? root.parent : root;
    const select = selector => host.querySelector(selector);
    let ui;
    let selected;
    let active;
    let mini;
    let readings;
    let openArticle;
    let allEpisodes = false;

    function mount() {
      host.innerHTML = `
        <div class="podcast-list">
          <header class="podcast-heading">
            <h2 id="podcastTitle"><span>팟캐스트</span></h2>
            <button class="podcast-icon" type="button" data-share-toggle aria-label="팟캐스트 공유" aria-expanded="false" aria-controls="podcastShare">${icon('share')}</button>
          </header>
          <div class="podcast-share" id="podcastShare" hidden>
            <div class="podcast-actions">
              <button type="button" data-podcast-share="all">전체 공유</button>
              <button type="button" data-podcast-share="episode">회차 공유</button>
              <a href="${source}" target="_blank" rel="noopener noreferrer">공식 페이지 ↗</a>
            </div>
            ${shareFeedback()}
          </div>
          <section class="podcast-feature" aria-labelledby="podcastFeaturedTitle">
            <div class="podcast-wave" aria-hidden="true">${[21,37,54,36,56,80,94,66,42].map(height => `<span style="--level:${height}%"></span>`).join('')}</div>
            <div class="podcast-feature-meta"><span class="podcast-badge" data-feature-status></span><span data-feature-meta></span></div>
            <h3 id="podcastFeaturedTitle"><span data-feature-speaker></span><span data-feature-title></span></h3>
            <div class="podcast-actions">
              <button type="button" class="podcast-play" data-feature-play>${playbackIcons()}<span data-play-text>재생</span></button>
              <button type="button" data-podcast-read aria-controls="podcastReader">${icon('book')}글로 읽기</button>
            </div>
            <div class="podcast-seek" hidden>
              <div><span data-seek-time></span><span data-seek-duration></span></div>
              <input type="range" min="0" max="1" value="0" step="1" aria-label="재생 위치">
            </div>
            <p class="podcast-error" role="status" hidden>오디오를 불러오지 못했어요. 잠시 후 다시 시도하거나 공식 페이지에서 들어보세요.</p>
          </section>
          <header class="podcast-collection"><h3 id="podcastEpisodesTitle">회차 목록</h3><span>최신순</span></header>
          <ol class="podcast-episodes" id="podcastEpisodes" aria-labelledby="podcastEpisodesTitle" reversed>${episodes.map(row).join('')}</ol>
          <button type="button" class="podcast-more" data-episodes-expand aria-expanded="false" aria-controls="podcastEpisodes">회차 더 보기</button>
          <p class="podcast-credit">Google NotebookLM으로 제작한 AI 오디오입니다.</p>
        </div>
        <section class="podcast-reader" id="podcastReader" aria-labelledby="podcastReadTitle" hidden>
          <header class="podcast-reader-nav">
            <button type="button" data-podcast-read-close>${icon('back')}팟캐스트</button>
            <button class="podcast-icon" type="button" data-podcast-share="episode" aria-label="회차 공유">${icon('share')}</button>
          </header>
          ${shareFeedback()}
          <article class="podcast-article">
            <p data-article-meta></p>
            <h3 id="podcastReadTitle" lang="ko" translate="no"><span data-article-title></span></h3>
            <p class="podcast-read-status" role="status"></p>
            <div class="podcast-read-body" lang="ko" translate="no"></div>
            <a data-article-link target="_blank" rel="noopener noreferrer">공식 글 보기 ↗</a>
          </article>
        </section>
        <div hidden>${episodes.map(episode => `<audio preload="none" data-audio-episode="${episode.number}" src="${new URL(episode.slug + '.m4a', source).href}"></audio>`).join('')}</div>`;

      ui = {
        list: select('.podcast-list'), reader: select('.podcast-reader'), rows: [...host.querySelectorAll('.podcast-episode')],
        feature: select('.podcast-feature'), play: select('[data-feature-play]'), read: select('[data-podcast-read]'),
        expand: select('[data-episodes-expand]'), error: select('.podcast-error'),
        seek: select('.podcast-seek'), range: select('.podcast-seek input'),
        share: select('.podcast-share'), shareToggle: select('[data-share-toggle]')
      };
      episodes.forEach(episode => {
        const audio = select(`[data-audio-episode="${episode.number}"]`);
        players.set(episode, audio);
        audio.addEventListener('play', () => {
          active = episode;
          players.forEach(other => { if (other !== audio) other.pause(); });
          refreshPlayback();
        });
        audio.addEventListener('pause', refreshPlayback);
        audio.addEventListener('playing', () => {
          failed.delete(episode);
          refreshPlayback();
        });
        audio.addEventListener('error', () => {
          failed.add(episode);
          refreshPlayback();
        });
        audio.addEventListener('ended', () => {
          if (active === episode) active = null;
          refreshPlayback();
        });
        ['timeupdate', 'durationchange'].forEach(event => audio.addEventListener(event, updateProgress));
      });
      ui.range.addEventListener('input', () => {
        const audio = players.get(selected);
        if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = Math.min(audio.duration, Number(ui.range.value));
      });
      const requested = Number(new URLSearchParams(root.location.search).get('podcast'));
      selectEpisode(episodes.find(episode => episode.number === requested) || episodes[0]);

      host.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        const data = button.dataset;
        if (data.select || data.rowPlay) {
          const episode = episodes.find(item => item.number === Number(data.select || data.rowPlay));
          selectEpisode(episode);
          if (data.rowPlay) togglePlayback(episode);
          ui.play.focus({ preventScroll: true });
          ui.feature.scrollIntoView({ block: 'nearest' });
        } else if (button === ui.play) {
          togglePlayback(selected);
        } else if (button === ui.read) {
          showReader();
        } else if (button.hasAttribute('data-podcast-read-close')) {
          showList();
          ui.read.focus({ preventScroll: true });
        } else if (button === ui.expand) {
          allEpisodes = !allEpisodes;
          renderRows();
          if (!allEpisodes) ui.expand.scrollIntoView({ block: 'nearest' });
        } else if (button === ui.shareToggle) {
          ui.share.hidden = !ui.share.hidden;
          ui.shareToggle.setAttribute('aria-expanded', String(!ui.share.hidden));
        } else if (data.podcastShare) {
          share(button);
        }
      });
    }

    function renderRows() {
      const others = ui.rows.filter(row => Number(row.dataset.episode) !== selected.number);
      const visible = allEpisodes ? others : others.slice(0, 3);
      ui.rows.forEach(row => { row.hidden = !visible.includes(row); });
      ui.expand.textContent = allEpisodes ? '목록 접기' : '회차 더 보기';
      ui.expand.setAttribute('aria-expanded', String(allEpisodes));
    }

    function selectEpisode(episode) {
      selected = episode;
      select('[data-feature-meta]').textContent = `${episode.number}화 · ${episode.topic} · ${episode.duration}`;
      select('[data-feature-speaker]').textContent = episode.speaker;
      select('[data-feature-title]').textContent = episode.title;
      const status = ui.share.querySelector('.podcast-share-status');
      status.textContent = '';
      ui.share.querySelector('.podcast-share-link').hidden = true;
      renderRows();
      refreshPlayback();
    }

    async function togglePlayback(episode) {
      const audio = players.get(episode);
      if (!audio.paused) {
        audio.pause();
        return;
      }
      if (audio.error) audio.load();
      try {
        await audio.play();
      } catch (error) {
        if (error.name === 'AbortError') return;
        failed.add(episode);
        refreshPlayback();
      }
    }

    function refreshPlayback() {
      if (!selected) return;
      const audio = players.get(selected);
      playbackIconState(ui.play, !audio.paused);
      select('[data-play-text]').textContent = !audio.paused ? '일시정지' : audio.currentTime > 0 && !audio.ended ? '이어 듣기' : '재생';
      const status = select('[data-feature-status]');
      status.textContent = !audio.paused ? '재생 중' : selected === episodes[0] ? '최신 회차' : '';
      status.hidden = !status.textContent;
      ui.error.hidden = !failed.has(selected);
      ui.rows.forEach(row => {
        const button = row.querySelector('[data-row-play]');
        const playing = active?.number === Number(row.dataset.episode) && !players.get(active).paused;
        playbackIconState(button, playing);
        button.setAttribute('aria-label', playing ? `${row.dataset.episode}화 일시정지` : `${row.dataset.episode}화 재생`);
      });
      updateMini();
      updateProgress();
    }

    function updateProgress() {
      if (!selected) return;
      const audio = players.get(selected);
      const hasDuration = Number.isFinite(audio.duration) && audio.duration > 0;
      ui.seek.hidden = !hasDuration;
      if (hasDuration) {
        ui.range.max = String(audio.duration);
        ui.range.value = String(audio.currentTime);
        select('[data-seek-time]').textContent = time(audio.currentTime);
        select('[data-seek-duration]').textContent = time(audio.duration);
        ui.range.setAttribute('aria-valuetext', time(audio.currentTime));
      }
      if (!mini || !active || mini.hidden) return;
      const current = players.get(active);
      const progress = Number.isFinite(current.duration) && current.duration > 0 ?
        Math.min(100, Math.round(100 * current.currentTime / current.duration)) : 0;
      mini.querySelector('[data-mini-time]').textContent = time(current.currentTime);
      const track = mini.querySelector('.podcast-mini-track');
      track.setAttribute('aria-valuenow', String(progress));
      track.firstElementChild.style.width = progress + '%';
    }

    function updateMini() {
      const featureVisible = active && !host.hidden && ui.reader.hidden && active === selected &&
        (!shellFrame || shell.document.body.dataset.psApp === 'community');
      if (!active || featureVisible) {
        if (mini) mini.hidden = true;
        return;
      }
      if (!mini) mountMini();
      mini.hidden = false;
      const paused = players.get(active).paused;
      const title = mini.querySelector('[data-mini-title]');
      title.textContent = `${active.number}화 · ${active.label}`;
      title.title = title.textContent;
      mini.querySelector('[data-mini-status]').textContent = paused ? '일시정지' : '재생 중';
      const button = mini.querySelector('[data-mini-play]');
      button.setAttribute('aria-label', paused ? '재생' : '일시정지');
      playbackIconState(button, !paused);
      updateProgress();
    }

    function mountMini() {
      const doc = shell.document;
      mini = doc.createElement('aside');
      mini.className = 'podcast-mini';
      mini.setAttribute('aria-label', '팟캐스트 미니 플레이어');
      mini.innerHTML = `<button class="podcast-mini-title" type="button" data-mini-open>
          <span class="podcast-mini-meta"><span data-mini-status></span> · <span data-mini-time></span></span><strong data-mini-title></strong>
        </button>
        <button class="podcast-icon" type="button" data-mini-play>${playbackIcons()}</button>
        <button class="podcast-icon podcast-mini-close" type="button" aria-label="재생 종료" data-mini-close>${icon('close')}</button>
        <div class="podcast-mini-track" role="progressbar" aria-label="팟캐스트 재생 진행률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>`;
      (shellFrame?.parentElement || doc.body).append(mini);
      mini.querySelector('[data-mini-play]').addEventListener('click', () => { if (active) togglePlayback(active); });
      mini.querySelector('[data-mini-close]').addEventListener('click', () => {
        if (!active) return;
        const audio = players.get(active);
        active = null;
        audio.pause();
        refreshPlayback();
      });
      mini.querySelector('[data-mini-open]').addEventListener('click', () => {
        if (!active) return;
        if (shellFrame) shell.__psShowApp('community');
        root.document.getElementById('prTabPodcast').click();
        selectEpisode(active);
        showList();
        ui.play.focus({ preventScroll: true });
      });
      if (shellFrame) {
        const observer = new shell.MutationObserver(updateMini);
        observer.observe(doc.body, { attributes: true, attributeFilter: ['data-ps-app'] });
        root.addEventListener('pagehide', event => {
          if (event.persisted) return;
          observer.disconnect();
          mini.remove();
        });
      }
    }

    function readCatalog() {
      if (!readings) {
        readings = root.fetch('podcast/readings.json').then(response => {
          if (!response.ok) throw new Error('Podcast readings unavailable');
          return response.json();
        }).catch(error => {
          readings = null;
          throw error;
        });
      }
      return readings;
    }

    async function showReader() {
      const episode = selected;
      openArticle = episode;
      ui.list.hidden = true;
      ui.reader.hidden = false;
      select('[data-article-meta]').textContent = `${episode.number}화 · ${episode.topic}`;
      select('[data-article-link]').href = episode.url;
      select('[data-article-title]').textContent = episode.label;
      const content = select('.podcast-read-body');
      const status = select('.podcast-read-status');
      content.replaceChildren();
      status.textContent = '글을 불러오는 중이에요.';
      ui.reader.querySelector('.podcast-share-status').textContent = '';
      ui.reader.querySelector('.podcast-share-link').hidden = true;
      ui.reader.querySelector('[data-podcast-read-close]').focus({ preventScroll: true });
      root.scrollTo(0, 0);
      updateMini();
      try {
        const article = (await readCatalog())[episode.slug];
        if (openArticle !== episode) return;
        select('[data-article-title]').textContent = article.title;
        // The catalog contains the checked-in article markup from the official site.
        content.innerHTML = article.body + `<div class="podcast-attribution">${article.attribution}</div>`;
        status.textContent = '';
      } catch (_) {
        if (openArticle === episode) status.textContent = '글을 불러오지 못했어요. 공식 글을 열거나 다시 시도해 주세요.';
      }
    }

    function showList() {
      openArticle = null;
      ui.reader.hidden = true;
      ui.list.hidden = false;
      root.scrollTo(0, 0);
      updateMini();
    }

    async function share(button) {
      const episode = button.dataset.podcastShare === 'episode' ? selected : null;
      const url = new URL('/studio/app.html', root.location.origin);
      url.searchParams.set('podcast', episode ? String(episode.number) : 'all');
      const title = episode ? `${seriesTitle} ${episode.number}화 · ${episode.label}` : seriesTitle;
      const section = button.closest('.podcast-share, .podcast-reader');
      const status = section.querySelector('.podcast-share-status');
      const input = section.querySelector('.podcast-share-link');
      status.textContent = '';
      input.hidden = true;
      if (root.navigator.share) {
        try {
          await root.navigator.share({ title, url: url.href });
          return;
        } catch (error) {
          if (error.name === 'AbortError') return;
        }
      }
      try {
        await root.navigator.clipboard.writeText(url.href);
        status.textContent = '공유 링크를 복사했어요.';
      } catch (_) {
        status.textContent = '아래 링크를 복사해서 공유하세요.';
        input.value = url.href;
        input.hidden = false;
        input.focus();
        input.select();
      }
    }

    return {
      setVisible(visible) {
        host.hidden = !visible;
        if (visible && !ui) mount();
        updateMini();
      },
      openEpisode(number, action) {
        if (!ui) return;
        const episode = episodes.find(item => item.number === number);
        if (!episode) return;
        selectEpisode(episode);
        if (action === 'article') {
          showReader();
          return;
        }
        showList();
        if (action === 'share') {
          ui.share.hidden = false;
          ui.shareToggle.setAttribute('aria-expanded', 'true');
          ui.share.querySelector('[data-podcast-share="episode"]').focus({ preventScroll: true });
        } else if (action === 'play') {
          if (players.get(episode).paused) togglePlayback(episode);
          ui.play.focus({ preventScroll: true });
        }
      }
    };
  }

  root.PSCommunityPodcast = { create };
})(window);
