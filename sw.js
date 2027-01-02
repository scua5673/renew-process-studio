/* PROCESS STUDIO 서비스워커 — HTML 은 캐시 우선, 판(CACHE)이 바뀌어야 사용자가 새 판을 받는다(docs/OPERATIONS.md).
   CACHE 의 판 번호는 studio/app.html 의 window.PS_BUILD 와 같아야 한다(tests/syntax). 판마다 바뀐 점은 studio/release-notes.js 와
   커밋 기록에 적는다 — 3.038 까지 이 파일 머리에 쌓이던 1,600줄의 변경 기록은 걷었다(피드백 TD-7). */
const CACHE = 'process-3.609';

// 하나라도 빠지면 앱의 기본 실행이 깨질 수 있는 파일.
const CORE = [
  '/studio/match-home.js', '/studio/training-intensity.js', '/studio/week-intensity.js', '/studio/schedule-meeting.js', '/studio/weather-request.js', '/studio/idp-profile-name.js', '/studio/popover-dismiss.js', '/studio/oauth-gate.js', '/studio/data-lock-guard.js', '/studio/account-hygiene.js',
  '/studio/mobile-editor-host.js', '/studio/mobile-editor-shell.js', '/studio/mobile-editor.js', '/studio/board-start-formation.js',
  '/studio/board-readonly.js', '/studio/board-phone-view.js', '/studio/board-measurements.js',
  '/studio/mobile-navigation.js', '/studio/mobile-navigation.css',
  '/studio/phone-consistency.css',
  '/studio/team-mobile.css', '/studio/team-mobile.js',
  '/studio/board-selection-menu.js', '/studio/board-color-input.js', '/studio/board-quick-depth.js', '/studio/board-phone-board.js', '/studio/board-print-pick.js', '/studio/board-phone-nav.js', '/studio/board-selection-menu.css', '/studio/board-training-view.js', '/studio/board-training-view.css', '/studio/board-training-edit.js', '/studio/board-training-edit.css', '/studio/board-motion-marks.js',
  '/studio/learning-focus.css',
  '/studio/roster-season.js', '/studio/player-workspace.js', '/studio/player-workspace.css', '/studio/player-bulk-add.js', '/studio/scouting-position.js',
  '/studio/community-course.js', '/studio/community-course.css', '/studio/community-split.js', '/studio/community-split.css', '/studio/community-publishing.js', '/studio/community-podcast.js', '/studio/community-podcast.css', '/studio/community-sections.js', '/studio/podcast/readings.json',
  '/studio/articles/reading-catalog.js', '/studio/community-reading.js', '/studio/community-articles.js', '/studio/articles/index.json',
  '/studio/community-field.js', '/studio/community-ideas.js', '/studio/community-unified.js', '/studio/community-practices.js', '/studio/idea-practices.json', '/studio/club-training/catalog.js', '/studio/community-clubs.js',
  '/studio/community-training-catalog.js', '/studio/community-training.js', '/studio/community-training.css', '/studio/community-letters.js', '/studio/community-manager.js', '/studio/board-manager.js', '/studio/community-files.js', '/studio/community-profiles.js', '/studio/community-letters.css', '/studio/community-cards.css', '/studio/letter-social.js', '/studio/letter-social.css',
  '/studio/board-practice.js', '/studio/board-goal-turn.js', '/studio/board-draft-menu.css', '/studio/board-draft-menu.js', '/studio/board-draft.js', '/studio/board-vault-draft.js', '/studio/board-bounds.js', '/studio/board-rescue.js', '/studio/board-smooth.js', '/studio/textbook-pack.js', '/studio/textbook-native.js', '/studio/board-mow.js', '/studio/board-stadium-ground.js', '/studio/board-flat-turf.js', '/studio/board-train-grid.js', '/studio/board-multipitch.js',
  '/studio/app.html', '/studio/board.html', '/studio/board-page-video-files.js', '/studio/vault-reels.js', '/studio/board-name-font.js', '/studio/board-settings-skin.js', '/studio/board-navy.js', '/studio/board-token-depth.js', '/studio/board-pitch-photo.js', '/studio/board-shortcuts.js', '/studio/board-broadcast.js', '/studio/board-dock-float.js', '/studio/board-dock-skin.js', '/studio/board-topbar.js', '/studio/board-real-size.js', '/studio/board-kit.js', '/studio/board-create-frame.js', '/studio/board-tweaks.js', '/studio/board-comm-look.js', '/studio/board-dock-film.js','/studio/board-tv-fold.js', '/studio/board-inspector.js', '/studio/board-page-history.js', '/studio/board-player-panel-drag.js', '/studio/board-actions.js', '/studio/board-vault-lazy.js', '/studio/board-guest.js', '/studio/board-open-chooser.js', '/studio/board-save-ask.js', '/studio/board-vault-browse.js', '/studio/board-vault-multi.js', '/studio/board-vault-import.js', '/studio/board-quick-export.js', '/studio/board-pdf-save.js', '/studio/board-meet-8.js', '/studio/board-import-safe.js', '/studio/board-look-group.js', '/studio/board-meet-look.js', '/studio/board-export-name.js', '/studio/board-meet-cover.js', '/studio/board-meet-cover.css', '/studio/board-jersey.js', '/studio/board-edit-view.js', '/studio/board-meet-form.js', '/studio/board-meet-reserve.js', '/studio/board-meet-slide.js', '/studio/board-meet-reserve.css', '/studio/meeting-tv.css', '/studio/meeting-tv.js', '/studio/board-shape-menu.js', '/studio/board-popups.js', '/studio/board-text-polish.js', '/studio/vault-folder-move.js',
  '/studio/process.html', '/studio/weekly-notice-data.js', '/studio/schedule-notice-image.js', '/studio/schedule-notice.js', '/studio/schedule-notice.css',
  '/studio/review-training.js', '/studio/review-training-schedule.js', '/studio/pdf-export.js', '/studio/note-export.js', '/studio/note-picture.js', '/studio/gamemodel-scenes.js', '/studio/gamemodel-sheet.js', '/studio/profile.html', '/studio/profile-app.js', '/studio/profile-career.js', '/studio/schedule-poster.js', '/studio/review-training.css', '/studio/year-plan.js',
  '/studio/first-work.js', '/studio/first-work.css',
  '/studio/daily-effort.js', '/studio/daily-effort.css', '/studio/session-focus.js',
  '/studio/idp-weekly-growth.js', '/studio/idp-body.js', '/studio/condition-report.js', '/studio/idp-weekly-growth.css',
  '/studio/idp-recovery.js', '/studio/idp-recovery.css', '/studio/idp-roster-refresh.js',
  '/studio/idp-evidence.js', '/studio/idp-evidence.css', '/studio/idp-start.css', '/studio/idp-daily.css',
  '/studio/avail-check.js', '/studio/avail-check.css', '/studio/team-audience.css', '/studio/team-audience.js', '/studio/day-routine.js', '/studio/match-kind.js', '/studio/lib-diet.js', '/studio/train-coedit.js', '/studio/board-pitch-look.js','/studio/board-sched-show.js','/studio/board-anim-pause.js','/studio/board-arrange.js','/studio/schedule-board-play.js', '/studio/schedule-lib-page.js', '/studio/schedule-vacation.js','/studio/board-teams.js', '/studio/schedule-audience.js', '/studio/roster-audience.js', '/studio/avail-table.js', '/studio/injury-report.js', '/studio/injury-body.js', '/studio/injury-zone.js', '/studio/schedule-match-time.js', '/studio/schedule-fill-team.js', '/studio/session-composer.js', '/studio/session-composer.css', '/studio/schedule-day-kind.js', '/studio/schedule-fill-autosave.js', '/studio/schedule-del-undo.js', '/studio/schedule-syncline-steady.js',
  '/studio/storage-keys.js', '/studio/storage.js', '/studio/storage-kept.js', '/studio/learning-off.js', '/studio/i18n.js', '/studio/team-library.js', '/studio/team-emblem.js', '/studio/team-uniform.js', '/studio/team-load.js', '/studio/training-depth.js', '/studio/training-layout.js', '/studio/board-scout-import.js', '/studio/board-scout-import.css', '/studio/photo-crop.js', '/studio/team-photos.js', '/studio/profile-sheet.js', '/studio/player-card.js',
  '/studio/scouting-store.js', '/studio/roster-recovery.js', '/studio/roster-outbox.js','/studio/roster-pending.js','/studio/participation.js','/studio/session-players.js','/studio/session-groups.js','/studio/session-groups.css', '/studio/avail-edit-guard.js', '/studio/one-window.js', '/studio/elsewhere.html', '/studio/match-board-tools.js', '/studio/match-formats.js', '/studio/match-meet-parts.js', '/studio/match-opp-plus.js', '/studio/match-live-pitch.js','/studio/match-live.js', '/studio/match-live-board.js','/studio/match-live-ui.js', '/studio/match-period-roster.js', '/studio/match-period-roster.css', '/studio/match-live.css', '/studio/match-goals-quick.js', '/studio/match-lock.js', '/studio/sync-mirror.js', '/studio/sync-roster-copies.js', '/studio/sync-size.js', '/studio/sync-sched-blob.js', '/studio/schedule-thumb-ref.js', '/studio/sync-observability.js', '/studio/idp-pub-wipe.js', '/studio/sync-items-stale.js', '/studio/sync.js',
  '/studio/items-approved-release.js', '/studio/items-stale-nudge.js', '/studio/offline-cover.js', '/studio/sync-diagnosis.js', '/studio/sync-diagnosis-ui.js', '/studio/sync-diagnosis.css', '/studio/sync-stall-report.js', '/studio/crash-breadcrumb.js', '/studio/account-delete.js', '/studio/schedule-lib-slim.js',
  '/studio/backup-plan.js', '/studio/autosave-status.js', '/studio/sync-confirmation.js', '/studio/update-progress.js', '/studio/update-client.js', '/studio/autosave-journal.js', '/studio/autosave-merge.js', '/studio/autosave-runtime.js', '/studio/autosave-recovery.js',
  '/studio/shared-view-observation.js', '/studio/schedule-recovery.js',
  '/studio/team-files.js', '/studio/player-note-file.js', '/studio/player-note-import.js', '/studio/player-note-import.css',
  '/studio/support-diagnostics.js', '/studio/support-image.js', '/studio/support-image.css', '/studio/channels.js', '/studio/channels.css', '/studio/team-chat.css', '/studio/support.js', '/studio/support.css', '/studio/release-notes.js', '/studio/install-door.js',
  '/studio/perms.js', '/studio/permissions-filter.js',
  '/studio/football-language.js',
  '/studio/eval-standard.js',
  '/studio/eval-paper.js', '/studio/eval-paper.css', '/studio/eval-paper-team.js',
  '/studio/eval-anchors.js',
  '/studio/archetypes.js',
  '/studio/req-baseline.js',
  '/studio/mobile-polish.css',
  '/studio/premium-ui.css',
  '/studio/design-v2.css',
  '/studio/figma-premium.css',
  '/studio/ui-grammar.css',
  '/studio/team-ui-v375.css', '/studio/playbook-data.js',
  '/studio/playbook-shell.js',
  '/studio/player-criteria.js', '/studio/team-criteria.css'
];

// 기능별로 늦게 쓰이거나, 실패해도 기본 앱 실행은 가능한 파일.
const OPTIONAL = [
  '/studio/coach-layout.css', '/studio/coach-layout.js', '/studio/coach-profile.css', '/studio/coach-profile.js', '/studio/coach-start.css', '/studio/coach-start.js', '/studio/work-tabs.js', '/studio/player-preview.js', '/studio/player-preview.css', '/studio/rondo-angle.json', '/studio/community-studio.css', '/studio/community-studio.js', '/studio/studio-components.css', '/studio/training-drills.json', '/studio/training-lineup.css', '/studio/training-lineup.js', '/studio/training-pool.js', '/studio/training-planner.css', '/studio/training-planner.js', '/studio/training-week.css', '/studio/training-week.js',
  '/studio/letters/index.json',
  '/guide/quick.html', '/guide/index.html', '/guide/team.html', '/start/index.html', '/start/how.html', '/start/idp.html', '/start/install.html',
  '/start/videos.html',
  '/', '/index.html', '/manifest.json',
  /* 3.076 — 관리자 화면(admin.html · admin-*, 약 0.4MB)은 미리 받지 않는다. 운영자만 쓰고, 열면 그때 받아 이 판 캐시에 담긴다(cacheFirst). */
  '/studio/', '/studio/index.html',
  '/studio/board.html', '/studio/board-player-eye.js', '/studio/player-eye.css',
  '/studio/motion/plant.js','/studio/motion/runners.js',
  '/studio/motion/uniform.js','/studio/motion/models.js','/studio/motion/field.js',
  '/studio/motion/match.js','/studio/motion/venue.js','/studio/motion/stream.js','/studio/motion/pace.js',
  '/studio/motion/replay/game.js',
  '/studio/motion/replay/index.html',
  '/studio/motion/replay/models.js',
  '/studio/motion/replay/motion.js',
  '/studio/motion/replay/open.js',
  '/studio/motion/replay/pose.js',
  '/studio/motion/replay/rig.js',
  '/studio/motion/replay/stadium.js',
  '/studio/motion/replay/style.css',
  '/studio/motion/replay/ui.js',
  '/studio/motion/replay/venue.js',
  '/studio/motion/board.css','/studio/motion/board.js','/studio/motion/model.js','/studio/motion/engine.js',
  '/studio/motion/viewer.html','/studio/motion/viewer.js','/studio/motion/viewer.css','/vendor/three/three.min.js',
  '/studio/gamemodel.html', '/studio/scout.html', '/studio/terms.html', '/studio/idp.html', '/studio/note.html', '/studio/scouting.html', '/studio/community.html', '/studio/analysis.html', /* «학습» 끄기(learning-off.js) 동안 미리 받지 않는다 — 켜면 '/studio/learning.html' 을 다시 넣는다 */ '/studio/playbook.html',
  '/studio/balls.js', '/studio/pitches.js', '/studio/rpt-i18n.js',
  '/studio/vault-examples.js',   /* 3.001 — 빈 보관함 첫 화면의 예시. 없으면 첫 화면은 옛 모양 그대로 */
  '/studio/community-fifa.js', '/studio/community-fifa.css', '/studio/community-tax.js', '/studio/community-tax.css', '/studio/community-library.css', '/studio/community-detail.js', '/studio/community-detail.css', '/studio/community-youtube.js', '/studio/community-youtube.css',
  /* 3.076 — PPT 모듈(pptxgen 0.46MB)은 미리 받지 않는다. 내보낼 때 받는다(3.272 — 바깥 CDN 으로는 다시 받지 않는다). */
  /* 2.552 — 통짜 폰트(2,009KB)를 **미리 받지 않는다.** 여기 목록에 있으면 첫 방문에
     화면과 상관없이 2MB 를 끌어온다 — 코치는 운동장에서 셀룰러로 앱을 연다.
     ⚠ Pretendard 는 이제 92 조각 동적 서브셋이라 **화면이 실제로 쓰는 조각만** 내려온다.
        그 조각들은 프리캐시가 아니라 `isVersionedStatic`(.woff2) 의 캐시 우선 규칙이
        받는 즉시 잡는다 — 오프라인은 그대로 되고, 안 쓰는 글자는 안 받는다.
     ⚠ Jost(라틴 26KB)는 남긴다 — 숫자·영문에 늘 쓰여 어차피 첫 화면에서 받는다. */
  '/vendor/fonts.css', '/vendor/tokens.css', '/vendor/Jost-latin.woff2', '/vendor/qrcode.js',
  /* 3.076 — PDF 뷰어(pdfjs 1.4MB)는 미리 받지 않는다. 개인 노트에서 PDF 를 열 때 받는다(3.272 — 바깥 CDN 으로는 다시 받지 않는다). */
  '/icon-192.png', '/icon-512.png', '/icon-512-maskable.png', '/favicon.png', '/apple-touch-icon.png',
  '/icon-mac-192.png', '/icon-mac-512.png', '/icon-mac-1024.png',
  '/assets/brand/studio-64-v1.png', '/assets/brand/studio-180-v1.png', '/assets/brand/studio-192-v1.png',
  '/assets/brand/studio-512-v1.png', '/assets/brand/studio-1024-v1.png', '/assets/brand/studio-maskable-512-v1.png'
];
const SHELL = Array.from(new Set(CORE.concat(OPTIONAL)));
const SHELL_PATHS = new Set(SHELL);

/* 3.264 — 한 파일이 한 번 안 받아지면 install 전체가 실패해 기기가 옛 판에 남았다(7일 sw_redundant 78번). 끊긴 연결·5xx 는 세 번까지
   다시 받고, 없는 파일(404 등 4xx)은 바로 실패한다. 어느 파일이 막았는지는 열린 화면에 알려 update_install_failed 의 까닭에 남긴다 */
async function fetchFresh(path) {
  let last = null;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(path, { cache: 'no-store' });
      if (res && res.ok) return res;
      last = new Error('precache-failed:' + path + ':' + (res ? res.status : 0));
      if (res && res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) break;
    } catch (e) { last = e || new Error('precache-failed:' + path); }
    if (i < 2) await new Promise(r => setTimeout(r, 500 * (i + 1)));
  }
  throw last;
}
async function notifyInstallFailed(path, error) {
  const name = String(path || '').split('/').pop().slice(0, 60), reason = String(error && error.message || error || '').slice(0, 80);
  try { for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ type: 'ps-sw-install-failed', release: CACHE, path: name, reason }); } catch (_) {}
}

/* 3.051 — 바뀐 파일만 받는다(피드백 TD-4 — 판마다 13.6MB 를 전부 다시 받았다. 하루 4~5판이면 셀룰러 코치에게 부담).
   배포의 판 목록(/sw-manifest.json — scripts/package-site.mjs 가 만든다: 주소 → SHA-256)을 받아, 옛 판 캐시에 있는 같은 주소의
   **본문을 직접 해시해** 목록과 같을 때만 그 응답을 새 캐시에 옮겨 담는다. 옛 캐시의 목록을 믿지 않는다 — 옛 install 이 배포와 겹쳐
   목록과 파일이 어긋났을 수 있다. 목록이 없거나 못 받으면(첫 배포 · 로컬 실행) 예전처럼 전부 받는다. 목록에 없는 주소(/ · /studio/ 같은
   경로 이름)도 늘 받는다. 목록은 새 캐시에 함께 둔다(다음 판이 견줄 일은 없지만 진단에 쓴다). */
const MANIFEST = '/sw-manifest.json';
async function readManifest() {
  try {
    const res = await fetch(MANIFEST, { cache: 'no-store' });
    if (!res || !res.ok) return null;
    const j = await res.clone().json();
    if (!j || j.release !== CACHE || !j.files || typeof j.files !== 'object') return null;   /* 다른 판의 목록(배포가 바뀌는 중)이면 쓰지 않는다 */
    return { files: j.files, res: new Response(JSON.stringify(j), { headers: { 'Content-Type': 'application/json' } }) };
  } catch (_) { return null; }
}
function hex(buf) { return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join(''); }
async function reusable(path, want, olds) {
  if (!want || !/^[0-9a-f]{64}$/.test(want) || !self.crypto || !crypto.subtle) return null;
  for (const old of olds) {
    try {
      const hit = await old.match(path);
      if (!hit || !hit.ok) continue;
      if (hex(await crypto.subtle.digest('SHA-256', await hit.clone().arrayBuffer())) === want) return hit;
    } catch (_) {}
  }
  return null;
}
async function notifyProgress(done, total) {
  try { for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ type: 'ps-sw-progress', release: CACHE, done, total }); } catch (_) {}
}
async function precache(cache, path, files, olds, stats) {
  const old = files ? await reusable(path, files[path], olds) : null;
  if (old) { await cache.put(path, old); stats.reused++; if (stats.tick) stats.tick(); return; }
  let res;
  try { res = await fetchFresh(path); } catch (e) { if (CORE.includes(path)) await notifyInstallFailed(path, e); throw e; }   /* 3.264 — 필수 파일이 막히면 어느 파일인지 알린다 */
  await cache.put(path, res); stats.fetched++; if (stats.tick) stats.tick();   /* 3.060 — 진행 알림(받은 뒤에만 센다) */
}
/* 한꺼번에 백 개를 열지 않는다 — 옛 본문을 해시하려고 읽는 메모리(아이패드)를 묶어 둔다 */
async function eachLimit(list, n, fn) {
  let i = 0; const run = async () => { while (i < list.length) { const k = i++; await fn(list[k]); } };
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, run));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const man = await readManifest(), files = man ? man.files : null, stats = { reused: 0, fetched: 0 };
    const olds = files ? await Promise.all((await caches.keys()).filter(k => isReleaseCache(k) && k !== CACHE).reverse().slice(0, 2).map(k => caches.open(k))) : [];

    /* 3.060 — 받는 만큼 열린 화면에 알린다(update-progress.js 의 «새 버전 받는 중 42%»). 판 이름과 개수뿐 — 내용 없음 */
    const prog = { done: 0, total: SHELL.length, at: 0 };
    stats.tick = () => { prog.done++; if (prog.done < prog.total && Date.now() - prog.at < 200) return; prog.at = Date.now(); notifyProgress(prog.done, prog.total); };

    // 필수 파일은 원자적으로 취급한다. 하나라도 실패하면 install이 실패하고 이전 SW가 유지된다.
    await eachLimit(CORE, 6, path => precache(cache, path, files, olds, stats));

    // 선택 파일은 가능한 만큼 준비한다. 누락 파일은 첫 사용 시 네트워크에서 채운다.
    await eachLimit(OPTIONAL.filter(p => !CORE.includes(p)), 6, async (path) => {   /* 두 목록에 다 있는 것(board.html)은 한 번만 */ try { await precache(cache, path, files, olds, stats); } catch (_) { stats.tick(); } });
    delete stats.tick;
    if (man) { try { await cache.put(MANIFEST, man.res); } catch (_) {} }
    /* 진단: 이번 install 이 몇 개를 옮겨 담고 몇 개를 받았나(앱 설정 › 데이터 › «진단 보기»가 읽을 수 있는 자리 — 판 캐시 안) */
    try { await cache.put('/__ps_sw_install__', new Response(JSON.stringify({ at: Date.now(), release: CACHE, manifest: !!files, ...stats }), { headers: { 'Content-Type': 'application/json' } })); } catch (_) {}

    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const ready = await Promise.all(CORE.map(path => cache.match(path)));
    if (ready.some(hit => !hit)) {
      // 새 캐시가 불완전하면 이전 캐시를 삭제하거나 기존 클라이언트를 가져오지 않는다.
      throw new Error('core-cache-incomplete');
    }

    // Keep each already-open document on its own release until its safe reload.
    // Persist bindings because a browser may terminate this worker between requests.
    const keys = (await caches.keys()).filter(isReleaseCache);
    const previous = keys.filter(key => key !== CACHE).at(-1);
    const live = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const keep = new Set([CACHE, previous].filter(Boolean));
    for (const client of live) {
      const bound = await clientRelease(client.id);
      const version = htmlRelease(new URL(client.url));
      const release = keys.includes(bound) ? bound : keys.includes(version) ? version : previous || CACHE;
      await bindClient(client.id, release); keep.add(release);
    }
    const meta = await caches.open(CLIENT_CACHE);
    const ids = new Set(live.map(client => client.id));
    for (const request of await meta.keys()) {
      if (!ids.has(new URL(request.url).pathname.split('/').pop())) await meta.delete(request);
    }
    await Promise.all(keys.filter(key => !keep.has(key)).map(key => caches.delete(key)));
    await self.clients.claim();
    // 2.949 — 활성화 순간 이미 숨어 있던 옛 탭의 «숨김 시작»을 적어 둔다(새로 열지는 않는다 — 문서 자신에게 먼저 기회를).
    stuckLast = 0; try { await stuckCheck(); } catch (_) {}
  })());
});

// This namespace contains only release names, never user data or credentials.
const CLIENT_CACHE = 'process-client-releases-v1';
function isReleaseCache(name) { return /^process-\d+\.\d+(?:\.\d+)?$/.test(name); }
function clientKey(id) { return new URL('/__ps_client_release__/' + encodeURIComponent(id), self.location.origin).href; }
async function clientRelease(id) {
  if (!id) return null;
  const hit = await (await caches.open(CLIENT_CACHE)).match(clientKey(id));
  return hit ? hit.text() : null;
}
async function bindClient(id, release) {
  if (id) await (await caches.open(CLIENT_CACHE)).put(clientKey(id), new Response(release));
}
/* Old clients keep their own release. Notify them, but only the document's
   verified save barrier may navigate. Hidden duration is not a save receipt. */
const STUCK_RELOAD_ON = true;
const STUCK_CHECK_MS = 60 * 1000;
let stuckLast = 0;
async function stuckCheck(now = Date.now()) {
  if (!STUCK_RELOAD_ON || now - stuckLast < STUCK_CHECK_MS) return 0;
  stuckLast = now;
  let notified = 0;
  for (const client of await self.clients.matchAll({ type: 'window' })) {
    try {
      const url = new URL(client.url);
      if (client.frameType !== 'top-level' || url.origin !== self.location.origin || url.pathname !== '/studio/app.html') continue;
      const release = await clientRelease(client.id);
      if (!release || release === CACHE) continue;
      client.postMessage({ type: 'ps-update-available', release: CACHE });
      // Older documents already understand this ready notification and expose
      // their own save-before-update button. Never navigate an unresponsive tab.
      client.postMessage({ type: 'ps-sw-progress', release: CACHE, done: 1, total: 1 });
      notified++;
    } catch (_) {}
  }
  return notified;
}
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'ps-release-query' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ release: CACHE });
  }
});
function htmlRelease(url) {
  const v = url.searchParams.get('v');
  return /\.html$/.test(url.pathname) && v && /^\d+\.\d+(?:\.\d+)?$/.test(v) ? 'process-' + v : null;
}
async function requestRelease(event) {
  const request = event.request, url = new URL(request.url);
  const topNavigation = request.mode === 'navigate' && request.destination === 'document';
  let release = topNavigation ? CACHE : await clientRelease(event.clientId);
  // A newly opened iframe has no clientId yet. Its shell already supplies PS_BUILD.
  if (!release && request.mode === 'navigate') release = htmlRelease(url);
  if (!release) release = CACHE;
  if (event.resultingClientId) {
    try { await bindClient(event.resultingClientId, release); }
    catch (error) {
      // 용량이 차도 이미 설치된 파일은 읽을 수 있다. 새 문서의 기본값은 현재 판이다.
      // 옛 판은 연결 기록 없이는 하위 스크립트가 현재 판과 섞이므로 열지 않는다.
      if (!error || error.name !== 'QuotaExceededError') throw error;
      if (release !== CACHE) return null;
    }
  }
  return release;
}
function updateRequired() {
  return new Response('새 버전이 준비되었습니다. 작업을 저장한 뒤 앱을 다시 열어 주세요.', { status: 409, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
async function cacheFirst(request, release = CACHE) {
  const cache = await caches.open(release);
  const url = new URL(request.url);
  let hit = await cache.match(request, { ignoreSearch: false });
  if (!hit && url.origin === self.location.origin && SHELL_PATHS.has(url.pathname)) {
    hit = await cache.match(url.pathname);
  }
  if (hit) return hit;
  // Old optional files may never have downloaded. Do not inject current code
  // into an old document; its existing safe-reload flow can finish the update.
  if (release !== CACHE && (request.mode === 'navigate' || /\.(?:html|js)$/i.test(url.pathname))) {   // 2.897 — css 는 막지 않는다: 409 글자를 받으면 옛 화면이 디자인 없이 떴다(작전판 내보내기 메뉴 펼침)
    return updateRequired();
  }

  const res = await fetch(request);
  if (res && res.ok) {
    try { await cache.put(request, res.clone()); } catch (_) {}
  }
  return res;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res && res.ok) {
      try { await cache.put(request, res.clone()); } catch (_) {}
    }
    return res;
  } catch (error) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw error;
  }
}

function isVersionedStatic(url) {
  return SHELL_PATHS.has(url.pathname)
    || url.pathname.startsWith('/vendor/')
    || /\.(?:css|js|woff2?|png|jpe?g|webp|svg|ico)(?:$|\?)/i.test(url.pathname);
}

// 빠진 화면 자리에 앱 셸을 넣으면 그 안에서 다시 앱과 동기화가 시작된다.
// 같은 주소(판 번호 · 보기 포함)를 이 프레임 안에서만 다시 요청한다.
function unavailableFrame() {
  return new Response(`<!doctype html><html lang="ko" data-ps-frame-unavailable>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>화면을 열 수 없어요</title>
    <style>
      :root{color-scheme:light dark;font:1rem/1.6 system-ui,sans-serif}
      body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;word-break:keep-all}
      main{padding:1rem}h1{font-size:1.15rem}a{display:inline-block;padding:.65rem 1.4rem;border:1px solid;border-radius:.6rem;color:inherit;text-decoration:none}
    </style>
    <main><h1>이 화면을 열 수 없어요</h1><p>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p>
    <a href="">다시 시도</a></main></html>`, {
    status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

self.addEventListener('fetch', (event) => {
  // 2.949 — 옛 판 탭 관찰은 모든 요청(다른 출처·POST 포함)에서 1분에 한 번. 응답에는 손대지 않는다.
  if (STUCK_RELOAD_ON) { try { event.waitUntil(stuckCheck().catch(() => 0)); } catch (_) {} }
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 3.401 — 영상은 가로채지 않는다(브라우저가 조각(Range)으로 받는다 · 캐시에 통째로 담지 않는다)
  if (/\.(mp4|webm)$/i.test(url.pathname)) return;

  const isHTML = request.mode === 'navigate' || /\.html$/i.test(url.pathname);
  if (isHTML || isVersionedStatic(url)) {
    // 실행 화면과 버전 정적 파일은 서버 왕복 없이 즉시 연다.
    event.respondWith((async () => {
      const frame = request.mode === 'navigate' && request.destination === 'iframe';
      const release = await requestRelease(event);
      if (!release) return updateRequired();
      try {
        const res = await cacheFirst(request, release);
        return frame && res.status >= 500 ? unavailableFrame() : res;
      } catch (error) {
        if (frame) return unavailableFrame();
        if (request.mode === 'navigate' && request.destination === 'document') {
          const cache = await caches.open(release);
          const shell = await cache.match('/studio/app.html');
          if (shell) return shell;
        }
        throw error;
      }
    })());
    return;
  }

  // 같은 출처의 비정적 GET만 네트워크 우선. Supabase 등 외부 API 요청은 가로채지 않는다.
  event.respondWith(networkFirst(request));
});
