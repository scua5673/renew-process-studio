/* A team has one shared field/GK pair. Private board and library records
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
  function library(saved) {
    const k = JSON.parse(saved).kit || {};
    if (!hex(k.main) && !hex(k.gkMain)) throw Error('유니폼 색상을 선택하고 팀을 저장해 주세요.');
    return pair({main:k.main, accent:k.accent, pat:k.pattern, txt:k.text || '#ffffff', stroke:k.stroke || '#ffffff'},
      {main:k.gkMain || '#e8b730', accent:k.gkAccent, pat:k.gkPattern, txt:k.gkText || '#ffffff', stroke:k.gkStroke || '#ffffff'});
  }
  function unpack(kit) {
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
  function read(w) {
    const state = w.PSTeamEmblem.read(w);
    if (state.mode !== 'team' || !w.parent.psTeamBrandEditor) return null;
    const roster = JSON.parse(w.localStorage.getItem(KEY) || 'null');
    if (!roster || !Array.isArray(roster.players)) return null;
    const kit = (roster.meta || {}).kit || null;
    return {seal:state.seal, edit:state.edit, name:state.name, raw:JSON.stringify(kit), value:unpack(kit)};
  }
  const changed = '팀 설정이나 선택한 유니폼이 바뀌었습니다. 다시 확인해 주세요.';
  function current(w, before) {
    const now = read(w);
    return !!(now && before && now.seal === before.seal && now.raw === before.raw);
  }
  async function share(w, source, shown) {
    const before = read(w);
    if (!before || !before.edit) throw Error('팀 설정 편집 권한을 확인해 주세요.');
    if (shown && !current(w, shown)) throw Error(changed);
    const saved = source(), styles = pair(saved.field, saved.gk);
    if (!w.confirm('«' + before.name + '» 팀에 필드와 GK 유니폼을 공유할까요? 기존 팀 유니폼이 바뀝니다. 선수 명단과 전술은 공유되지 않습니다.')) return '';
    const f = await w.PSTeamEmblem.editor(w, w.parent.psTeamBrandEditor(), before.seal);
    await w.PSTeamEmblem.synchronize(w, 'team-kit-check');
    await f.PSStorage.sharedReady(KEY);
    const kit = {...JSON.parse(before.raw), main:styles.field.main, gk:styles.gk.main, uniformV1:styles};
    if (!current(w, before) || !read(w).edit || JSON.stringify(source()) !== JSON.stringify(saved) ||
        !f.teamBrandSave('kit', kit, f.teamSaveOwner(), before.raw)) throw Error(changed);
    await f.PSStorage.sharedVerified(KEY, w.localStorage.getItem(KEY));
    try {
      await w.PSTeamEmblem.synchronize(w, 'team-kit-save');
    } catch (_) { throw Error('기기에 저장했습니다. 팀 공유 여부는 동기화 후 확인해 주세요.'); }
    const now = read(w);
    if (!now || now.seal !== before.seal || JSON.stringify(now.value) !== JSON.stringify(styles)) throw Error(changed);
    return '필드와 GK 유니폼을 팀에 공유했습니다.';
  }
  return {pair, library, unpack, apply, read, current, share};
});
