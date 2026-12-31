/* Home keeps the legacy kit shape. Away has its own field/GK pair. Private board and library records
   remain private. Only the explicit style fields below cross that boundary. */
(function(w, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (w) w.PSTeamUniform = api;
})(typeof window === 'undefined' ? null : window, function() {
  'use strict';
  const KEY = 'scout_tool_v1';
  const patterns = 'solid v thinv h half quarters band hoop sash diag check chest fade chev'.split(' ');
  function hex(x) {
    return typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : '';
  }
  function details(raw) {
    const out = {};
    for (const key of ['shorts','socks','sleeve','trim']) {
      if (hex(raw[key])) out[key] = hex(raw[key]);
    }
    if (['v','polo'].includes(raw.collar)) out.collar = raw.collar;
    return out;
  }
  function style(raw, fallback) {
    raw = raw || {};
    return {main:hex(raw.main) || fallback, accent:hex(raw.accent) || '#ffffff',
      pat:patterns.includes(raw.pat) ? raw.pat : 'solid',
      txt:hex(raw.txt) || 'auto', stroke:hex(raw.stroke) || 'auto', ...details(raw)};
  }
  function pair(field, gk) {
    return {field:style(field,'#1a2f5c'), gk:style(gk,'#1fa35c')};
  }
  function library(saved, slot) {
    const team = JSON.parse(saved);
    const k = (slot === 'away' ? team.awayKit : team.kit) || {};
    if (!hex(k.main) && !hex(k.gkMain)) throw Error('유니폼 색상을 선택하고 팀을 저장해 주세요.');
    return pair({main:k.main, accent:k.accent, pat:k.pattern, txt:k.text || '#ffffff', stroke:k.stroke || '#ffffff'},
      {main:k.gkMain || '#e8b730', accent:k.gkAccent, pat:k.gkPattern, txt:k.gkText || '#ffffff', stroke:k.gkStroke || '#ffffff'});
  }
  function unpack(kit, slot) {
    if (slot === 'away') {
      const away = kit?.awayUniformV1;
      return hex(away?.field?.main) && hex(away?.gk?.main) ? pair(away.field, away.gk) : null;
    }
    if (!kit || (!hex(kit.main) && !hex(kit.gk))) return null;
    const extra = kit.uniformV1 || {};
    // Existing roster colour controls continue to be authoritative.
    return pair({...extra.field, main:kit.main}, {...extra.gk, main:kit.gk});
  }
  function apply(state, side, value) {
    const kits = pair(value.field, value.gk);
    state.teamKit = state.teamKit || {};
    for (const [prefix, key, s] of [['team',side,kits.field], ['gk','gk:'+side,kits.gk]]) {
      for (const [suffix, name] of Object.entries({Colors:'main',Color2:'accent',Pattern:'pat',TxtC:'txt',StrokeC:'stroke'})) {
        const map = prefix + suffix;
        state[map] = state[map] || {};
        state[map][side] = s[name];
      }
      const parts = details(s);
      if (Object.keys(parts).length) state.teamKit[key] = parts;
      else delete state.teamKit[key];
    }
  }
  function read(w, restoring) {
    const state = w.PSTeamEmblem.read(w);
    if (state.mode !== 'team' || (!restoring && !w.parent.psTeamBrandEditor)) return null;
    const roster = JSON.parse(w.localStorage.getItem(KEY) || 'null');
    if (!roster || !Array.isArray(roster.players)) return null;
    const kit = (roster.meta || {}).kit || null;
    return {seal:state.seal, edit:state.edit, name:state.name, raw:JSON.stringify(kit), value:unpack(kit), away:unpack(kit,'away')};
  }
  // The shared colours stay in the roster. Only the chosen side and the version
  // of the personal board on which it was chosen are device preferences.
  function preferenceScope(w) {
    const sync = w.parent.PSSync;
    const uid = sync.session()?.uid, ws = sync.activeWsObj();
    if (!uid || !ws?.id || ws.kind !== 'team') return null;
    return encodeURIComponent(uid) + ':' + encodeURIComponent(ws.id);
  }
  function remember(w, side, version, enabled, slot) {
    try {
      if (!w.PSTeams.KEYS.includes(side) || w.PSTeamEmblem.read(w).mode !== 'team') return false;
      const scope = preferenceScope(w);
      if (!scope) return false;
      const prefs = JSON.parse(w.localStorage.getItem('ps_board_team_kit_v1:' + scope) || '{}');
      if (enabled) prefs[side] = slot === 'away' ? {slot, version:version ?? null} : version ?? null;
      else if (Object.hasOwn(prefs,side)) delete prefs[side];
      else return true;
      if (Object.keys(prefs).length) w.localStorage.setItem('ps_board_team_kit_v1:' + scope,JSON.stringify(prefs));
      else w.localStorage.removeItem('ps_board_team_kit_v1:' + scope);
      return true;
    } catch (_) { return false; }
  }
  function restore(w, state, version, emptyOnly) {
    try {
      const scope = preferenceScope(w), raw = scope && w.localStorage.getItem('ps_board_team_kit_v1:' + scope);
      if (!raw) return false;
      // The board may boot before the shell has mounted its roster editor.
      const prefs = JSON.parse(raw), shared = read(w,true);
      if (!shared?.value && !shared?.away) return;
      let changed = false;
      for (const side of w.PSTeams.KEYS) {
        if (!Object.hasOwn(prefs,side)) continue;
        const pref = prefs[side];
        const away = pref?.slot === 'away';
        const kit = away ? shared.away : shared.value;
        if (!kit) continue;
        // A newer saved board can carry its own custom kit.
        if ((emptyOnly || (away ? pref.version : pref) !== (version ?? null)) &&
            (state.teamKit?.[side] || state.teamKit?.['gk:'+side] ||
             ['Colors','Color2','Pattern','TxtC','StrokeC'].some(k=>state['team'+k]?.[side] || state['gk'+k]?.[side]))) continue;
        apply(state,side,kit);
        changed = true;
      }
      return changed;
    } catch (_) { return false; }
  }
  // Finish a cold start when the board appeared before the shared roster.
  // Only fill a blank side. Stop on a change of account, team, board or user edit.
  function finishBoot(w, fill) {
    const host=w.parent;
    if (!host || host===w || !host.PSSync) return;
    const scope=preferenceScope(w);
    if (!scope || !w.localStorage.getItem('ps_board_team_kit_v1:'+scope)) return;
    function stop() {
      host.removeEventListener('ps-sync-state',check);
      w.removeEventListener('storage',onStorage);
      w.removeEventListener('pagehide',stop);
    }
    function onStorage(e) { if (!e.key || e.key===KEY) check(); }
    function check() {
      if (scope!==preferenceScope(w) || fill()!==undefined) stop();
    }
    host.addEventListener('ps-sync-state',check);
    w.addEventListener('storage',onStorage);
    w.addEventListener('pagehide',stop);
    check();
  }
  const changed = '팀 설정이나 선택한 유니폼이 바뀌었습니다. 다시 확인해 주세요.';
  function current(w, before) {
    const now = read(w);
    return !!(now && before && now.seal === before.seal && now.raw === before.raw);
  }
  async function share(w, source, shown, slot = 'home') {
    const before = read(w);
    if (!before || !before.edit) throw Error('팀 설정 편집 권한을 확인해 주세요.');
    if (shown && !current(w, shown)) throw Error(changed);
    const saved = source(), styles = pair(saved.field, saved.gk);
    const label = slot === 'away' ? '어웨이' : '홈';
    if (!w.confirm('«' + before.name + '» 팀에 ' + label + ' 필드·GK 유니폼을 공유할까요? 같은 종류의 기존 유니폼이 바뀝니다. 선수 명단과 전술은 공유되지 않습니다.')) return '';
    const f = await w.PSTeamEmblem.editor(w, w.parent.psTeamBrandEditor(), before.seal);
    await w.PSTeamEmblem.synchronize(w, 'team-kit-check');
    await f.PSStorage.sharedReady(KEY);
    const kit = {...JSON.parse(before.raw)};
    kit[slot === "away" ? "awayUniformAt" : "homeUniformAt"] = Date.now();
    if (slot === 'away') kit.awayUniformV1 = styles;
    else Object.assign(kit,{main:styles.field.main, gk:styles.gk.main, uniformV1:styles});
    if (!current(w, before) || !read(w).edit || JSON.stringify(source()) !== JSON.stringify(saved) ||
        !f.teamBrandSave('kit', kit, f.teamSaveOwner(), before.raw)) throw Error(changed);
    await f.PSStorage.sharedVerified(KEY, w.localStorage.getItem(KEY));
    try {
      await w.PSTeamEmblem.synchronize(w, 'team-kit-save');
    } catch (_) { throw Error('기기에 저장했습니다. 팀 공유 여부는 동기화 후 확인해 주세요.'); }
    const now = read(w);
    if (!now || now.seal !== before.seal || JSON.stringify(slot === 'away' ? now.away : now.value) !== JSON.stringify(styles)) throw Error(changed);
    return '필드와 GK 유니폼을 팀에 공유했습니다.';
  }
  return {preferenceScope, pair, library, unpack, apply, read, current, share, remember, restore, finishBoot};
});
