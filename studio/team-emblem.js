/* The team emblem belongs to the roster. cs_emblem is a private board
   preference and must never seed, replace or stand in for the team's image. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSTeamEmblem = api;
})(typeof window !== 'undefined' ? window : null, function() {
  'use strict';
  const locked = Object.freeze({mode:'locked', emblem:'', position:'off'});
  const keys = new Set(['ps_sync_session', 'ps_active_ws', 'ps_ws_list', 'ps_cache_owner_v1',
    'ps_ws_switch_guard_v1', 'ps_ws_switch_epoch_v1', 'cs_perms_v1', 'scout_tool_v1',
    'cs_emblem', 'cs_emblem_pos']);

  function scope(w) {
    const ls = w.localStorage, host = w.parent || w, sync = host.PSSync;
    const uid = (JSON.parse(ls.getItem('ps_sync_session')) || {}).uid;
    const wid = ls.getItem('ps_active_ws'), owner = ls.getItem('ps_cache_owner_v1');
    const guard = JSON.parse(ls.getItem('ps_ws_switch_guard_v1'));
    if (guard && guard.token && Date.now() - (+guard.at || 0) <= 90000) return null;
    if (sync && !sync.dataUnlocked()) return null;
    if (!uid && !wid && !owner && !sync) return {mode:'personal', seal:'guest'};
    const cache = JSON.parse(owner);
    if (!uid || !wid || !cache || cache.uid !== uid || cache.wid !== wid) return null;
    const ws = sync ? sync.activeWsObj() : (JSON.parse(ls.getItem('ps_ws_list')) || []).find(x => x.id === wid);
    if (!ws || ws.id !== wid || !['team','personal'].includes(ws.kind)) return null;
    const seal = JSON.stringify([uid, wid, owner, ls.getItem('ps_ws_switch_epoch_v1')]);
    return {mode:ws.kind, seal, name:ws.name};
  }

  function read(w) {
    try {
      const state = scope(w);
      if (!state) return locked;
      const ls = w.localStorage, team = state.mode === 'team';
      const position = ls.getItem('cs_emblem_pos');
      state.position = (position === 'off' || (!position && !team)) ? 'off' : 'center';
      if (!team) {
        state.emblem = ls.getItem('cs_emblem') || '';
        return state;
      }
      const meta = (JSON.parse(ls.getItem('scout_tool_v1')) || {}).meta || {};
      state.emblem = typeof meta.emblem === 'string' && /^data:image\/[\w.+-]+;base64,[a-z\d+/]+=*$/i.test(meta.emblem) ? meta.emblem : '';
      state.unresolved = !!((meta.emblem || meta.emblemRef) && !state.emblem);
      state.headline = String(meta.headline || '').slice(0,40);
      state.color = meta.color || '';
      const perms = (w.parent || w).PSPerms;
      state.edit = !!(perms && perms.canEdit && perms.canEdit('team'));
      return state;
    } catch (_) { return locked; }
  }

  function watch(w, render) {
    let previous, timer;
    function refresh() {
      const state = read(w);
      if (previous && Object.keys(state).length === Object.keys(previous).length &&
          Object.keys(state).every(key => previous[key] === state[key])) return;
      previous = state;
      render(state);
    }
    w.addEventListener('storage', event => { if (!event.key || keys.has(event.key)) refresh(); });
    w.addEventListener('pageshow', refresh);
    w.addEventListener('ps-auth-state', refresh);
    if (w.parent && w.parent !== w) {
      w.addEventListener('message', e => {
        if (e.source === w.parent && e.data && e.data.source === 'process-studio' && e.data.type === 'ps-auth-state') refresh();
      });
    } else {
      // A server pull runs in the shell itself, which receives no storage event.
      w.addEventListener('ps-sync-state', () => {
        if (!timer) timer = w.setTimeout(() => { timer = null; refresh(); }, 100);
      });
    }
    refresh();
    return refresh;
  }

  // The team editor writes only the emblem field onto the latest roster. Keep
  // the visible image as a precondition throughout file selection and decoding.
  function wireUpload(w, owner, current, convert, save) {
    const el = id => w.document.getElementById(id), file = el('tepFile');
    let pending;
    function commit(action, url) {
      if (action !== pending || action.owner !== owner()) return;
      pending = null;
      save('emblem', url, action.owner, action.before);
    }
    el('tepUpload').onclick = () => {
      pending = {owner:owner(), before:current() || ''};
      file.click();
    };
    file.onchange = () => {
      const action = pending, f = file.files && file.files[0];
      file.value = '';
      if (!action || !f) return;
      const reader = new w.FileReader();
      reader.onload = () => convert(reader.result, 128, url => { if (url) commit(action, url); });
      reader.readAsDataURL(f);
    };
    el('tepClear').onclick = () => {
      pending = {owner:owner(), before:current() || ''};
      commit(pending, '');
    };
  }

  // Team edits use the same editor as the header. The local picker is enabled
  // only on personal boards, including when a change arrives mid-file-read.
  function board(w, draw) {
    const doc = w.document, row = doc.createElement('div');
    row.className = 'pe-row';
    row.innerHTML = '<span class="pe-lb">엠블럼</span><img id="emblemThumb" alt="" class="pe-emblem-thumb" hidden>' +
      '<button type="button" class="pe-btn"></button><input type="file" accept="image/*" hidden>' +
      '<div id="emblemPosSeg" class="pe-seg"><button type="button" data-ep="off">끄기</button><button type="button" data-ep="center">중앙</button></div>';
    const thumb = row.querySelector('img'), btn = row.querySelector('.pe-btn'), file = row.querySelector('input');
    const positions = row.querySelectorAll('[data-ep]');
    let displayed, pending;
    const refresh = watch(w, state => {
      displayed = state;
      thumb.hidden = !state.emblem;
      if (state.emblem) thumb.src = state.emblem;
      else thumb.removeAttribute('src');
      btn.textContent = state.mode === 'team' ? '팀 설정' : '업로드';
      btn.disabled = state.mode !== 'personal' && !(state.edit && w.parent && w.parent !== w);
      positions.forEach(b => b.classList.toggle('on', b.dataset.ep === state.position));
      draw(state.emblem, state.position);
    });
    function current() {
      const last = displayed;
      refresh();
      return displayed === last && displayed.mode !== 'locked';
    }
    btn.onclick = e => {
      e.stopPropagation();
      if (!current() || btn.disabled) return;
      if (displayed.mode === 'team') {
        w.parent.psOpenTeamEmblem();
      } else {
        pending = displayed;
        file.click();
      }
    };
    file.onchange = () => {
      const action = pending, f = file.files && file.files[0];
      file.value = '';
      if (!action || !f) return;
      const reader = new w.FileReader();
      reader.onload = () => {
        if (!current() || action !== displayed || !reader.result) return;
        w.localStorage.setItem('cs_emblem', reader.result);
        w.localStorage.setItem('cs_emblem_pos', 'center');
        refresh();
      };
      reader.readAsDataURL(f);
    };
    positions.forEach(b => b.onclick = e => {
      e.stopPropagation();
      if (!current()) return;
      w.localStorage.setItem('cs_emblem_pos', b.dataset.ep);
      refresh();
    });
    return {row, refresh};
  }

  // The editor lives in a lazily loaded frame. Wait for its current team to
  // finish loading, and never apply a delayed click after switching teams.
  async function editor(w, frame, seal) {
    for (let n = 0; frame && n < 100; n++) {
      if ((scope(w) || {}).seal !== seal) break;
      const f = frame.contentWindow;
      if (f && f.scoutBootPending === false && typeof f.teamBrandSave === 'function') return f;
      await new Promise(resolve => w.setTimeout(resolve, 100));
    }
    throw Error('팀 자료를 확인한 뒤 다시 시도해 주세요.');
  }

  async function open(w, activate) {
    const initial = read(w);
    if (initial.mode !== 'team') return;
    try {
      const frame = activate(), f = await editor(w, frame, initial.seal);
      if (frame.style.display === 'none' || read(w).seal !== initial.seal) return;
      const r = w.document.querySelector('#teamNavName .tn-emblem').getBoundingClientRect();
      const fr = frame.getBoundingClientRect();
      f.teamEmblemFloat({x:Math.round(r.left-fr.left), y:Math.round(r.bottom-fr.top+8)});
    } catch (_) { /* The frame may have closed during navigation. */ }
  }

  async function synchronize(w, reason) {
    const key = 'scout_tool_v1', sync = w.parent.PSSync;
    const result = await sync.syncNow(reason), state = sync.state();
    const retry = Error('동기화가 끝난 뒤 다시 시도해 주세요.');
    if (!result || result.error || result.noauth || result.offline || result.locked || result.skip ||
        result.serverRejected || result.nows || result.importLocked ||
        [result.deferred,result.held,result.skipped].some(keys => keys && keys.includes(key))) throw retry;
    if (state.kind === 'ok') return;
    // The summary includes personal edits and unrelated schedule reviews.
    // Continue only if the current team has no pending or held roster write.
    if (!['pending','ask'].includes(state.kind) || !sync.diag || !sync.hold) throw retry;
    const diagnosis = await sync.diag();
    if (!diagnosis.current() || diagnosis.pending.some(item => item.key === key) ||
        sync.hold.list().some(item => item.k === key) ||
        !['pending','ask','ok'].includes(sync.state().kind)) throw retry;
  }

  async function share(w, source) {
    const before = read(w), saved = source();
    if (before.mode !== 'team' || !before.edit || before.unresolved || !saved) {
      throw Error('현재 팀의 설정 권한과 엠블럼을 확인해 주세요.');
    }
    const team = JSON.parse(saved);
    if (!team || typeof team.emblem !== 'string' || team.emblem.length >= 250000 ||
        !/^data:image\/(?:png|jpeg|webp);base64,[a-z\d+/]+=*$/i.test(team.emblem)) {
      throw Error('엠블럼이 있는 팀을 저장한 뒤 선택해 주세요.');
    }
    if (before.emblem === team.emblem) return '이미 사용 중인 팀 엠블럼입니다.';
    if (!w.confirm('«' + team.name + '»의 엠블럼을 «' + before.name + '» 팀 전체에 적용할까요? 기존 팀 엠블럼이 바뀝니다.')) return '';
    const f = await editor(w, w.parent.psTeamBrandEditor(), before.seal);
    const key = 'scout_tool_v1';
    await synchronize(w, 'team-emblem-check');
    await f.PSStorage.sharedReady(key);
    const current = read(w);
    if (current.seal !== before.seal || !current.edit || current.unresolved ||
        current.emblem !== before.emblem || source() !== saved ||
        !f.teamBrandSave('emblem', team.emblem, f.teamSaveOwner(), before.emblem)) {
      throw Error('팀 설정 또는 저장한 자료가 변경됐습니다. 다시 확인해 주세요.');
    }
    await f.PSStorage.sharedVerified(key, w.localStorage.getItem(key));
    try {
      await synchronize(w, 'team-emblem-save');
    } catch (_) { throw Error('기기에 저장했습니다. 팀 공유 여부는 동기화 후 확인해 주세요.'); }
    const result = read(w);
    if (result.seal !== before.seal || result.emblem !== team.emblem) {
      throw Error('팀 엠블럼 저장을 확인하지 못했습니다.');
    }
    return '팀 엠블럼을 저장했습니다.';
  }

  return {read, watch, board, wireUpload, open, share, editor, synchronize};
});
