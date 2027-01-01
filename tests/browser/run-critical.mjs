import path from 'node:path';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),pw=require(process.env.PS_PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const suites={
  // Keep the same coverage while exposing selection UI failures in a short job.
  selection:['fold-board-tools','phone-board-readonly','board-player-panel-drag','board-color-palette','board-selection-menu','board-page-clipboard',
  /* 3.264 — board2 웹킷이 느린 실행기에서 20분 한도에 두 번 닿았다(staging 15.7분 → 같은 시험이 고르게 30% 느려 19.5분). 긴 넷(선수 시선 · 보관함 둘러보기 · 패턴북 · 미드필드 교본, 웹킷 합 4~5분)을
     3분짜리 selection 으로 옮겨 board2 를 15분 안쪽에 둔다 — 새 board2 시험은 먼저 이 묶음들의 웹킷 실측 합을 본다. */
    'board-player-eye','patternbook','textbook-midfield'],
  /* 2.991 — board 가 25개로 늘어 WebKit 잡이 14~15분 걸렸고, release-gate 를 12분만 기다리는 Netlify 게시(scripts/verify-release.mjs)가
     staging 마다 멈췄다. 같은 테스트를 시간(WebKit 실측)으로 둘에 나눠 CI 가 나란히 돌린다 — board: 판·보관함 / board2: 애니메이션·내보내기·미팅·패턴북 등. */
  board:['vault-folder-scroll','equipment-size-stable','gamemodel-sync','vault-board-isolation','vault-board-draft','vault-bridge-3317','board-rescue-3278','board-fmstadio','board-fmstadio2','board-jersey','board-edit-view','board-kit-preview','board-kit-more','board-savebar','board-vault-save','vault-folder-delete','vault-folder-order-3421','vault-folder-visibility','team-library-load','gamemodel-vault-import','board-new-board','board-settings-strip','board-look-per-work','board-3d-default','board-3d-look','board-stadium-ground','board-3d-marquee','board-3d-ipad-safe','board-editor-flat','board-settings-hierarchy','board-full-name','team-load-position','team-photo-crop','shape-menu-3141','board-popups-3141'],
  board2:['board-pitch-all-pages','training-pdf-sections','player-eye-renderer','meeting-work-pages','meeting-formation','meeting-new-look','meeting-view-3130','meeting-pitch-pick','board-quick-export','board-pdf-save-3204','board-import-safe-3123','board-vault-pages-3137','team-load-all-scenes','page-switch-play','anim-erase-export','anim-export-once','meeting-names-video','meeting-upgrade','gamemodel-anim','gamemodel-attach-pages','board-feedback-2975','anim-all-pages','anim-photo-pages','anim-photo-missing','anim-export-fit','anim-orient','shaper-ball','phone-page-strip','vault-phone-view-3134','rondo-grid','board-pitch-photo','board-shortcuts-3143','board-text-polish','board-reports-3254','board-grass-mow-3255'],
  identity:['board-open-chooser-3297','session-team-picker','session-composer','session-consistency','month-quick-detail','admin-content-play','admin-user-made','admin-safety','board-boot','cache-wait','admin-errors','service-worker-update','update-notice','account-team-switch','workspace-held-review-3146','workspace-guard-storage','workspace-late-save','workspace-board-draft','mobile-oauth-recovery','schedule-phone','phone-app-more','board-settings-manual','year-weekdays'],
  storage:['vault-shared-copy-3437','storage-conditional','items-stale-round-block','storage-optimize-coalesce','svg-guard','storage-safety','personal-docs-sync','library-insert-ack','library-read-revision','team-library','private-board-isolation','board-guest-save','roster-main-save','scout-unread-roster','roster-storage-failure-3144','autosave-journal-recovery','letter-pack','vault-file-import','community-process','letter-social','community-quality','community-elmiha','community-board','community-view-look','community-library','community-detail','community-cards','vault-examples','warm-tabs','thumb-diet','phone-boot-vault','vault-open-memory','match-wait-schedule-quota','match-mirror-quota-recovery','process-save-quota','sync-stall-report','crash-breadcrumb','storage-kept-prune'],
  idp:['eval-paper-3361','eval-paper-team-3361','match-board-tools','match-formats-8','match-fmt-3118','match-live','match-live-vault','match-ob-tray','match-board-vault','match-meet-parts','match-lock-3137','match-large-schedule','match-board-show','availability','day-routine-3441','avail-year-split','idp-story-dedup','support','support-image','squad-phone','player-workspace','player-quick-edit','session-planner-links','player-bulk-depth','scouting-integration','review-training','idp-coach-goals','team-heads','learn-gm-loop','idp-pub-wipe','idp-cache-source'],
  /* 3.012 — 보드 끌기 성능은 WebKit 에서 혼자 149~223초(테스트 하나 240초 한도)였다. 느린 러너 하나가 board 잡 전체와 배포(release-gate)를 막지 않게
     자기 묶음으로 떼고, 이 테스트만 한도를 360초로 둔다(PER_TEST_MS) — 묶음이 혼자라 잡은 7분 안쪽, Netlify 의 12분 대기 안이다. */
  // 3.566 — WebKit board가 두 번 20분을 넘겨 색상·깊이, 훈련장 배치, 인쇄를 관련 묶음에 분산한다.
  boardperf:['board-depth','board-palette-colors','board-portrait-goal-3145','board-drag-performance','board-pencil','board-bounds-3320'],   /* 3.025 — 펜슬 그리기(손바닥 · 중간 점 · 프레임당 한 번 · 3D 투영 · 호버) */
  /* 3.012 — CI 밖에 있던 브라우저 시험 22개(저장·복구·로그인·안내·IDP·선수단·훈련). CI 에 없어서 넷이 조용히 낡아 있었다(dock-white 는 2.614 CSS 사본과
     비교하는 일회용 점검이라 넣지 않는다). Chromium 실측 합 7분 남짓이라 둘로 나눠 다른 묶음과 나란히 돈다 — entry: 진입·계정·안내 / records: 기록·저장·선수단·훈련.
     first-work 는 guidance.mjs 를 import 만 하는 옛 이름이라 넣지 않는다(같은 시험이 두 번 돈다). */
  entry:['admin-logout-handoff','admin-operations','admin-support','autosave-status','root-child-save-state','guidance','ipad-team-navigation','mobile-oauth','oauth-same-document','quiet-entry','phone-start','install-door','board-cold-restore','vault-hidden-previews','permissions-filter','csp-report-only'],   /* 3.085 install-door — 홈 화면 설치 문 · 한 번 뜨는 안내 */
  records:['team-criteria','idp-player-matches','idp-start','idp-weekly-growth','match-lineup','personal-large-upload','roster-history-review','roster-projection','roster-recovery','save-status-layout','storage-commit','team-position-delete','training-context','training-dock-layout','coach-idp-entry','invite-link-export','board-reports-3155','board-rotation-fade','board-feedback-3163','board-page-history','squad-cards','schedule-group-visibility']
};
suites.identity.push('update-delivery','update-client-lifecycle','one-window-3276');   /* 3.275 한 기기 한 창 */
suites.identity.push('crash-crumb-lag-3321');   /* 3.321 — 데스크톱 탭 종료 기록: 방금 떠난 창(잠금은 놓였는데 표식 삭제가 늦게 닿음)은 죽은 탭이 아니다 · 남은 표식은 그대로 보낸다 — one-window-3276 흔들림의 까닭 */
suites.records.push('multipitch-rotation','board-settings-pitches');
suites.records.push('sched-session-recovery');
suites.board.push('board-scout-import','board-roster-import','training-depth-bibs');
suites.identity.push('sched-scope-staff-3417');   /* 3.417 — «일정»을 지정받은 코치는 일정 잠금과 상관없이 편집(제보 d78d27f4) */
suites.identity.push('roster-view-click-3416');   /* 3.416 — 누르는 사이 다시 그려져도 «명단 · 포지션» 누름이 살아 있다 */
suites.identity.push('match-list-click-3434');   /* 3.434 — 경기 목록 줄을 누르는 사이 다시 그려져도 누름이 산다(같은 글이면 목록을 그대로) */
suites.identity.push('cond-report-3415');   /* 3.415 — 선수 «내 몸» · 팀 컨디션 리포트(PDF). idp 묶음은 웹킷에서 20분 한도에 닿아 identity 로 */
suites.idp.push('squad-group-change');
suites.entry.push('coach-library-refresh','vault-browse');
suites.entry.push('vault-send-3420');   /* 3.420 — 보관함 ⋯ «다른 워크스페이스로 복사…» → 그 공간 보관함에 도착 */
suites.entry.push('vault-multi-del-3425');   /* 3.425 — 보관함 «선택» → 띠 «삭제» → 확인 창 → 내 자료만 한 번에 삭제 */
suites.entry.push('train-coedit-3430');   /* 3.430 — 함께 고치기 폴더: 남이 만든 훈련 고치기 문 · 여는 사이 고친 곳 띠 · 블록마다 합쳐 저장 · 서버 줄 주인 그대로 */
suites.identity.push('scout-quick-add-3449');   /* 3.449 — 스카우팅 표 위 한 줄 등록 · 확인 중에도 등록(제보 20431978) */
suites.identity.push('scout-edit-hold-3419');   /* 3.419 — 후보 문서 «확인 중»에 누른 단계 · 포지션을 쥐었다가 저장(제보 ccf54027) */
suites.identity.push('scout-twin-3421');   /* 3.421 — 선수단 · 후보 문서에 같은 id 가 함께 있던 줄 · «구분 › 우리 선수»(제보 a749a44d) */
suites.identity.push('offline-board-3428');   /* 3.428 — 인터넷 없이 다시 연 앱: 작전판 · 보관함은 «오프라인이에요» 덮개에 안 가린다 · 미리 받은 훈련 보기 · 그리고 저장 · 다시 열어도 남음 · 팀 화면은 덮개 그대로 · 연결되면 올라감 */
suites.records.push('scout-dup-rows-3386');   /* 3.386 — 스카우팅 후보 줄이 겹쳐 쌓이지 않는다(제보 a1e2b866): 회차 중 다시 읽기 · 프로필 열기 · 자리에 붙이기 · 겹친 줄 접기 */
suites.identity.push('items-stale-receive-3444');suites.idp.push('avail-held-row-3281');suites.idp.push('items-stale-held');suites.idp.push('avail-table-3308');suites.idp.push('avail-absent-keep');   /* 3.295 — 보관된 선수 행(journal + 기기 묶음 영수증)은 새 판 적용 · 화면 떠나기 전 저장 확인을 막지 않는다(held) · 알약 «일부 변경 보관» · 고르면 풀림 */   /* 3.281 — 보관된 선수 행(sq:<id>)이 있는 기기에서 가용인원 기록: 통짜 문서만 기다려 기록 · 보관 그대로 · 멈추면 까닭과 가는 길(e6fc5d26 · de2e508c) */
suites.records.push('training-toolbar-layout');
suites.records.push('schedule-thumb-ref-3315');
suites.records.push('sched-board-play-3329');
suites.records.push('sched-pic-view-3379');   /* 3.379 — 그림 한 장인 일정 줄의 «그림 보기»(제보 c1bad13d) */
suites.identity.push('sched-lib-page-3394');   /* 3.394 — 세션 채우기 «＋ 블록»에서 보관함 훈련 한 장만 쌓기 */
suites.identity.push('sched-vacation-3380');   /* 3.380 — 일정 종류 «휴가»(제보 9f762d66) */
suites.records.push('train-play-status-3331');   /* 3.331 — 일정 훈련 ▶ 를 닫고 돌아오면 상태 줄이 «기기에 저장 중…»에 머물던 것(보관함 목록으로 떠날 때 초안 영수증 확인) */   /* 3.329 — 일정에 가져온 작전판 줄의 ▶ → 보기 전용 슬라이드쇼(그 페이지부터 · 재생) → 닫으면 일정 · 보관함 · 작업 보드 그대로 */   /* 3.315 — 일정 사본의 그림은 참조만(화면 · 저장 · 새로고침 · 옛 사본 다이어트) */
suites.board2.push('board-training-edit','meeting-cover','meeting-reserve','meeting-reserve-edit');
suites.board2.push('board-import-keep-first-3440');   /* 3.440 — 한 장뿐인 작업 보드의 첫 장에 선수만 있어도 여러 페이지 가져오기가 그 장을 걷지 않는다 · 정말 빈 장은 예전처럼 걷힌다 */
suites.board2.push('board-import-own-look-3440');   /* 3.440 — «보드 가져오기»: 가져온 페이지는 보관함에서 보던 설정 그대로 · 원래 페이지는 그대로 · 묶음 안에서만 함께 바뀜 · 되돌리기 · 저장 뒤에도 */
suites.board2.push('meeting-slide-transition');   /* 3.256 — 미팅 슬라이드 넘김: 같은 팀 · 번호만 잇기 · 넘기는 중 저장 막기 */
suites.board2.push('meeting-page-flip-3369');suites.board2.push('meeting-save-3424');   /* 3.369 — 미팅 «페이지 보기» 넘길 때 깜빡임: 틀을 다시 싣지 않고 같은 문서에서 바꾼다 */
suites.board.push('board-flat-turf-3263');   /* 3.263 — 평면 잔디: 잎결 · 실사 잔디 줄 약 4m · 가로 · 세로 · 운동장 카드마다(board2 웹킷은 20분 한도에 닿아 board 로) */
suites.board.push('board-page-thumb-diet-3288');   /* 3.288 — 페이지 장면 썸네일은 저장으로 나가는 사본에서만 뗀다 · 다시 열면 장면 줄이 다시 그린다(제보 de2e508c) */
suites.board.push('team-load-team34-3288');   /* 3.288 — 저장 팀을 팀 3 · 4 에도(제보 29c97fc5): 자리 그대로 · 남는 선수와 판에 없는 팀은 대기 줄 둘째 줄 · 다른 팀을 덮지 않는다 */
suites.selection.push('board-more-teams-3294');   /* 3.294 — 팀 추가: 팀 넷 + «팀 추가» → 팀 10까지 두 줄 · 쓰는 만큼만(저장 → 새로고침) · 새 팀 색 · 유니폼 · 그림 · 저장 팀 불러오기 · «한 번에 놓기»가 겹치지 않는다 */
suites.selection.push('team-library-delete-3446');   /* 3.446 — 보관함 «팀 등록»의 «이 팀 삭제»: 확인 → 그 팀만 · 기기 저장 둘 다 · 취소는 그대로 */
suites.selection.push('board-team-clear-3446');   /* 3.446 — 팀 지우기: 보드 설정 › 지우기·초기화 의 팀 칩 → 이 장면과 뒤 장면 · 되돌리기 한 번 */
suites.selection.push('mobile-editors');
suites.selection.push('board-quick-depth-3300');   /* 3.300 — 휴대폰 빠른 보드: 포메이션 · 선수단 순서 · 자리 시트 · 붙여넣기 → 보관함 작전판(뒤 순번 depth) → 보기 · 이름 고치기 · 쓰던 보드 이어서 · 아이패드 같은 판 */
suites.selection.push('phone-board-roster-3393');   /* 3.393 — 폰보드 선수 불러오기(가용인원) */
suites.selection.push('board-phone-board-3327');   /* 3.320 — 폰보드: 폰 아래 메뉴 탭 · 세로 편집기 · 보관함 작전판(phone 표시 · «폰보드» 칩) · 다시 고치기 · 아이패드엔 탭 없음 */
suites.selection.push('board-vision-carry-3271','board-position-direct-3271');   /* 3.271 — 시야 · 시선은 이 페이지에만 + 이 장면부터 뒤로(756c0a48) · 오른쪽 클릭 창의 포지션(0033117a) */
suites.selection.push('board-position-number-3421');
suites.records.push('board-pitch-dock');  /* 작전판과 훈련 설계의 하단 도구가 패널 전환과 창 크기 변경 후에도 운동장 가운데에 놓인다. */
suites.board.push('board-page-undo-3271');
suites.board.push('board-draft-menu');
suites.selection.push('weekly-notice');
suites.board.push('board-draft-divergent-3302');   /* 3.302 — 초안의 두 사본이 달라도 편집이 저장되고 알약이 뜨지 않는다 · 두 사본은 보관 키에 그대로 · 보관 실패면 예전처럼 막음 · 저장 뒤 알약 걷힘 */
suites.board.push('board-draft-two-window-3336');   /* 3.336 — 같은 계정 창 둘: 다른 창이 초안 칸을 고친 뒤에도 이 창의 편집이 저장되고 새 판 적용 장벽이 막히지 않는다 · 다른 창의 초안은 보관 키에 그대로 */
suites.records.push('board-train-grid-3338');   /* 3.338 — 훈련 격자: 운동장 가운데 기준 · 칸이 딱 맞게(11인제 · 8인제 · 운동장 여럿은 카드마다) · 격자 자석은 그 카드 칸 · 선 골대(둥근 ㄷ 자 · 망 없음 · 3D 입구 여섯) · 내보내기 */
suites.records.push('multipitch-fit-3340');   /* 3.340 — 운동장 여럿 «모양 그대로»(B안): 옛 판(표식 없음)은 예전 배치 · 선수 그대로 · 같은 개수를 다시 누르면 새 배치 + 되돌리기 · 2 · 3 · 4 · 6 × 규격 셋 실제 비율 · 판 안 · 예전보다 큼 · 가로 카드 골대 좌 · 우(3D 바깥 · 높이) · 세로 판 · 왕복 · 내보내기 · 훈련 격자 · 3D 띠 — 데스크톱 · 아이패드 · 폰 */
suites.board2.push('print-pick-3381');   /* 3.381 — 보관함 훈련 파일 PDF «넣을 훈련» 줄: 끄면 종이에서 빠지고 번호는 파일 순서 · 한 장에 N개 · 마지막 하나 · 모두 · PDF 쪽 수 · 다시 열면 전부 · 세 폭 */
suites.board2.push('editor-print-tok-3382');   /* 3.382 — 훈련 만들기 화면 · 썸네일 · 인쇄(훈련 하나 · 둘) · 작전판의 토큰이 운동장 대비 한 지름 · 불러오기 [3]×0.68 */
suites.selection.push('training-grid-snap-3302');   /* 3.302 — 훈련 편집기는 격자에 붙는 것이 기본: 놓기 · 끌기 · ⌘/Ctrl 로 한 번 자유 · 선 끝은 선수에 묶임 · 끄기 · 나가면 작전판 그대로 */
suites.board.push('anim-token-over-handle-3302');   /* 3.302 — 장면 사이에 조금 움직인 선수: 곡선 손잡이가 덮어도 토큰이 잡혀 끌린다 · 긴 동선의 손잡이는 그대로 */
suites.selection.push('board-motion-marks-3302');   /* 3.302 — 잔상은 가늘어지는 꼬리 하나 · «시야» 단추가 끔 → 방향 표식 → 시야 → 끔 · 뒤 장면까지 · 재생 · 내보내기 */
suites.selection.push('board-grass-natural-3303');
suites.selection.push('board-mow-3326');   /* 3.326 — 잔디 무늬 여덟 칸 · 평면과 3D 가 같은 값 · «없음»이면 3D 도 줄 없이 */
suites.selection.push('board-mow-gap-3332');   /* 3.332 — 잔디결 간격(3 · 4 · 5 · 6 · 8 · 10m) · 하프라인 기준 · 평면과 3D 같이 */
suites.selection.push('board-motion-tab-3347');   /* 3.347 — 보드 설정 «움직임» 탭: 공 · 팀마다 잔상 · 공 보기(방향 표식) · 모든 장면 · 되돌리기 */
suites.selection.push('board-toast-editing-3319');   /* 3.319 — 훈련 편집에서 도구 옵션 띠가 열린 채 뜬 알림은 띠 위 한 줄(위 · 아래 고정으로 늘어난 632px 상자 아님) */
suites.selection.push('board-3d-pitch-3316');   /* 3.316 — 3D 잔디 색은 평면 피치(네이비 · 화이트 · 딥그린 · 직접 색 · 실사 + 밝기/연하기)를 따른다 */   /* 3.303 — 3D «잔디만 · 간단»: 바닥은 잔디 한 장(판 테두리 안팎 밝기 같음 · 조명 기둥 · 따로 칠한 어둠 없음 · 멀수록 어둡게) · 전체 경기장 · 그리드 판은 그대로 */
suites.selection.push('board-tv-clean-3304');   /* 3.304 — 장면 줄은 번호 칩(그림 없음 · 그림을 만들지 않음) · 보관함 «전체화면»은 위쪽 띠(페이지 탭 · 보기 옵션)를 걷고 ‹ n / m › 가 도크를 덮지 않는다 */
suites.selection.push('board-fold-top-3306');suites.selection.push('board-header-row-3309');
suites.selection.push('board-anim-pause-3335');   /* 3.335 — 작전판 «일시 정지»는 그 자리에서 멈춤 · ▶ 이어서 · ■ 재생 전으로 · 멈춘 판을 누르면 재생 전 장면(제보 a076fa6e) */
suites.selection.push('board-reports-3311');   /* 3.311 — 그리기 도구 제보 묶음: 토큰 안의 화살 머리는 가장자리에 · 끝 모양은 집안마다 · 우클릭 창은 고른 그림에만 · 채움 없음 · 단축키 여섯 */   /* 3.306 — 아래 도크의 «도구 접기»(단추 · ⌘.)는 위쪽 띠도 같이 접고 «도구 펼치기»로 같이 편다 · 판은 제자리 · 새로고침 뒤에도 같이 · 보관함 편집기의 맨 위 줄(저장 · 나가기)은 남는다 */
suites.selection.push('board-lob-front-3391');   /* 3.391 — 로빙 패스의 곡선 · 머리는 선수 토큰 위(#lobFrontLayer) · 그림자 · 누르는 선은 아래 · 곡선 밑 선수 끌기 · «맨 뒤 · 맨 앞» · 내보내기(제보 2c7a6efe) */
suites.board.push('vault-edit-update-3291');   /* 3.291 — 보관함 항목을 연 채 저장할 게 없으면 새 판 적용 통과 · 저장 안 한 변경은 blocked:vault-edit · 저장이 editedAt 을 찍어 팀 서버에 올라간다 */   /* 3.271 — 페이지 추가 · 복제 · 삭제 되돌리기(1bc9b7d4) — board2 웹킷은 20분 한도에 닿아 board 로 */
suites.selection.push('board-shape-delete-carry-3282');   /* 3.282 — 지운 그림은 이 장면부터 뒤 장면에서도(74e59fd4) · 알림의 «이 장면만» */
suites.selection.push('board-arrange-3396');   /* 3.396 — 배치 줄: 고르면 뜨는 정렬 · 간격(0.5m) · 장비 한 번에 돌리기 · 구역 정가운데 · 둘레에 세우기(훈련 만들기에서도) */
suites.entry.push('sync-diagnosis','team-mobile','mobile-navigation');
suites.entry.push('admin-metrics');
suites.entry.push('player-bulk-touch','phone-consistency','touch-targets');
suites.entry.push('schedule-fab-phone-3273');   /* 3.273 — 폰 일정의 떠 있는 «＋ 오늘에 추가»: 폭 112 · 글자 양옆 여백(3.218 의 min-width:44px 에 눌렸다) */
suites.entry.push('note-export');suites.entry.push('note-picture-3279');suites.idp.push('profile-app-3280');suites.boardperf.push('items-stale-bulk-3281');   /* 3.265 — 개인 노트 «내보내기»(PDF로 저장 · 인쇄 · 이미지 저장) */
suites.board2.push('team-training-locales');
suites.entry.push('i18n-english-shell');   /* 영어 모드 셸: 한글이 남지 않음 · 한국어로 되돌리기 · 한국어 사용자는 영어 사전을 받지 않음 · «학습» 없는 다섯 칸 */
/* 3.272 — storage 묶음이 두 엔진 모두 20분 한도에 닿았다(PR #800 — 시험 합 16.4분 + 준비). 긴 셋(roster-outbox-full · xss-synced-docs · xss-synced-docs-team, 약 4.7분)은
   3~5분에 끝나는 boardperf 묶음에서 돈다 */
suites.storage.push('community-youtube','community-ideas');
suites.storage.push('roster-pending-quota');
suites.storage.push('roster-mirror-after-diet-3315');   /* 3.315 — 그림을 품은 옛 일정 사본(8MB 급)으로 가득 찬 작은 저장소: 회차가 사본을 서버 원문(참조만)으로 바꾼 뒤 선수단 거울 쓰기가 성공한다(scout_mirror_write 0건 · 51명 · 선수단 화면) */
suites.boardperf.push('roster-outbox-full');
suites.boardperf.push('player-note-import');
suites.records.push('team-emblem','team-uniform');
suites.boardperf.push('items-approved-release','roster-parallel-edits');
suites.boardperf.push('roster-mirror-write-order');   /* 3.327 — 같은 회차 안에서 일정 다이어트 쓰기(8MB → 참조만)가 내려앉은 뒤 선수단 거울을 쓴다(PR #888 CI 가 잡은 경합 — storage 묶음은 20분 한도에 가까워 여기) */   /* 3.253 — 선수 변경 묶음으로 가득 찬 작은 저장소에서 부팅 · 저장(제보 e6fc5d26) */
suites.boardperf.push('xss-synced-docs');   /* 3.271 — 팀원이 동기화로 보낸 IDP · 일정 문서가 코치 화면에서 실행되지 않는다(끼워 넣은 값 탐침) */
suites.identity.push('sched-fill-team');   /* «일정 ＋» 시트의 «팀 공통»이 «훈련»을 누르면 A팀이 되던 것 — 팀 공통 · 한 팀 · 여러 팀 */
/* 12/3 — webkit records 묶음이 20분 한도에 세 번 걸려(1205초 취소 · 통과도 1022~1164초) 일정 시험 다섯을 identity(webkit 약 500~630초)로 옮김 */
suites.identity.push('week-intensity-3332');   /* 3.332 주간 요약의 강도 막대 — 요일 축 · 경기를 넣으면 MD 축 */
suites.identity.push('sched-meeting-3409');   /* 3.409 일정 «회의 자료» PDF — 주간 · 월간 · 연간 장 · 넘침 없음 · 가용인원 */
suites.identity.push('sched-day-kind');   /* 한 팀을 OFF 로 돌린 날은 일정 칸 · 요약 · 팀 «오늘» · 주간 PDF 가 모두 OFF(PSSchedule.dayKind) */
suites.identity.push('match-kind-tour');   /* 3.287 — 경기 종류 «대회»: 일정 시트 · 월간 칸 · 월간 팝업(오른쪽 끝 칸도 화면 안) · 경기 목록(공식전) · 경기 정보 */
suites.identity.push('sched-memo-autosave');   /* 세션 시트 «메모» · «장소»: 치는 동안 저장 + psFlushPending · pagehide · visibilitychange(한글 조합 · 새로고침 · 끊긴 동안) */
suites.records.push('train-lib-edit-3395');   /* 3.395 — 저장한 훈련을 다시 열어 고칠 때도 «보관함에서 불러오기»(제보 1209cd3d) · 보기 전용 · 세트피스 · 폰은 없음 */
suites.identity.push('sched-safe-actions');   /* 세션 × 되돌리기 알림 · × 44px · 칸 밖으로 안 잘림 / «지난주 복사»가 잡힌 경기를 안 덮음 / «안 올라간 변경» 줄이 판을 안 밂 */
suites.entry.push('phone-drill-blank');   /* 폰 보기 전용: 장면이 있는 가로 작전판이 빈 화면(숨은 장면 줄 몫으로 판 높이 0) — 보관함 보기 · 전체화면 · 팀 오늘의 훈련 보기, 360 · 390 · 430 */
suites.boardperf.push('xss-synced-docs-team');   /* 3.272 — 명단 · 경기 · 게임모델 · 일정 사전 · 공지 · 팀원 이름 · 코치→선수 문서(코치로 한 번 · 선수로 한 번, 크로미움 약 160초) */
suites.boardperf.push('depth-panel-reorder-3273');   /* 3.273 — «선택한 포지션» 목록에서 끌어 순서 · 이름을 누르면 프로필 바로 */
suites.entry.push('oauth-callback-gate');   /* 3.272 — 남이 만든 #access_token 링크로는 로그인되지 않는다 · 단추로 시작한 로그인 · 초대 링크 · 다른 창 콜백 · 관리자 화면은 그대로 */
suites.entry.push('logout-direct-pages');   /* 3.272 — 로그아웃한 기기에서 팀 화면을 주소로 바로 열어도 자료를 그리지 않는다(data-lock-guard.js) */
suites.identity.push('roster-depth-delete-3426');
suites.boardperf.push('board-smooth-3434');   /* 3.434 — 재생 프레임 맞춤 건너뛰기 · 워터마크 자리 · 글 편집 창 · 셸 저장 상태 줄 · 위쪽 막대 */
suites.boardperf.push('board-smooth-3435');   /* 3.435 — 재생 토큰 자리만 옮기기 · 멈추면 온전히 · 페이지 전환 여백 한 번 · 같은 판 두 번 그리기 건너뛰기 · 깜박임 */
suites.boardperf.push('squad-depth-drag');suites.boardperf.push('board-color-preview-performance');suites.identity.push('idp-update-reload');suites.idp.push('idp-recovery');   /* RGB 색상표를 프레임별로 끌어도 기존 토큰만 갱신하고 손을 놓을 때 한 번 저장 */   /* 12/7 — idp WebKit 이 20분 한도에 닿아 검사 시간을 묶음 사이에서 분산 */
/* roster-season:   /* 시즌별 선수단 — 새 시즌 시작 · 되돌리기 · 지난 시즌 · 졸업생 · 선수별 행은 살아 있다 */
suites.identity.push('roster-season');   /* 시즌별 선수단 — 새 시즌 시작 · 되돌리기 · 지난 시즌 · 졸업생 · 선수별 행은 살아 있다 */
suites.identity.push('roster-season-scout');   /* 미리 만든 시즌 · 예상 명단 · 스카우팅 후보를 시즌에 담기 · 새 시즌에 넘기기 · 되돌리기 */
suites.identity.push('roster-inline-edit-3354');   /* 3.354 — 명단 조별 묶음 · 조/학년 칸 고르개(신입생) · 줄 «⋯» 프로필 수정 · 졸업 처리 */
suites.identity.push('injury-report-3378');   /* 3.378 — 가용인원 › 부상 리포트(팀 · 개인 · A4 그림) */
suites.identity.push('injury-body-3386');   /* 3.386 — 부상 리포트 개인 한 장: 사람 그림 · 세부 자리 · 메모 */
suites.identity.push('roster-year-sort');   /* 명단 조 안 차례 = 학년 → 가나다 · 학년 머리 줄 */
suites.identity.push('team-level-3359');   /* 3.359 — 학교급(초 · 중 · 고 · 대 · 성인팀): 학년 고르개 · 새 시즌 졸업 학년 · 성인팀은 학년 칸 없음 */
suites.identity.push('roster-future-depth-3358');   /* 3.358 — 미리 만든 시즌에도 «포지션» 보기(읽기 전용 판 · 합류 예정 칸 · 보기 이어 가기) · 명단 표 선수 칸 너비 */
suites.identity.push('roster-future-import-3356');   /* 3.356 — 미리 만든 시즌에서 스카우팅 불러오기는 그 시즌에만(지금 명단 그대로) · 빼기 · 새 시즌 시작 때 신입 */
suites.identity.push('roster-quick-edit-3339');   /* 3.339 — 선수단 «명단» 표에서 바로 넣기(Enter · 맨 위 초록 줄) · 여러 명 골라 조 바꾸기 · 명단에서 빼기(삭제 기록 먼저) · 스카우팅에서 불러오기(후보 원장 그대로) · 잠긴 명단 · PS_SIZE=ipad|phone 도 */
suites.idp.push('player-preview','community-podcast','community-publishing');
// WebKit idp exceeded 20 minutes. The same community tests run in both engines alongside selection.
suites.selection.push('community-files-3398');   /* 3.398 — 커뮤니티 «자료실»: 게시판 목록 · 글 · 내려받기 */
suites.selection.push('community-manager-3398');   /* 3.398 — 커뮤니티 «감독» 칸: 경기 · 팀 고르기 · 선발 → 작전판 미팅 → 올리기 · 고치기 · 관리자 */
suites.selection.push('community-profiles-3425');   /* 커뮤니티 «프로필» 칸: 목록 · 한 장 · 올리기 · 내리기 — 3.429: 웹킷 entry 가 이미 19.5~19.8분(한도 20분)이라 이 줄과 위 셋(profile-app · community-files · community-manager, 약 100초)을 웹킷 9분대인 idp 로 옮김 */
suites.selection.push('profiles-repaint-3442');   /* 3.442 — 커뮤니티 «프로필» 칸: 누르는 사이 profilesTab · 다시 그리기가 와도 누름이 산다(같은 내용이면 그대로) · 셸은 한 번만 보낸다 */
suites.identity.push('vault-folder-share-owner-3433');   /* 3.433 — 제보 ecd9258e: 남이 만든 폴더의 ☁ 공유는 알림만(폴더 정보 그대로) · 내 폴더 · 옛 폴더는 예전처럼 */
suites.entry.push('vault-multi-3404');   /* 3.404 — 보관함: ⌘/Ctrl · Shift 로 여러 개 고르기 → 끌어서 폴더로 함께 · 마우스 바로 끌기 · 두 번 눌러 제목 변경 · 로빙 패스 단축키 */
// Staff authorization and phone navigation run in both engines. The two desktop fixtures use Chromium.
suites.records.push('club-access');
suites.idp.push('team-chat-ui-test');
suites.board.push('team-chat-channels-test','vault-meta-edits');
const PER_TEST_MS={'board-drag-performance':360000};   /* 3.012 — 한 테스트 한도(기본 240초)의 예외. 위 boardperf 참고 */
/* 3.012 — 엔진과 상관없이 Chromium 을 직접 띄우는 시험(PS_BROWSER_ENGINE 을 읽지 않는다). WebKit 잡에서는 Chrome 경로가 없어 바로 죽거나
   Chromium 을 한 번 더 돌릴 뿐이라, WebKit 잡에서는 건너뛰고 그렇다고 적는다 — Chromium 잡이 그대로 지킨다. */
// community-library exercises desktop Chromium and phone/tablet WebKit in one run.
const CHROMIUM_ONLY=new Set(['team-chat-ui-test','team-chat-channels-test','player-eye-renderer','guidance','quiet-entry','training-context','community-library','community-detail','community-cards']);
const group=process.env.PS_TEST_GROUP||'all',engines=(process.env.PS_BROWSER_ENGINE||'chromium,webkit').split(',');
if(group!=='all'&&!suites[group])throw Error('Unknown browser test group: '+group);
const tests=group==='all'?Object.values(suites).flat():suites[group],results=[];
for(const engine of engines){
  if(!['chromium','webkit'].includes(engine))throw Error('Unknown browser engine: '+engine);
  for(const test of tests){
    if(engine!=='chromium'&&CHROMIUM_ONLY.has(test)){console.log(JSON.stringify({engine,test,skipped:'chromium-only'}));continue;}
    const output=path.join(root,'test-results',engine,test);fs.mkdirSync(output,{recursive:true});
    const env={...process.env,PS_BROWSER_ENGINE:engine,PS_TEST_OUTPUT:output};
    if(engine==='chromium'&&!env.PS_CHROME_PATH)env.PS_CHROME_PATH=pw.chromium.executablePath();
    const started=Date.now();
    const run=spawnSync(process.execPath,[path.join(root,'tests/browser',test+'.mjs')],{cwd:root,env,encoding:'utf8',timeout:PER_TEST_MS[test]||240000,maxBuffer:8*1024*1024});
    fs.writeFileSync(path.join(output,'runner.log'),(run.stdout||'')+(run.stderr||'')+(run.error?'\n'+run.error.stack:''));
    const result={engine,test,passed:run.status===0&&!run.error,durationMs:Date.now()-started};results.push(result);
    console.log(JSON.stringify(result));if(!result.passed)console.error((run.stderr||run.stdout||String(run.error)).slice(-3500));
  }
}
fs.mkdirSync(path.join(root,'test-results'),{recursive:true});
fs.writeFileSync(path.join(root,'test-results',`critical-${group}-${engines.join('-')}.json`),JSON.stringify(results,null,2));
if(results.some(r=>!r.passed))process.exitCode=1;
suites.entry.push('gamemodel-sheet-3368');   /* 3.368 — 보관함 게임모델 «한 장에서 고르기»: 고르기 · 직접 쓰기 · 다시 고르기 · 자세히 · 세 폭 · 팀 판 그대로 */
