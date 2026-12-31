/* PROCESS FOOTBALL 공식 회차의 글과 음원을 스튜디오에서 이용한다. */
(function (root) {
  'use strict';

  const source = 'https://processfootball.com/podcast/';
  const seriesTitle = '프로세스 팟캐스트';
  const archive = [
    [7, 'john-wooden-coaching', '존 우든', '부드러움보다 강한 것은 없다', '코칭과 리더십', '23:18'],
    [6, 'emery-europa-league-final', '우나이 에메리', '세비야는 결승에서 어떻게 흐름을 바꿨나', '경기 중 전술 조정', '11:00'],
    [5, 'thomas-frank-brentford', '토마스 프랑크', '브렌트퍼드는 어떻게 팀을 키웠나', '구단 운영과 선수 성장', '15:54'],
    [4, 'xavi-barcelona', '차비', '바르셀로나의 두 시대', '팀 문화와 지도 방식', '15:21'],
    [3, 'maresca-inverted-fullbacks', '엔초 마레스카', '풀백은 왜 중앙으로 들어갈까', '인버티드 풀백', '13:18'],
    [2, 'thiago-midfield', '티아고 알칸타라', '세 감독, 세 가지 미드필더 역할', '미드필더의 역할', '16:12'],
    [1, 'fabregas-build-up', '세스크 파브레가스', '압박을 끌어들여 전진하는 빌드업', '빌드업', '21:35']
  ].map(([number, slug, speaker, title, topic, duration]) => ({
    number, slug, speaker, title, topic, duration, label: `${speaker} · ${title}`,
    hasAudio:true, url: new URL(slug + '/', source).href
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
    const item=document.createElement('li');
    item.className='podcast-episode';
    item.dataset.episode=episode.number;
    item.innerHTML='<button type="button" class="podcast-row-title" data-select><strong></strong><span></span></button>';
    item.firstChild.dataset.select=episode.number;
    item.querySelector('strong').textContent=episode.label;
    item.querySelector('span').textContent=meta(episode);
    if (episode.hasAudio) {
      const play=document.createElement('button');
      play.type='button';
      play.className='podcast-row-play';
      play.dataset.rowPlay=episode.number;
      play.innerHTML=playbackIcons();
      item.append(play);
    }
    return item;
  }
  function meta(post) {
    return [post.hidden ? '숨김' : '', post.number+'화', post.topic,
      post.minutes ? '읽기 약 '+post.minutes+'분' : '', post.duration].filter(Boolean).join(' · ');
  }
  function create(host, api) {
    let episodes=[], admin=false, epoch=0, who='', requestPlay=0, lastFetch=0;
    const publishing=root.PSCommunityPublishing;
    const board=publishing.create({...api,refresh:(number,notice,removed)=>{
      if(removed) {
        lastFetch=0;
        select('.reading-search').value='';
        populate(episodes.filter(p=>p.number!==removed),selected?.number===removed?0:selected?.number,false);
        root.communitySplit.list();
      }
      load(number,true,notice);
    }});
    const incoming=Number(new URLSearchParams(root.location.search).get('podcast'));
    let initial=true;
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
    let inView = true;

    function positionKey(post) {
      return (board.account()||'guest')+':'+post.number+':'+(post.revision||0);
    }
    function position(post) {
      try {
        const value=Number(localStorage.getItem('ps_reading_position_v1:'+positionKey(post)));
        return Number.isFinite(value) && value>0 ? value : 0;
      } catch (_) {return 0;}
    }
    function remember(post,audio) {
      if(!audio || who!==board.account() || !players.has(post) || !Number.isFinite(audio.duration))return;
      const value=audio.ended || audio.duration-audio.currentTime<2 ? 0 : Math.floor(audio.currentTime);
      if(value===audio.lastPosition || (!audio.currentTime && !audio.ended))return;
      try {
        localStorage.setItem('ps_reading_position_v1:'+positionKey(post),String(value));
        audio.lastPosition=value;
      } catch (_) {audio.lastPosition=null;}
    }
    root.addEventListener('pagehide',()=>{if(active)remember(active,players.get(active));});
    function mount() {
      host.innerHTML = `
        <div class="podcast-list">
          <header class="podcast-heading">
            <h2 id="podcastTitle"><span>읽고 듣기</span></h2>
            <button type="button" class="ps-btn-primary" data-write hidden>글쓰기</button>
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
            <p class="podcast-error" role="status" hidden>오디오를 불러오지 못했어요. 잠시 후 다시 재생해 주세요.</p>
          </section>
          <input class="reading-search" type="search" aria-label="글 검색" placeholder="제목·인물·주제 검색">
          <header class="podcast-collection"><h3 id="podcastEpisodesTitle">회차 목록</h3><span>최신순</span><button type="button" data-trash hidden>휴지통</button></header>
          <p class="reading-status" role="status"></p>
          <ol class="podcast-episodes" id="podcastEpisodes" aria-labelledby="podcastEpisodesTitle" reversed></ol>
          <p class="podcast-credit">기존 1~7화 오디오는 Google NotebookLM으로 제작했습니다.</p>
        </div>
        <section class="podcast-reader" id="podcastReader" aria-labelledby="podcastReadTitle">
          <article class="podcast-article">
            <div class="reading-links">
              <a data-original target="_blank" rel="noopener noreferrer" hidden>원본 보기 ↗</a>
              <button data-edit type="button" hidden>수정</button>
              <button data-visibility type="button" hidden>숨기기</button>
              <button data-delete type="button" hidden>삭제</button>
            </div>
            <h3 id="podcastReadTitle" lang="ko" translate="no"><span data-article-title></span></h3>
            <p class="podcast-read-status" role="status"></p>
            <div class="podcast-read-body" lang="ko" translate="no"></div>
            <div class="podcast-film"></div><a data-article-link target="_blank" rel="noopener noreferrer">공식 글 보기 ↗</a>
          </article>
        </section>
        <div hidden data-players></div>`;

      ui = {
        list: select('.podcast-list'), reader: select('.podcast-reader'), rows: [...host.querySelectorAll('.podcast-episode')],
        feature: select('.podcast-feature'), play: select('[data-feature-play]'), read: select('[data-podcast-read]'),
        error: select('.podcast-error'),
        seek: select('.podcast-seek'), range: select('.podcast-seek input'),
        share: select('.podcast-share'), shareToggle: select('[data-share-toggle]')
      };
      ui.reader.prepend(ui.feature);
      ui.feature.append(ui.share);
      ui.feature.prepend(ui.shareToggle);
      if(root.IntersectionObserver)new root.IntersectionObserver(entries=>{
        inView=entries[0].isIntersecting;
        updateMini();
      }).observe(ui.feature);
      select('.reading-search').addEventListener('input', filter);
      function bindPlayer(episode) {
        if (!episode.hasAudio || players.has(episode)) return;
        const audio = document.createElement('audio');
        audio.preload='none';
        audio.dataset.audioEpisode=episode.number;
        if (!episode.audio_path) audio.src=new URL(episode.slug+'.m4a',source).href;
        select('[data-players]').append(audio);
        players.set(episode, audio);
        audio.addEventListener('play', () => {
          active = episode;
          players.forEach(other => { if (other !== audio) other.pause(); });
          refreshPlayback();
        });
        audio.addEventListener('pause',()=>{remember(episode,audio);refreshPlayback();});
        audio.addEventListener('timeupdate',()=>{
          if(!audio.paused && Math.floor(audio.currentTime)%5===0)remember(episode,audio);
        });
        audio.addEventListener('playing', () => {
          failed.delete(episode);
          refreshPlayback();
        });
        audio.addEventListener('error', () => {
          failed.add(episode);
          refreshPlayback();
        });
        audio.addEventListener('ended', () => {
          remember(episode,audio);
          if (active === episode) active = null;
          refreshPlayback();
        });
        ['timeupdate', 'durationchange'].forEach(event => audio.addEventListener(event, updateProgress));
      }
      ui.bindPlayer=bindPlayer;
      ui.range.addEventListener('input', () => {
        const audio = players.get(selected);
        if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = Math.min(audio.duration, Number(ui.range.value));
      });
      host.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        const data = button.dataset;
        if (admin && data.write!==undefined) {board.open();return;}
        if (admin && data.trash!==undefined) {board.trash();return;}
        if (admin && selected && data.delete!==undefined) {board.trash(selected);return;}
        if (admin && data.edit!==undefined) {edit(selected);return;}
        if (admin && data.visibility!==undefined) {board.visibility(selected);return;}
        if (data.select || data.rowPlay) {
          const episode = episodes.find(item => item.number === Number(data.select || data.rowPlay));
          selectEpisode(episode);
          if (data.rowPlay) togglePlayback(episode);
          (episode.hasAudio ? ui.play : ui.read).focus({ preventScroll: true });
          ui.reader.scrollTop=0;
        } else if (button === ui.play) {
          togglePlayback(selected);
        } else if (button === ui.read) {
          if (!select('.podcast-read-body').childElementCount) showReader();
          select('.podcast-article').scrollIntoView({block:'start'});
        } else if (button === ui.shareToggle) {
          ui.share.hidden = !ui.share.hidden;
          ui.shareToggle.setAttribute('aria-expanded', String(!ui.share.hidden));
        } else if (data.podcastShare) {
          share(button);
        }
      });
    }

    function filter() {
      const q=select('.reading-search').value.trim().toLowerCase();
      ui.rows.forEach((item,i)=>{item.hidden=!((episodes[i].label+' '+episodes[i].topic).toLowerCase().includes(q));});
      select('.reading-status').textContent=ui.rows.some(item=>!item.hidden) ? '' : '표시할 글이 없습니다.';
      if(ui.rows.length) root.communitySplit.select(ui.rows.find(r=>!r.hidden && Number(r.dataset.episode)===selected?.number),false);
    }

    function normalize(post) {
      const old = archive.find(p=>p.number===post.number);
      const existing=episodes.find(p=>p.number===post.number && p.revision===post.revision);
      if (existing) return existing;
      return {...old,...post, label:[post.speaker,post.title].filter(Boolean).join(' · '),
        hasAudio:!!(post.audio_path || old),duration:post.seconds ? time(post.seconds) : old?.duration};
    }

    function populate(list, number, open) {
      for (const [post,audio] of players) {
        if (list.includes(post)) continue;
        if (active===post) active=null;
        failed.delete(post);
        players.delete(post);
        audio.pause();
        audio.removeAttribute('src');
        audio.remove();
      }
      episodes=list;
      api.onCatalog?.(list.filter(post=>!post.hidden).map(({number,label,hasAudio,duration,minutes,written,slug})=>({number,label,hasAudio,duration,minutes,readable:!!(written||slug)})));
      ui.rows=list.map(row);
      select('#podcastEpisodes').replaceChildren(...ui.rows);
      select('[data-write]').hidden=select('[data-trash]').hidden=!admin;
      ui.feature.hidden=!list.length;
      select('.podcast-article').hidden=!list.length;
      list.forEach(ui.bindPlayer);
      const target=list.find(post=>post.number===number);
      const next=target || list.find(post=>!post.hidden) || list[0];
      if(next) selectEpisode(next,open && !!target);
      else {
        selected=null; openArticle=null;
        select('.podcast-read-body').replaceChildren();
        select('.podcast-film').replaceChildren();
        root.communitySplit.select(null,false); updateMini();
      }
      filter();
      if(number && !target) select('.reading-status').textContent='요청한 글은 현재 공개되지 않았어요.';
    }

    async function load(number, saved=false, notice='') {
      const ticket=++epoch;
      const id=who=board.account();
      const previous=selected;
      if(saved) select('.reading-search').value='';
      if(!episodes.length) select('.reading-status').textContent='글을 불러오는 중이에요.';
      try {
        const data=await board.feed();
        if(epoch!==ticket || id!==board.account() || host.hidden) return;
        admin=!!id && data.admin===true;
        lastFetch=Date.now();
        const list=data.posts.filter(p=>Number.isInteger(p.number) && p.number>0 && (admin || !p.hidden)).map(normalize);
        if(!saved && !initial && episodes.length===list.length && list.every((p,i)=>episodes[i]===p) && select('[data-write]').hidden===!admin) return;
        const desired=saved ? number : selected!==previous ? selected?.number : initial ? incoming : selected?.number;
        populate(list,desired,!!desired && (saved || initial));
        initial=false;
        if(saved) select('.reading-status').textContent=notice || (number ? '저장했어요.' : '글을 숨겼어요.');
      } catch (_) {
        if(epoch!==ticket || host.hidden) return;
        if(!episodes.length && initial) populate(archive,number || incoming,!!incoming);
        select('.reading-status').textContent=saved ? '저장했어요. 목록을 새로고침해 주세요.' : '최신 목록을 불러오지 못했어요.';
      }
    }

    function authChanged() {
      if(!ui || board.account()===who) return;
      ++epoch;
      requestPlay++;
      if(active)remember(active,players.get(active));
      who=board.account();
      for(const audio of players.values()){
        audio.pause();
        if(audio.readyState)audio.currentTime=0;
        audio.lastPosition=null;
        audio.resumeChecked=false;
      }
      active=null;
      updateMini();
      bodies=new WeakMap();
      board.close();
      admin=false;
      lastFetch=0;
      select('[data-write]').hidden=select('[data-trash]').hidden=true;
      select('[data-edit]').hidden=select('[data-visibility]').hidden=select('[data-delete]').hidden=true;
      if(episodes.some(p=>p.hidden)) {
        openArticle=null;
        select('.podcast-read-body').replaceChildren();
        select('[data-article-title]').textContent='';
        select('.podcast-film').replaceChildren();
        populate(episodes.filter(p=>!p.hidden),0,false);
      }
      if(!host.hidden) load();
    }

    async function edit(post) {
      const ticket=epoch;
      try {
        let text;
        if(post.written) text=await board.article(post);
        else {
          const article=(await readCatalog())[post.slug];
          const tmp=document.createElement('div');
          tmp.innerHTML=article.body;
          text=Array.from(tmp.children,block=>(block.matches('h4') ? '## ' : '')+block.textContent.trim()).join('\n\n');
        }
        if(ticket===epoch && admin && post===selected) board.open(post,text);
      } catch(_) { alert('글을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'); }
    }

    function selectEpisode(episode,open=true) {
      if(selected!==episode) requestPlay++;
      const row = ui.rows.find(r=>Number(r.dataset.episode)===episode.number);
      root.communitySplit.select(row,open);
      ui.reader.scrollTop=0;
      ui.share.hidden=true;
      ui.shareToggle.setAttribute('aria-expanded','false');
      selected = episode;
      ui.play.hidden=!episode.hasAudio;
      ui.shareToggle.hidden=!!episode.hidden;
      select('[data-edit]').hidden=select('[data-visibility]').hidden=select('[data-delete]').hidden=!admin;
      select('[data-visibility]').textContent=episode.hidden ? '다시 공개' : '숨기기';
      select('[data-feature-meta]').textContent = meta(episode);
      select('[data-feature-speaker]').textContent = episode.speaker;
      select('[data-feature-title]').textContent = episode.title;
      const status = ui.share.querySelector('.podcast-share-status');
      status.textContent = '';
      ui.share.querySelector('.podcast-share-link').hidden = true;
      showReader();
      refreshPlayback();
    }

    async function togglePlayback(episode) {
      const audio = players.get(episode);
      if (!audio) return;
      const intent=++requestPlay;
      if (!audio.paused) {
        audio.pause();
        return;
      }
      if (audio.error && !episode.audio_path) audio.load();
      try {
        if(episode.audio_path && (!audio.hasAttribute('src') || audio.error || Date.now()>audio.validUntil)) {
          const position=audio.currentTime;
          const src=await board.audioUrl(episode.audio_path);
          if(intent!==requestPlay || !players.has(episode)) return;
          audio.src=src;
          audio.validUntil=Date.now()+3500000;
          if(position) audio.currentTime=position;
        }
        if(!audio.resumeChecked && !audio.currentTime){
          const saved=position(episode);
          if(saved>0){
            const restore=()=>{
              if(players.get(episode)===audio && saved<audio.duration-1 && position(episode)===saved)audio.currentTime=saved;
            };
            if(audio.readyState>=1)restore();
            else audio.addEventListener('loadedmetadata',restore,{once:true});
          }
        }
        await audio.play();
        audio.resumeChecked=true;
      } catch (error) {
        if (error.name === 'AbortError') return;
        failed.add(episode);
        refreshPlayback();
      }
    }

    function refreshPlayback() {
      if (!selected) return;
      const audio = players.get(selected);
      const playing=!!audio && !audio.paused;
      playbackIconState(ui.play,playing);
      select('[data-play-text]').textContent = playing ? '일시정지' : audio?.currentTime > 0 && !audio.ended ? '이어 듣기' : '재생';
      const status = select('[data-feature-status]');
      status.textContent = selected.hidden ? '숨김' : playing ? '재생 중' : selected===episodes.find(p=>!p.hidden) ? '최신 회차' : '';
      status.hidden = !status.textContent;
      ui.error.hidden = !failed.has(selected);
      ui.rows.forEach(row => {
        const button = row.querySelector('[data-row-play]');
        if(!button) return;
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
      const hasDuration = !!audio && Number.isFinite(audio.duration) && audio.duration > 0;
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
      const featureVisible = active && !host.hidden && inView && active === selected &&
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

    // Coalesce duplicate reads of the same revision while the catalog is current.
    let bodies=new WeakMap();
    function episodeText(episode){
      if(episode.hidden)return board.article(episode);
      const prior=bodies.get(episode);
      if(prior && prior.account===who && Date.now()-prior.time<30000)return prior.request;
      const request=board.article(episode);
      bodies.set(episode,{account:who,time:Date.now(),request});
      request.catch(()=>{if(bodies.get(episode)?.request===request)bodies.delete(episode);});
      return request;
    }
    async function showReader() {
      const episode = selected;
      openArticle = episode;
      const film=select('.podcast-film');
      film.replaceChildren();
      const official=select('[data-article-link]');
      official.hidden=!episode.url;
      if(episode.url) official.href=episode.url;
      else official.removeAttribute('href');
      const original=select('[data-original]');
      original.hidden=true;
      original.removeAttribute('href');
      select('[data-article-title]').textContent = episode.label;
      const content = select('.podcast-read-body');
      const status = select('.podcast-read-status');
      content.replaceChildren();
      status.textContent = '글을 불러오는 중이에요.';
      updateMini();
      try {
        const article = episode.written ? {text:await episodeText(episode)} : (await readCatalog())[episode.slug];
        if (openArticle !== episode || host.hidden) return;
        if(episode.written) publishing.renderText(content,article.text);
        else {
          // HTML is confined to the reviewed, bundled archive. Database content uses text nodes.
          content.innerHTML = article.body + `<div class="podcast-attribution">${article.attribution}</div>`;
        }
        const link=publishing.sourceUrl(episode.source_url || content.querySelector('.podcast-attribution a[href]')?.href);
        if(link) {
          original.href=link;
          original.hidden=false;
          if(root.PSCommunityYouTube.videoId(link)) {
            const expand=document.createElement('details');
            const summary=document.createElement('summary');
            summary.textContent='원본 영상 펼치기';
            expand.append(summary);
            expand.ontoggle=()=>{
              if(expand.open && !expand.querySelector('iframe')) root.PSCommunitySplit.youtube(expand,link);
              if(!expand.open) expand.replaceChildren(summary);
            };
            film.append(expand);
          }
        }
        status.textContent = '';
      } catch (_) {
        if (openArticle === episode) status.textContent = '글을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
      }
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
      authChanged,
      setVisible(visible) {
        host.hidden = !visible;
        if (visible) {
          if(!ui) {
            mount();
            ui.feature.hidden=true;
            select('.podcast-article').hidden=true;
          }
          if(selected && (!selected.hidden || (admin && who===board.account()))) selectEpisode(selected,false);
          if(who!==board.account()) authChanged();
          else if(!episodes.length || Date.now()-lastFetch>30000) load();
        } else if (ui) {
          epoch++;
          openArticle=null;
          select('.podcast-film').replaceChildren();
        }
        updateMini();
      },
      currentNumber(){return selected?.number||0;},
      resumeTime(number){
        const post=episodes.find(item=>item.number===number&&!item.hidden);
        if(!post)return '';
        const audio=players.get(post);
        const seconds=audio?.ended?0:Math.floor(audio?.currentTime||position(post));
        return seconds>0?time(seconds):'';
      },
      refreshMini:updateMini,
      openPublished(number,play) {
        const episode=episodes.find(post=>post.number===number && !post.hidden);
        if(!episode || host.hidden) return;
        select('.reading-search').value='';
        filter();
        selectEpisode(episode);
        if(play && players.get(episode)?.paused) togglePlayback(episode);
      },
      playEpisode(number) {
        if (!ui) return;
        if(!episodes.length) {populate(archive,number,true);initial=false;}
        const episode = episodes.find(item => item.number === number);
        if (!episode) return;
        selectEpisode(episode);

        if (players.get(episode)?.paused) togglePlayback(episode);
        ui.play.focus({ preventScroll: true });
      }
    };
  }

  root.PSCommunityPodcast = { create };
})(window);
