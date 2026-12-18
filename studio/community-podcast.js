/* PROCESS FOOTBALL 팟캐스트. 오디오는 공식 사이트에서 스트리밍한다. */
(function (root) {
  'use strict';

  const source = 'https://processfootball.com/podcast/';
  const episodes = [
    [7, 'john-wooden-coaching', '존 우든 · 부드러움보다 강한 것은 없다', '코칭과 리더십', '23분 18초'],
    [6, 'emery-europa-league-final', '우나이 에메리 · 세비야는 결승에서 어떻게 흐름을 바꿨나', '경기 중 전술 조정', '11분'],
    [5, 'thomas-frank-brentford', '토마스 프랑크 · 브렌트퍼드는 어떻게 팀을 키웠나', '구단 운영과 선수 성장', '15분 54초'],
    [4, 'xavi-barcelona', '차비 · 바르셀로나의 두 시대', '팀 문화와 지도 방식', '15분 21초'],
    [3, 'maresca-inverted-fullbacks', '엔초 마레스카 · 풀백은 왜 중앙으로 들어갈까', '인버티드 풀백', '13분 18초'],
    [2, 'thiago-midfield', '티아고 알칸타라 · 세 감독, 세 가지 미드필더 역할', '미드필더의 역할', '16분 12초'],
    [1, 'fabregas-build-up', '파브레가스의 빌드업, 압박을 끌어들여 전진하는 법', '빌드업', '21분 35초']
  ];
  const seriesTitle = '프로세스 팟캐스트';

  function shareFeedback() {
    return `<div class="podcast-share-status" role="status"></div>
      <input class="podcast-share-link" aria-label="팟캐스트 공유 링크" readonly hidden>`;
  }

  function episodeCard([number, slug, title, topic, duration]) {
    const url = new URL(slug, source).href;
    return `
      <details class="podcast-episode" name="podcast-episodes" data-episode="${number}">
        <summary>
          <span class="podcast-meta">${number}화 · ${topic} · ${duration}</span>
          <strong id="podcastEpisode${number}">${title}</strong>
        </summary>
        <div class="podcast-player">
          <div class="podcast-controls">
            <button class="podcast-play" type="button" aria-controls="podcastAudio${number}">재생</button>
            <audio id="podcastAudio${number}" controls preload="none" aria-labelledby="podcastEpisode${number}" src="${url}.m4a"></audio>
          </div>
          <p class="podcast-error" role="status" hidden>오디오를 불러오지 못했어요. 잠시 후 다시 시도하거나 공식 페이지에서 들어보세요.</p>
          <div class="podcast-actions">
            <button type="button" data-podcast-share="${number}">회차 공유</button>
            <a href="${url}/" target="_blank" rel="noopener noreferrer">글로 읽기 ↗</a>
          </div>
          ${shareFeedback()}
        </div>
      </details>`;
  }

  function create(host) {
    let players = [];
    let mounted = false;

    async function share(button) {
      const value = button.dataset.podcastShare;
      const episode = episodes.find(([number]) => String(number) === value);
      const url = new URL('/studio/app.html', root.location.origin);
      url.searchParams.set('podcast', value);
      const title = episode ? `${seriesTitle} ${episode[0]}화 · ${episode[2]}` : seriesTitle;
      const section = button.closest('.podcast-player, .podcast-heading');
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

    function mount() {
      const requested = Number(new URLSearchParams(root.location.search).get('podcast'));
      host.innerHTML = `
        <header class="podcast-heading">
          <div>
            <h2 id="podcastTitle">${seriesTitle}</h2>
            <p>축구 전술과 코칭을 다루는 오디오 시리즈</p>
          </div>
          <div class="podcast-actions">
            <button type="button" data-podcast-share="all">전체 공유</button>
            <a href="${source}" target="_blank" rel="noopener noreferrer">공식 페이지 ↗</a>
          </div>
          ${shareFeedback()}
        </header>
        <div class="podcast-episodes">${episodes.map(episodeCard).join('')}</div>
        <p class="podcast-credit">Google NotebookLM으로 제작한 AI 오디오입니다.</p>`;

      const cards = [...host.querySelectorAll('.podcast-episode')];
      players = cards.map(card => card.querySelector('audio'));
      cards.forEach((card, i) => {
        const audio = players[i];
        const play = card.querySelector('.podcast-play');
        const error = card.querySelector('.podcast-error');
        play.addEventListener('click', async () => {
          if (!audio.paused) {
            audio.pause();
            return;
          }
          if (audio.error) audio.load();
          try {
            await audio.play();
          } catch (failure) {
            if (failure.name !== 'AbortError') error.hidden = false;
          }
        });
        card.addEventListener('toggle', () => {
          if (!card.open) {
            audio.pause();
            return;
          }
          cards.forEach(other => { if (other !== card) other.open = false; });
        });
        audio.addEventListener('play', () => {
          play.textContent = '일시정지';
          players.forEach(other => { if (other !== audio) other.pause(); });
        });
        audio.addEventListener('pause', () => { play.textContent = '재생'; });
        audio.addEventListener('error', () => {
          error.hidden = false;
          play.textContent = '재생';
        });
        audio.addEventListener('playing', () => { error.hidden = true; });
      });
      const selected = cards.find(card => Number(card.dataset.episode) === requested) || cards[0];
      selected.open = true;
      if (requested && selected !== cards[0]) {
        const showSelected = () => selected.scrollIntoView({ block: 'nearest' });
        if (root.document.readyState === 'complete') showSelected();
        else root.addEventListener('load', showSelected, { once: true });
      }
      host.addEventListener('click', event => {
        const button = event.target.closest('[data-podcast-share]');
        if (button) share(button);
      });
      mounted = true;
    }

    return {
      setVisible(visible) {
        host.hidden = !visible;
        if (visible && !mounted) mount();
        if (!visible) players.forEach(audio => audio.pause());
      }
    };
  }

  root.PSCommunityPodcast = { create };
})(window);
