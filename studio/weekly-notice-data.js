/* Public notice projection. Never send the raw schedule, roster or print document to the renderer. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PSWeeklyNoticeData = api;
})(typeof window === 'undefined' ? null : window, function () {
  'use strict';
  const text = v => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => [d.getFullYear(), pad(d.getMonth()+1), pad(d.getDate())].join('-');
  function clock(value) {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text(value));
    return m ? pad(m[1])+':'+m[2] : '';
  }
  function check(ok) {
    if (!ok) throw new Error('일정과 팀·학년 선택을 확인한 뒤 다시 시도해 주세요.');
  }
  function list(value) {
    if (value == null) return [];
    check(Array.isArray(value));
    return value;
  }
  function project({week, wk, dateOf, group, common, years, label, matchDocs, schedule:S, audience:A, vacation}) {
    check(Array.isArray(week) && week.length === 7 && Number.isInteger(wk));
    check(typeof group === 'string' && typeof common === 'boolean' && Array.isArray(years));
    check(A.years(years).length === years.length);
    // The schedule's label lookup reads the roster. Resolve a group only once per preview.
    const labels = new Map();
    const groupName = g => {
      if (labels.has(g)) return labels.get(g);
      const name = text(label(g));
      check(name);
      labels.set(g,name);
      return name;
    };
    const scope = [group && groupName(group), ...A.years(years).map(A.yearLabel),
      group && common && '공통 포함'].filter(Boolean).join(' · ') || '전체';

    function validate(item) {
      check(item && typeof item === 'object' && !Array.isArray(item));
      if (item.grp != null) check(typeof item.grp === 'string' || list(item.grp).every(g => text(g)));
      if (item.schoolYears != null) check(A.years(item.schoolYears).length === list(item.schoolYears).length);
    }
    function events(raw, date) {
      validate(raw);
      const original = list(raw.trainings);
      original.forEach(validate);
      if (raw.match) validate(raw.match);
      list(raw.matchAdd).forEach(validate);
      // Same projection as schedViewDay, without its fallback to the unfiltered day on errors.
      const grouped = S.groupDay(raw, group, {common});
      const view = A.yearDay(grouped, years);
      const override = S.groupKind(raw, group);
      // Another group's day override cannot create a phantom training in this view.
      const selected = group ? {...view, groupKinds: override ? {[group]:override} : {}} : view;
      const day = S.effectiveDay(selected, {prune:true});
      const board = day.board || {};
      const kind = S.dayKind(day);
      const rows = [];
      const groups = item => S.groupList(item, raw);
      const visible = (item, includeCommon) => {
        const gs = groups(item);
        return A.yearMatch(item, years) && (!group || (gs.length ? gs.includes(group) : includeCommon));
      };
      const overrides = Object.keys(raw.groupKinds || {}).filter(g => S.groupKind(raw,g));
      const allOff = raw.off || (raw.board || {}).sched === 'OFF';
      const trainingGroups = overrides.filter(g => S.groupKind(raw,g) === '훈련');
      const restingGroups = overrides.filter(g => S.groupKind(raw,g) === 'OFF');
      const except = gs => gs.length ? gs.map(groupName).join(' · ')+' 제외' : '';
      function add(kind, title, time, place, item) {
        const gs = groups(item);
        let names = group ? (gs.length ? [] : ['공통']) : gs.map(groupName);
        if (!group && overrides.length) {
          // A group-specific day supersedes the common match. Resting teams
          // must also disappear from multi-team sessions and their meetings.
          const excluded = kind === 'match' ? overrides : restingGroups;
          if (gs.length) {
            const active = gs.filter(g => !excluded.includes(g) && (!allOff || trainingGroups.includes(g)));
            if (!active.length) return;
            names = active.map(groupName);
          } else if (allOff) {
            if (kind === 'match' || !trainingGroups.length) return;
            names = trainingGroups.map(groupName);
          } else if (excluded.length) names = [except(excluded)];
        }
        const audience = names.concat(A.years(item.schoolYears).map(A.yearLabel)).join(' · ');
        rows.push({kind,title,time:clock(time),place:text(place),audience});
      }
      function off(vac, audience) {
        rows.push({kind:'off',title:vac ? '휴가' : '휴식',time:'',place:'',audience});
      }
      if (kind === 'OFF' && (group || !overrides.length)) {
        off(vacation.is(raw,group),'');
        return rows;
      }
      if (S.hasMatch(day)) {
        // Keep original indices through group and school year filtering. Only
        // the actual primary match can use the old board kickoff and opponent.
        [raw.match || {},...list(raw.matchAdd)].forEach((m,i) => {
          if (!visible(m,true)) return;
          const legacy = i === 0;
          const opp = text(m.opp) || text(m.opponent) || (legacy ? text(board.opp) : '');
          const time = clock(m.time) || clock(m.kickoff) || (legacy ? clock(board.time) : '');
          let place = text(m.place) || text(m.venue);
          // Multiple matches can share a date and opponent. Trust only a
          // unique schedule link, never the first name/date match.
          const mid = text(legacy ? raw.mid : m.mid);
          if (!place && opp && mid && Array.isArray(matchDocs)) {
            const sourceId = (legacy ? 'sched:' : 'schedx:') + mid;
            const linked = matchDocs.filter(doc => doc && doc.sourceId === sourceId);
            const doc = linked.length === 1 ? linked[0] : null;
            if (doc && text(doc.opponent) === opp && doc.date === date &&
                (!time || !clock(doc.time) || clock(doc.time) === time)) place = text(doc.venue);
          }
          add('match',opp ? '경기 vs '+opp : '경기',time,place,m);
        });
      }
      const sessions = list(day.trainings).filter(t => visible(t, common) && S.sessionActive(t,raw));
      for (const t of sessions) add('train','팀 훈련',t.time,t.place,t);

      // Board chips are private. Only their existence, and only in the visible slot, is relevant.
      const dayVisible = visible({},common);
      const hasBoardWork = ['trains','warms','libs'].some(k => list(board[k]).some(text)) || text(board.warm);
      // An explicit training day without sessions is still a plan. A session
      // removed by a grade filter must never be recreated as a generic plan.
      const plannedGroups = trainingGroups.filter(g => (!group || group === g) &&
        !original.some(t => groups(t).includes(g) || !groups(t).length));
      // Deleting the last session leaves sched='훈련'. Board time belongs to
      // a match, even if the schedule was later changed to training.
      const boardVisible = !S.hasMatch(raw) && !allOff && dayVisible && hasBoardWork;
      if (plannedGroups.length || (!original.length && dayVisible && kind !== 'OFF' && (kind === '훈련' || hasBoardWork))) {
        add('train',boardVisible ? '팀 훈련' : '훈련 예정','',boardVisible ? board.place : '',
          plannedGroups.length ? {grp:plannedGroups} : {});
      }
      if (!group && overrides.length) {
        for (const vac of [false,true]) {
          const affected = restingGroups.filter(g => vacation.is(raw,g) === vac);
          if (affected.length) off(vac,affected.map(groupName).join(' · '));
        }
        if (allOff) off(vacation.whole(raw), except(overrides));
      }
      const slots = new Set();
      function meeting(slot, value) {
        // Only an explicit HH:MM prefix is public. Never publish a meeting's free text.
        const prefix = /^([01]\d|2[0-3]):[0-5]\d(?=\s|$)/.exec(text(value));
        const time = prefix ? prefix[0] : '';
        const key = JSON.stringify([slot,time]);
        if (slots.has(key)) return;
        const keyed = t => (t.slot || '') === slot;
        const parent = sessions.find(keyed);
        if (!parent && (original.some(keyed) || !dayVisible)) return;
        slots.add(key);
        add('meet','미팅',time,'',parent || {});
      }
      const meetings = list(board.meets);
      meetings.forEach((m,i) => { if (text(m)) meeting(list(board.meetSlot)[i] || '',m); });
      if (!list((raw.board || {}).meets).some(text) && (text(day.meeting) || text(board.meet))) meeting('',text(day.meeting) || board.meet);
      return rows.sort((a,b) => (a.time || '99').localeCompare(b.time || '99'));
    }

    const days = Array.from({length:7},(_,i) => {
      const d = dateOf(wk*7+i);
      check(d.getDay() === (i+1)%7);
      const date = ymd(d);
      return {date,events:events(week[i],date)};
    });
    return {start:days[0].date,end:days[6].date,scope,days};
  }
  function read() {
    // wk and week are lexical bindings in process.html, not window properties.
    const matches = typeof localStorage === 'undefined' ? null : JSON.parse(localStorage.getItem('cs_team_matches_v1') || 'null');
    return project({week,wk,dateOf,group:__schedGrp,common:schedGrpWithCommon(),years:__schedYears,
      label:schedGroupLabel,matchDocs:matches && matches.matches,schedule:PSSchedule,audience:PSTeamAudience,vacation:PSVac});
  }
  return {read,project};
});
