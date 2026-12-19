/* 경기 한 건의 시계와 교체. 화면 갱신은 읽기만 한다. 득실의 원본은 리뷰와 같은 m.goals. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSMatchLive = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  // 대회 규정에 맞게 바꿀 수 있는 구간당 시간
  const ages = { U8:15, U10:20, U12:25, U15:35, U18:40, adult:45 };
  function create(fmt) {
    const age = fmt === '8' ? 'U12' : 'adult';
    return { age, minutes:ages[age], count:2, period:1, status:'ready',
      elapsed:0, since:0, cards:[], changes:[], shapes:[] };
  }
  function label(l, i = l.period) {
    return l.count === 2 ? (i === 1 ? '전반' : '후반') : Number(i) + 'Q';
  }
  function elapsed(l, now) {
    return l.elapsed + (l.status === 'running' ? Math.max(0, now - l.since) : 0);
  }
  function time(sec) {
    return [Math.floor(sec / 60), sec % 60].map(n => String(n).padStart(2, '0')).join(':');
  }
  function stamp(l, now) {
    const seconds = Math.floor(elapsed(l, now) / 1000);
    return { at:now, period:l.period, seconds, min:String((l.period - 1) * l.minutes + Math.floor(seconds / 60) + 1) };
  }
  function active(l) { return l.status === 'running' || l.status === 'paused'; }
  function clock(l, action, now) {
    if (action === 'start' && ['ready','break','paused'].includes(l.status)) {
      l.since = now;
      l.status = 'running';
    } else if (action === 'pause' && l.status === 'running') {
      l.elapsed = elapsed(l, now);
      l.since = 0;
      l.status = 'paused';
    } else if (action === 'end' && active(l)) {
      l.elapsed = elapsed(l, now);
      l.since = 0;
      if (l.period === l.count) {
        l.status = 'finished';
      } else {
        l.previous = l.elapsed;
        l.period++;
        l.elapsed = 0;
        l.status = 'break';
      }
    } else if (action === 'reopen' && ['break','finished'].includes(l.status)) {
      if (l.status === 'break') {
        l.elapsed = l.previous;
        l.period--;
      }
      l.status = 'paused';
    } else return false;
    return true;
  }
  // 기존에 총점이나 구간 점수만 기록했다면 명시적으로 확인한 후 시간 미상 장면으로 옮긴다.
  function carry(m) {
    if (m.goals && m.goals.length) return [];
    const rows = [];
    for (const side of ['us','them']) {
      const n = Number(m[side === 'us' ? 'scoreUs' : 'scoreThem'] || 0);
      if (!Number.isInteger(n) || n < 0 || n > 99) return null;
      for (let i = 0; i < n; i++) rows.push({side, min:'', who:'', note:''});
    }
    return rows;
  }
  function goal(m, l, side, now, id) {
    if (!active(l) || !['us','them'].includes(side)) return false;
    const live = stamp(l, now);
    m.goals.push({id, side, min:live.min, who:'', note:'', live});
    return true;
  }
  function lineup(l, starters) {
    const ids = starters.slice();
    for (const c of l.changes) {
      const i = ids.indexOf(c.out);
      if (i >= 0) ids[i] = c.in;
    }
    return ids;
  }
  function valid(l, card, players) {
    const on = lineup(l, l.starters || []);
    return !!card.out && !!card.in && on.includes(card.out) && !on.includes(card.in) &&
      players.includes(card.in) && players.includes(card.out);
  }
  function prepare(l, card, players) {
    if (l.status === 'finished' || !valid(l, card, players) ||
        l.cards.some(c => c.out === card.out || c.in === card.in)) return false;
    l.cards.push(card);
    return true;
  }
  function execute(l, id, players, now) {
    const card = l.cards.find(c => c.id === id);
    if (!card || (!active(l) && l.status !== 'break') || !valid(l, card, players)) return false;
    l.changes.push({...card, ...stamp(l, now)});
    l.cards = l.cards.filter(c => c !== card);
    return true;
  }
  function layout(form, forms, slots, opp, numbers) {
    return forms[form].map(([x,y], i) => {
      const [pos, num] = slots[form][i];
      const depth = Math.round((2 + x * 0.64) * 10) / 10;
      return { x:opp ? 100 - depth : depth, y:opp ? 100 - y : y, pos,
        num:String(numbers && numbers[i] || num) };
    });
  }
  function point(x,y) {
    const clamp = (n,min) => Math.round(Math.max(min, Math.min(100 - min, n)) * 10) / 10;
    return { x:clamp(x,5), y:clamp(y,7) };
  }
  return { ages, create, label, elapsed, time, stamp, active, clock, carry, goal, lineup, valid, prepare, execute, layout, point };
});
