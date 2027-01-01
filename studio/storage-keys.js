/* PROCESS STUDIO — 저장 키 표(피드백 16 · TD-2). 이 앱이 브라우저(localStorage · IndexedDB)에 두는 키는 전부 여기 한 줄씩 있다.
   «무엇이 정본인가»를 코드 전체를 읽지 않고 이 표에서 본다. 표에 없는 키를 코드에 쓰면 tests/storage-keys-registry.test.cjs 가 멈춘다
   (찾는 규칙: scripts/storage-keys-scan.cjs — 혼자 돌리면 표에 없는 키를 적어 준다).
   한 줄 = [키, 동기화, 정본 위치, 구실, 가장 많이 다루는 파일, {of: 복구 · 대기 사본이 지키는 키('*' = 여러 키), mirror: IndexedDB 정본에 localStorage 거울도 쓴다, prefix: 접두사}]
   동기화 — team · personal 은 sync.js KEYS/PERSONAL 과 같아야 한다(시험이 견준다). ps_* 키는 동기화하지 않는다.
   정본 위치 — idb: IndexedDB(window.storage · psSaveShared · 작전판 boardStore), ls: localStorage(scout.html scoutStore 포함). */
(function(root,factory){
  'use strict';
  var api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.PSStorageKeys=api;
})(typeof window!=='undefined'?window:null,function(){
  'use strict';
  var SYNC={team:'팀과 동기화',personal:'개인 공간 기기끼리',member:'팀 · 사람별 문서',library:'보관함 표',board:'작전판 통로',pdoc:'개인 문서 통로(학습 기록 · 개인 게임모델)',blob:'큰 그림',item:'선수별 행(ps_items 표 · 선수 한 명씩)',device:'이 기기만'};
  var HOME={idb:'IndexedDB',ls:'localStorage'};
  var ROLE={data:'자료',recovery:'복구 사본',queue:'보낼 것 · 대기',draft:'작성 중 초안',pref:'화면 설정',seen:'안내 본 표시',session:'계정 · 공간 상태',cache:'다시 만들 수 있는 사본',diag:'진단 기록',probe:'저장 확인용 임시'};
  var ROWS=[
    ['ps_reading_position_v1:','device','ls','pref','community-podcast.js',{prefix:1}],
    ['ps_reading_scroll_v1:','device','ls','pref','community-reading.js',{prefix:1}],
    ['ps_reading_stars_v1:','device','ls','pref','community-reading.js',{prefix:1}],
    ['ps_coach_layout_v1:','device','ls','pref','coach-layout.js',{prefix:1}],
    ['ps_coach_start_v1:','device','ls','pref','coach-start.js',{prefix:1}],
    ['ps_drill_facets_v1:','device','ls','pref','training-planner.js',{prefix:1}],
    ['ps_letter_visitor_v1','device','ls','session','letter-social.js'],
    /* ── 팀 공간에서 팀과 맞추는 키(sync.js KEYS — PERSONAL 은 아래 personal) ── */
    ['cs_assign_v1','team','ls','data','scout.html'],
    ['cs_gamemodel_v1','team','idb','data','scout.html',{mirror:1}],
    ['cs_idp_daily_v1','team','ls','data','idp.html'],
    ['cs_match_del_v1','team','ls','data','scout.html'],
    ['cs_match_roster_v1','team','ls','data','board.html'],
    ['cs_match_v1','team','idb','data','board.html'],
    ['cs_meet_sit_v1','team','idb','data','board.html'],
    ['cs_perms_v1','team','idb','data','sync.js',{mirror:1}],
    ['cs_player_del_v1','team','ls','data','sync.js'],
    ['cs_pmeet_v1','team','ls','data','sync.js'],
    ['cs_psched_v1','team','ls','data','sync.js'],
    ['cs_ptrain_v1','team','ls','data','sync.js'],
    ['cs_pwarm_v1','team','ls','data','sync.js'],
    ['cs_scout_targets_v1','team','idb','data','sync.js',{mirror:1}],   /* scout.html SHARED_IDB · team-files IDB_MIRROR · app.html MIRRORED_IDB 가 거울을 쓴다 — 표에 mirror 가 빠져 있었다(3.314) */
    ['cs_squad_v1','team','idb','data','scout.html',{mirror:1}],
    ['cs_team_attrs_v1','team','ls','data','idp.html'],
    ['cs_team_photos_v1','device','idb','data','team-photos.js'],   /* 저장 팀 선수 → 사진(PSImg 참조). 기기마다 따로 — 동기화하지 않는다 */
    ['cs_team_matches_v1','team','idb','data','sync.js',{mirror:1}],
    ['cs_team_notice_v1','team','ls','data','idp.html'],
    ['cs_team_v1','team','ls','data','process.html'],
    ['cs_terms_v1','team','idb','data','gamemodel.html',{mirror:1}],
    ['cs_themes_v1','team','ls','data','process.html'],
    ['cs_vault_folder_meta_v1','team','ls','data','sync.js'],
    ['cs_vault_folder_tags_v1','team','ls','data','board.html'],
    ['cs_vault_folders_v1','team','idb','data','board.html'],
    ['cs_vault_folder_order_v1','team','idb','data','board.html'],
    ['process_coach_v1','team','idb','data','scout.html',{mirror:1}],
    ['scout_tool_v1','team','idb','data','sync.js',{mirror:1}],
    ['training_sessions_v1','team','idb','data','board.html'],
    /* ── 개인 공간에서만 기기끼리 맞추는 키(sync.js PERSONAL) ── */
    ['cs_analysis_depth_v1','personal','ls','data','sync.js'],
    ['cs_analysis_role_v1','personal','ls','data','sync.js'],
    ['cs_analysis_team_library_v1','personal','idb','data','analysis.html'],
    ['cs_analysis_workspaces_v1','personal','idb','data','sync.js'],
    ['cs_coach_img_v1','personal','ls','data','scout.html'],
    ['cs_note_papers_v1','personal','idb','data','note.html'],
    ['cs_notes_v1','personal','idb','data','note.html'],
    ['cs_team_match_private_v1','personal','ls','data','scout.html'],
    /* ── 팀 공간 · 사람마다 한 문서(선수 IDP · 코치 피드백 공개본) ── */
    ['cs_idp_pub_v1_','member','ls','data','sync.js',{prefix:1}],
    ['cs_idp_v1_','member','ls','data','sync.js',{prefix:1}],
    /* ── 보관함 — ps_library 표에 항목 단위로 ── */
    ['cs_drill_lib_v1','library','idb','data','sync.js',{mirror:1}],
    /* ── 작전판 전용 통로(PSSync.boardLive · 개인 작전판) ── */
    ['cs_board_live_v1','board','idb','data','sync.js'],
    ['cs_private_board_v1','board','ls','data','sync.js'],
    /* ── 3.080 개인 문서 통로(PSSync.learn · gmPersonal — 내 개인 공간의 키 하나씩). 학습 기록은 기기 사본 cs_learn_v1_<uid> 와 합쳐 맞춘다 ── */
    ['cs_learn_sync_v1','pdoc','ls','data','sync.js'],
    /* ── 큰 그림 — ps_blob 로 따로 올린다 ── */
    ['ps_blob:','blob','ls','data','sync.js',{prefix:1}],
    /* ── 선수별 행 — 선수 한 명이 IndexedDB 한 행(sync.js ITEMP · ps_items 표). 통짜 문서 scout_tool_v1 과 겹쳐 읽는다(1.631 · 3.199). 저장 계층 0단계 ② 에서 등록 ── */
    ['sq:','item','idb','data','sync.js',{prefix:1}],
    /* ── 이 기기에만 — 서버로 가지 않는다 ── */
    ['ck_sf_open','device','ls','pref','scout.html'],
    ['cs__vaulttest_tmp','device','ls','probe','board.html'],
    ['cs_align_space_v1','device','ls','pref','board.html'],
    ['cs_animres_v1','device','ls','cache','board.html'],
    ['cs_av_view_v1','device','ls','pref','scout.html'],
    ['cs_av_year_v1','device','ls','pref','roster-audience.js'],   /* 3.283 — 가용인원 조별 보기의 «학년 나누기» 켜짐 */
    ['cs_eval_mode_v1','device','ls','pref','scout.html'],   /* 3.077 — 선수 평가 «빠른 평가 · 전체» 고른 것 */
    ['cs_avail_open_v1','device','ls','pref','scout.html'],
    ['cs_ball_style','device','ls','pref','board.html'],
    ['cs_bksnooze','device','ls','seen','app.html'],
    ['cs_board_default_v1','device','ls','pref','board.html'],
    ['cs_board_lookdef_v1','device','ls','pref','board.html'],
    ['cs_board_recovery_v1','device','ls','recovery','sync.js',{of:'cs_board_live_v1'}],
    ['cs_board_stash_v1','device','idb','cache','sync.js'],   /* 옛 키 — 작전판 스태시(미팅 세트). 지금은 공간 전환 청소 목록(sync.js IDB_CONTENT) · 내보내기 목록(app.html)에만 */
    ['cs_chip3d','device','ls','pref','board.html'],
    ['cs_comm_view','device','ls','pref','community.html'],
    ['cs_custom_equipment_v1','device','ls','pref','board.html'],
    ['cs_devmode','device','ls','pref','board.html'],
    ['cs_dist_drag_v1','device','ls','pref','board.html'],
    ['cs_drag_snap_v1','device','ls','pref','board.html'],
    ['cs_drill_form_v1','device','ls','draft','board.html'],
    ['cs_editor_draft_v1','device','idb','draft','board.html'],   /* boardStore — IndexedDB 먼저, localStorage 는 실패 때만(거울 아님). 11/17 표를 고침(ls 로 잘못 적혀 있었다) */
    ['cs_editor_work_v1','device','idb','draft','board.html'],
    ['cs_emblem','device','ls','pref','team-emblem.js'],
    ['cs_emblem_pos','device','ls','pref','team-emblem.js'],
    ['cs_errlog_v1','device','ls','diag','storage.js'],
    ['cs_gamemodel_personal_v1','pdoc','idb','data','gamemodel.html',{mirror:1}],   /* 3.080 — 계정(개인 공간)의 같은 이름 키와 맞춘다(PSSync.gmPersonal) */
    ['cs_grass_m','device','ls','pref','board.html'],
    ['cs_hint_anchor_v1','device','ls','seen','board.html'],
    ['cs_hint_equipstamp_v1','device','ls','seen','board.html'],
    ['cs_hint_stampdrag_v1','device','ls','seen','board.html'],
    ['cs_hint_zone_v1','device','ls','seen','board.html'],
    ['cs_idp_daily_mine_v1','device','ls','data','idp.html'],
    ['cs_idp_pub_v1','device','ls','data','idp.html'],
    ['cs_idp_trend_v1','device','ls','data','idp.html'],
    ['cs_lang','device','ls','pref','app.html'],
    ['cs_lastbk','device','ls','pref','app.html'],
    ['cs_layout','device','ls','pref','app.html'],
    ['cs_learn_v1_','pdoc','ls','data','learning.html',{prefix:1}],   /* 3.080 — 계정의 cs_learn_sync_v1 과 합쳐 맞춘다 */
    ['cs_lib_rev','device','ls','cache','sync.js'],
    ['cs_libdock_v1','device','ls','pref','board.html'],
    ['cs_match_trash_v1','device','ls','data','scout.html'],
    ['cs_matchnotes','device','ls','data','board.html'],
    ['cs_my_cols_v1','device','ls','pref','board.html'],
    ['cs_note_custcol','device','ls','pref','note.html'],
    ['cs_note_forms_v1','device','ls','data','note.html'],
    ['cs_note_myforms_v1','device','ls','data','note.html'],
    ['cs_notes_folders_v1','device','ls','data','note.html'],
    ['cs_notes_memo_v1','device','ls','data','note.html'],
    ['cs_opp_team','device','ls','pref','board.html'],
    ['cs_pen_color_v1','device','ls','pref','board.html'],
    ['cs_pitch_img','device','ls','pref','board.html'],
    ['cs_pitch_set','device','ls','pref','app.html'],
    ['cs_role_token_colors_v1','device','ls','pref','board.html'],
    ['cs_rpt_lang','device','ls','pref','rpt-i18n.js'],
    ['cs_sched_hint_v1','device','ls','seen','process.html'],
    ['cs_schedule_view','device','ls','pref','process.html'],
    ['cs_scoutdb_v1','device','ls','data','scout.html'],
    ['cs_snap_board_v1','device','idb','cache','sync.js'],
    ['cs_snap_match_v1','device','idb','cache','sync.js'],   /* 옛 키(실제 키는 v2) — 옛 기기 청소용으로 sync.js IDB_CONTENT · app.html 목록에만 남아 있다 */
    ['cs_snap_match_v2','device','idb','cache','sync.js'],
    ['cs_theme','device','ls','pref','app.html'],
    ['cs_tokscale_v4','device','ls','pref','board.html'],
    ['cs_tokshape','device','ls','pref','board.html'],
    ['cs_tool_shortcuts_tab_v1','device','ls','pref','board.html'],
    ['cs_tool_shortcuts_v1','device','ls','pref','app.html'],
    ['cs_train_forms_v1','device','ls','data','process.html'],
    ['cs_train_grid_m_v1','device','ls','data','board.html'],
    ['cs_vault_cols_v1','device','ls','pref','board.html'],
    ['cs_vault_edit_recovery_v1','device','ls','recovery','board.html',{of:'cs_drill_lib_v1'}],
    ['cs_vault_list','device','ls','data','board.html'],
    ['cs_vault_open_v1','device','ls','pref','board.html'],
    ['cs_vault_share_mig_v1','device','ls','seen','board.html'],
    ['cs_vault_view','device','ls','pref','board.html'],
    ['cs_vault_view_v3','device','ls','pref','board.html'],
    ['cs_wkmode','device','ls','pref','process.html'],
    ['cs_wx_loc_v1','device','ls','cache','scout.html'],
    ['cs_wx_v1','device','ls','cache','scout.html'],
    ['cs_wxd_v1','device','ls','cache','scout.html'],
    ['gm_ppt_meta_v1','device','ls','data','gamemodel.html',{prefix:1}],
    ['ps_act_cap','device','ls','cache','sync.js'],
    ['ps_act_seen','device','ls','seen','sync.js'],
    ['ps_active_ws','device','ls','session','scout.html'],
    ['ps_admin_support_reply_v1:','device','ls','draft','admin-support.js',{prefix:1}],
    ['ps_anim_export_fit_v1','device','ls','pref','board.html'],
    ['ps_anim_export_scope_v1','device','ls','pref','board.html'],
    ['ps_anim_export_height_v1','device','ls','pref','board.html'],   /* 3.316 — 영상 화질(720 · 1080 · 2160) */
    ['ps_anim_export_fps_v1','device','ls','pref','board.html'],   /* 3.316 — 초당 장면(15 · 30 · 60) */
    ['ps_field_fps_v1','device','ls','pref','board.html'],   /* 3.559 — 3D 중계 영상의 초당 프레임 수 */
    ['ps_anim_export_cap_v1','device','ls','pref','board-tweaks.js'],   // 3.085 여러 페이지 영상 — 페이지 이름 자막 넣기 · 빼기
    ['ps_anim_speed_all_v1','device','ls','pref','board-tweaks.js'],   // 3.085 속도를 모든 장면에 같이(«전체»)
    ['ps_app_settings_tab_v1','device','ls','pref','app.html'],
    ['ps_auto_snap_idx_v1','device','ls','recovery','sync.js',{of:'*'}],
    ['ps_autosave_arch_seen_v1','device','ls','seen','app.html'],
    ['ps_autosave_journal_v1:','device','ls','queue','autosave-journal.js',{of:'*',prefix:1}],
    ['ps_board_defaults_v1','device','ls','pref','app.html'],
    ['ps_board_guest_v1','device','idb','data','board-guest.js'],   /* 3.112 — 로그인하지 않은 기기의 작전판(«저장»한 판 하나). 로그인한 빈 계정 보드에 열고, 계정에 저장되면 비운다 */
    ['ps_board_look_presets_v1','device','ls','pref','board.html'],
    ['ps_board_pen_only_v1','device','ls','pref','board.html'],
    ['ps_board_pen_seen_v1','device','ls','seen','board.html'],
    ['ps_board_settings_cat','device','ls','pref','app.html'],
    ['ps_board_settings_tab_v1','device','ls','pref','board.html'],
    ['ps_status_order_v1:','device','ls','pref','avail-check.js',{prefix:1}],
    ['ps_kit_draft_v1:','device','ls','pref','board-kit.js',{prefix:1}],
    ['ps_board_team_kit_v1:','device','ls','pref','team-uniform.js',{prefix:1}],
    ['ps_board_tilt3d','device','ls','pref','board.html'],
    ['ps_boot_alive_v1','device','ls','session','app.html'],
    ['ps_boot_crumb_v1','device','ls','session','app.html'],
    ['ps_boot_crash_sent_v1','device','ls','diag','app.html'],
    ['ps_crash_crumb_v1','device','ls','session','crash-breadcrumb.js'],   // 데스크톱 탭 종료 표식 — sessionStorage(가득 찬 기기의 같은 탭) · `:tab`
    ['ps_crash_crumb_v1:','device','ls','session','crash-breadcrumb.js',{prefix:1}],   // 탭마다 한 줄(300자 안팎), 정상 종료 때 지운다
    ['ps_boot_safe_carry_v1','device','ls','session','app.html'],
    ['ps_cache_owner_v1','device','ls','session','scout.html'],
    ['ps_cache_wipe','device','ls','session','sync.js'],
    ['ps_cache_wiped_v1','device','ls','session','sync.js'],
    ['ps_comm_elmiha_v1','device','ls','cache','community.html'],
    ['ps_comm_feed_cache_v1','device','ls','cache','community.html'],
    ['ps_comm_handle','device','ls','pref','community.html'],
    ['ps_comm_letters_read_v1:','device','ls','seen','community-letters.js',{prefix:1}],   /* 계정별 레터 읽음 표시. 비로그인은 guest, 이 브라우저에만 보관 */
    ['ps_comm_look_v1','device','ls','pref','board-comm-look.js'],   /* 3.087 — 커뮤니티 뷰어 «보기»(평면 · 3D · 선수 모양 · board-comm-look.js) */
    ['ps_comm_proc_index_v1','device','ls','cache','community.html'],
    ['ps_comm_tab_v1','device','ls','pref','community.html'],
    ['ps_count_scale','device','ls','pref','sync.js'],
    ['ps_device_tag','device','ls','session','sync.js'],
    ['ps_display_name','device','ls','session','gamemodel.html'],
    ['ps_board_side_tools_v1','device','ls','pref','training-lineup.js'],
    ['ps_dock_folded_v1','device','ls','pref','board.html'],
    ['ps_dock_tip_hint_v1','device','ls','seen','board.html'],
    ['ps_mobile_layout_v1','device','ls','pref','mobile-editor-host.js'],
    ['ps_hand_side_v1','device','ls','pref','mobile-editor-shell.js'],
    ['ps_hand_grid_v1','device','ls','pref','board-training-edit.js'],
    ['ps_edit_snap_v1','device','ls','pref','board-training-edit.js'],
    ['ps_roster_pick_v1','device','ls','pref','board-scout-import.js'],   // 3.312 — «명단 불러오기» 창의 조건(출처 · 조 · 상태 · 포지션 · 학년) 기억   // 3.302 — 훈련 편집기의 «격자에 붙기»(없음 · '1' = 켬, '0' = 끔 — 작전판의 cs_drag_snap_v1 과 따로)
    ['ps_editor_flat_told','device','ls','seen','board.html'],
    ['ps_event_queue_v2','device','ls','queue','sync.js'],
    ['ps_event_seen_v1','device','ls','queue','sync.js'],
    ['ps_exp_dismiss','device','ls','seen','app.html'],
    ['ps_grpweeks_stash_v1','device','idb','recovery','process.html',{of:'process_coach_v1',mirror:1}],
    ['ps_hold_list_v1','device','ls','recovery','sync.js',{of:'*'}],
    ['ps_idp_claim_seen_v1','device','ls','seen','scout.html'],
    ['ps_idp_edit_recovery_v1:','device','ls','recovery','idp-recovery.js',{of:'cs_idp_v1_',prefix:1}],
    ['ps_idp_invite_tokens_v1','device','ls','session','sync.js'],
    ['ps_idp_recovery_tab_v1','device','ls','pref','idp-recovery.js'],
    ['ps_install_nudge_v1','device','ls','seen','install-door.js'],
    ['ps_invite_pending_v1','device','ls','session','idp.html'],
    ['ps_items_hold_v1','device','ls','recovery','sync.js',{of:'scout_tool_v1'}],
    ['ps_items_idx_v1','device','ls','cache','sync.js'],
    ['ps_items_lost_v1','device','ls','recovery','sync.js',{of:'scout_tool_v1'}],
    ['ps_items_rev','device','ls','cache','sync.js'],
    ['ps_items_srv_v1','device','ls','cache','sync.js'],
    ['ps_items_write','device','ls','queue','sync.js'],
    ['ps_kv_who_v1','device','ls','session','sync.js'],
    ['ps_last_pull_at','device','ls','session','sync.js'],
    ['ps_last_switch_err','device','ls','session','sync.js'],
    ['ps_last_unlock_err','device','ls','session','sync.js'],
    ['ps_lib_priv','device','ls','pref','board.html'],
    ['ps_login_expired','device','ls','session','app.html'],
    ['ps_match_grp','device','ls','pref','scout.html'],
    ['ps_meet_form_v1','device','ls','pref','board-meet-form.js'],
    ['ps_meet_orient_v2','device','ls','pref','board.html'],
    ['ps_member_names_v1','device','ls','session','scout.html'],
    ['ps_merge_note_v1','device','ls','queue','sync.js'],
    ['ps_notice_seen_v1','device','ls','seen','idp.html'],
    ['ps_oauth_callback_issue','device','ls','session','sync.js'],
    ['ps_logout_clean_v1','device','ls','session','account-hygiene.js'],   /* 3.272 — «서버 확인을 마친 로그아웃»을 한 계정(uid · 시각). 다음 계정이 로그인할 때 그 계정의 자동 저장 기준본 · 주인 없는 사진을 지워도 되는지 본다 */
    ['ps_oauth_pending_v1','device','ls','session','oauth-gate.js'],   /* 3.272 — «이 브라우저가 로그인을 시작함» 표식(시각 · 그때의 uid, 10분 · 한 번). sessionStorage 에도 같은 이름 */
    ['ps_oauth_provider','device','ls','session','sync.js'],
    ['ps_opt_auto_at','device','ls','cache','storage.js'],
    ['ps_opt_board_recovery_v1','device','ls','recovery','storage.js',{of:'cs_board_live_v1'}],
    ['ps_opt_build_v1','device','ls','cache','storage.js'],   /* 3.126 — 새 판 첫 부팅 정리를 한 판에 한 번 */
    ['ps_full_report_at','device','ls','diag','storage.js'],   /* 3.126 — 저장 공간이 찬 기기의 «무엇이 찼나» 기록(6시간에 한 번) */
    ['ps_storage_usage_at','device','ls','diag','storage.js'],   /* 저장 계층 0단계 ③ — 하루 한 번 storage_usage(키 표 이름 · KB)를 보낸 시각 */
    ['ps_pack_pending_v1','device','ls','queue','app.html'],
    ['ps_pad_scale_v1','device','ls','pref','app.html'],
    ['ps_pdf_per_page','device','ls','pref','board.html'],
    ['ps_perms_missing','device','ls','session','sync.js'],
    ['ps_personal_review_v1','device','ls','pref','sync.js'],
    ['ps_phone_board_hint_v1','device','ls','seen','board.html'],
    ['ps_pitch_photo:','device','idb','data','board-pitch-photo.js',{prefix:1}],   /* 3.100 — 운동장 사진(판에는 @photo: 참조만 · 서버로 가지 않는다) */
    ['ps_private_board_draft_v1:','device','idb','draft','board-draft.js',{prefix:1}],   /* 작업 보드 머리 레코드(<uid>) · 초안(<uid>:unsaved) · 3.278 구조 사본(:rescue:) · 3.273 보관함 초안(:vault-unsaved:). IndexedDB 먼저(3.190), localStorage 는 수명 주기 · 실패 때의 사본(거울 아님 — 갈리면 3.302 settle 이 보관 자리로). 11/18 표를 고침(ls 로 적혀 있었다) */
    ['ps_private_board_draft_v1:*:kept:','device','idb','recovery','board-draft.js',{of:'ps_private_board_draft_v1:',prefix:1}],   /* 갈린 · 진 원문의 보관 사본(keepHead · archiveHeads · settle · recover — * 자리는 계정 id). 되읽는 화면은 없다(백업 파일에만 실린다) — storage-kept.js 가 optimize 때 경계 밖(주인마다 최신 8 · 14일)을 지우고 localStorage 사본은 IndexedDB 로 옮긴다. 보고 이름(storage_usage · storage_full)은 ps_private_board_draft_v1:kept */
    ['ps_profiles_v1:','device','idb','data','profile-app.js',{prefix:1}],   // 3.280 — «프로필» 앱의 선수 · 코치 프로필(계정마다 · 이 기기에만 · 동기화 없음)
    ['ps_private_board_rev_v1','device','ls','cache','app.html'],
    ['ps_push_log_v1','device','ls','diag','sync.js'],
    ['ps_push_ok_','device','ls','queue','sync.js',{prefix:1}],
    ['ps_release_notes_hidden_v1','device','ls','seen','release-notes.js'],
    ['ps_release_notes_seen_v1','device','ls','seen','app.html'],
    ['ps_rescue_','device','ls','recovery','sync.js',{of:'*',prefix:1}],
    ['ps_rescue_list_v1','device','ls','recovery','sync.js',{of:'*'}],
    ['ps_resume_screen','device','ls','pref','app.html'],
    ['ps_upd_cont_v1','device','ls','session','update-progress.js'],
    ['ps_roster_keep_v1','device','ls','recovery','scout.html',{of:'scout_tool_v1'}],
    ['ps_roster_keep_v2:','device','ls','recovery','roster-recovery.js',{of:'scout_tool_v1',prefix:1}],
    ['ps_roster_pending_v1:','device','ls','queue','roster-outbox.js',{of:'scout_tool_v1',prefix:1,fallback:'idb'}],
    ['ps_rvreply_seen_v1','device','ls','seen','scout.html'],
    ['ps_sched_grp','device','ls','pref','process.html'],
    ['ps_sched_pdf_style','device','ls','pref','process.html'],   // 3.091 — 일정 PDF 디자인(포스터 · 잉크 절약)
    ['ps_sched_meet_avail','device','ls','pref','schedule-meeting.js'],   // 3.409 — 일정 «회의 자료»에 가용인원 넣기
    ['ps_sched_grp_common','device','ls','pref','process.html'],
    ['ps_schedule_cursor_v1','device','ls','pref','process.html'],
    ['ps_section_import_ok_','device','ls','queue','sync.js',{prefix:1}],
    ['ps_self_reload','device','ls','session','app.html'],
    ['ps_elsewhere_back','device','ls','session','one-window.js'],   // 3.276 — 안내 화면에서 돌아갈 app.html 주소(이 탭 sessionStorage)
    ['ps_elsewhere_screen','device','ls','session','one-window.js'],   // 3.276 — 물러날 때 보던 화면(이 탭 sessionStorage)
    ['ps_one_window','device','ls','pref','one-window.js'],   // 3.276 — '0' 이면 한 기기 한 창을 끈다(되돌리기)
    ['ps_board_formation_v1','device','ls','pref','board-open-chooser.js'],
    ['ps_selpanel_rc_v1','device','ls','pref','board.html'],
    ['ps_shared_view_seen_v1','device','ls','seen','shared-view-observation.js'],
    ['ps_side_folded_v1','device','ls','pref','app.html'],
    ['ps_support_image_v1:','device','idb','draft','support-image.js',{prefix:1}], // Separate ps-support-images database; never part of a team snapshot.
    ['ps_support_reply_v1:','device','ls','draft','support.js',{prefix:1}],
    ['ps_sync_403_v1','device','ls','queue','sync.js'],
    ['ps_sync_base_','device','idb','queue','storage.js',{prefix:1}],
    ['ps_sync_cfg','device','ls','session','storage.js'],   /* 3.272 — 루프백 시험 서버 주소만(운영 주소에서는 부팅 때 지운다 · PSSafe.cfg) */
    ['ps_sync_conf_seen','device','ls','seen','sync.js'],
    ['ps_sync_conflict_','device','ls','queue','sync.js',{prefix:1}],
    ['ps_sync_conflicts_v1','device','ls','queue','sync.js'],
    ['ps_sync_denied','device','ls','queue','sync.js'],
    ['ps_sync_denied_map_v1','device','ls','queue','sync.js'],
    ['ps_sync_meta','device','ls','session','scout.html'],
    ['ps_sync_outbox_v1','device','ls','queue','sync.js',{of:'*'}],
    ['ps_sync_pending_summary_v1','device','ls','queue','sync.js'],
    ['ps_sync_reject_v1','device','ls','queue','sync.js'],
    ['ps_sync_rl','device','ls','queue','sync.js'],
    ['ps_sync_session','device','ls','session','scout.html'],
    ['ps_sync_skipped','device','ls','queue','sync.js'],
    ['ps_sync_stall_at','device','ls','session','sync-stall-report.js'],
    ['ps_tilt3d_boot','device','ls','session','board.html'],
    ['ps_tilt3d_opts_v1','device','ls','pref','board.html'],
    ['ps_dock_float_v1','device','ls','pref','board-dock-float.js'],   // 3.073 떠 있는 하단 도크 — 열린 칸 · 묶은 도구의 마지막 종류
    ['ps_dock_skin_v1','device','ls','pref','board-dock-skin.js'],   // 3.077 하단 도크 스타일 — 자동 · 글래스 · 베벨 · 기본
    ['ps_tilt3d_tab','device','ls','pref','board.html'],
    ['ps_tilt3d_touch_reset_v1','device','ls','pref','app.html'],
    ['ps_tm_view','device','ls','pref','scout.html'],
    ['ps_tomb_v1','device','ls','recovery','board.html',{of:'cs_drill_lib_v1'}],
    ['ps_undo_list_v1','device','ls','recovery','sync.js',{of:'*'}],
    ['ps_usage_pings','device','ls','diag','sync.js'],
    ['ps_vault_pin_local:','device','ls','pref','train-coedit.js',{prefix:1}],
    ['ps_vault_px_v1','device','ls','cache','board.html'],
    ['ps_warm_tabs_v1','device','ls','cache','app.html'],
    ['ps_ws_list','device','ls','session','process.html'],
    ['ps_vault_send_v1:','device','idb','queue','board-vault-import.js',{prefix:1}],   /* 3.420 — 다른 워크스페이스로 복사할 보관함 자료의 대기 칸(<uid>) · 7일 */
    ['ps_ws_stash_','device','ls','recovery','app.html',{of:'*',prefix:1}],
    ['ps_ws_switch_epoch_v1','device','ls','session','storage.js'],
    ['ps_ws_switch_guard_v1','device','ls','session','app.html'],
    ['ps_ws_switched_v1','device','ls','session','sync.js'],
    ['training_session_cur_v1','device','idb','draft','board.html']   /* boardStore(IndexedDB) — 11/17 표를 고침 */
  ];
  var exact={},prefixes=[];
  var list=ROWS.map(function(r){
    var x=r[5]||{},o={key:r[0],sync:r[1],home:r[2],role:r[3],owner:r[4],of:x.of||'',mirror:!!x.mirror,prefix:!!x.prefix};
    if(o.prefix)prefixes.push(o); else exact[o.key]=o;
    return o;
  });
  prefixes.sort(function(a,b){return b.key.length-a.key.length;});
  /* 키 하나의 줄. 접두사 키(cs_idp_v1_<uid> 같은)는 가장 긴 접두사 줄. 와일드카드 줄(ps_private_board_draft_v1:*:kept:)은 * 앞이 접두사, * 뒤가 그 다음 어딘가에(사이에 계정 id) */
  function info(k){
    k=String(k||'');
    if(Object.prototype.hasOwnProperty.call(exact,k))return exact[k];
    for(var i=0;i<prefixes.length;i++){
      var p=prefixes[i],star=p.key.indexOf('*');
      if(star<0){if(k.indexOf(p.key)===0)return p;continue;}
      if(k.indexOf(p.key.slice(0,star))===0&&k.indexOf(p.key.slice(star+1),star)>=0)return p;
    }
    return null;
  }
  /* 사람에게 보이는 한 줄 — «복구 사본 · 이 기기만» */
  function label(k){ var r=info(k); return r?ROLE[r.role]+' · '+SYNC[r.sync]:''; }
  return {SYNC:SYNC,HOME:HOME,ROLE:ROLE,list:function(){return list.slice();},info:info,label:label};
});
