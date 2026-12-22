/* PROCESS STUDIO 영어 사전 — 일정(process.html · schedule-* · pdf-export.js)
   영어(cs_lang==='en')일 때만 i18n.js 가 받는다. 용어는 studio/i18n/GLOSSARY.md 를 따른다.
   D: 한국어 원문(공백은 한 칸으로) → 영어.  T: 구멍({})이 든 틀 → 영어 틀({} 차례대로, 차례를 바꾸려면 {1} {2}).
   C: CSS 선택자 → {원문: 영어} — 그 자리에서만 다른 말(없으면 {}).
   사용자 내용(선수 · 팀 이름 · 메모)은 넣지 않는다. 재기: node scripts/i18n-coverage.mjs --missing schedule */
(function(w,D,T,C){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);}).replace(/\{(\d)\}/g,'$$$1')}]);})(k,0);
for(k in C)(function(m,o,j){for(j in C[k])o[j]={en:C[k][j]};(w.PS_I18N_CTX_EXTRA||(w.PS_I18N_CTX_EXTRA=[])).push([k,o]);})(C[k],{});
})(window,{
"경기와 별도로 훈련하려면 주간 카드에서":"To train on match day, select",
"＋ 훈련 추가":"+ Add training",
"을 고르면 시간·주제·강도를 채울 수 있어요.":"to enter time, topic and intensity.",
"학년 설정 방법":"How to change grades",
"팀 소유자와 임원은 팀 운영 → 선수단 → ⋯ → 학교급에서 직접 변경할 수 있어요. 대학교는 4학년까지, 초등학교는 6학년까지 표시돼요.":"Team owners and executives can change the school level under Team → Squad → ⋯ → School level. University goes up to year 4 and elementary school up to year 6.",
"코칭스태프인데 학교급 메뉴가 안 보이면 팀 소유자에게 내 역할과 ‘팀’ 편집 범위, 선수단 편집 권한을 확인해 달라고 하세요. 별도 신청은 필요 없어요.":"If you’re on the coaching staff and can’t see School level, ask your team owner to check your role, Team editing access and squad editing permissions. No separate application is needed.",
"학교급만 바꿀 때는 소유자나 임원이 직접 변경하는 걸 권장해요. 팀 전체에 편집 권한을 줄 필요는 없어요.":"For a school level change, we recommend having the owner or an executive make the change. There’s no need to grant editing access to the entire team.",
"저장 창이 이미 열려 있어요 — 그 창에서 폴더를 고르세요":"The save window is already open — choose a folder there",
"저장 창이 이미 열려 있습니다 — 그 창에서 폴더를 고르세요":"The save window is already open — choose a folder there",
"창이 떴으면 그 창에서 폴더를 고르세요. 크롬이 창을 열지 않으면 다운로드 폴더로 받을 수 있어요.":"If the save window opened, choose a folder there. If Chrome doesn't open it, you can save to your Downloads folder instead.",
"창이 떴으면 그 창에서 폴더를 고르세요. 크롬이 창을 열지 않으면 다운로드 폴더로 받을 수 있습니다.":"If the save window opened, choose a folder there. If Chrome doesn't open it, you can save to your Downloads folder instead.",
"이 브라우저에선 바로 저장이 안 돼요 — [인쇄]에서 'PDF로 저장'을 사용하세요":"This browser can't save directly — use Print and choose 'Save as PDF'",
"서버 저장 확인":"Saved to team",
"세션에 강도와 시간을 적으면 여기 부하 막대가 채워져요":"Set a session's intensity and time and the load bars fill in here",
"주간 부하":"Weekly load","빈 세션":"Incomplete sessions","가장 높은 날":"Highest day","RPE나 시간이 빈 세션":"Session missing RPE or time","분 –":"min –","회복":"Recovery",
"RPE × 분 · 경기 기준(MD)":"RPE × min · by match day (MD)","RPE × 분":"RPE × min","계획만":"Planned"
},{"부하 {}":"Load {}","낮음 ~{}":"Low ~{}","보통 {}–{}":"Moderate {}–{}","높음 {}–{}":"High {}–{}","매우 높음 {}+":"Very high {}+"},{});
/* 3.394 — 세션 채우기 «＋ 블록»의 «보관함» 묶음(schedule-lib-page.js) */
(function(w,D,T){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);})}]);})(k,0);
})(window,{"찾는 훈련이 없습니다":"No matching drills","보관함에 훈련이 없습니다":"No drills in the vault yet",
"한 장을 누르면 그 훈련만 쌓습니다":"Tap a page to add just that drill","보관함에서 찾기 · 이름 · 폴더 · 태그":"Search the vault · name · folder · tag",
"보관함에서 이 훈련을 찾지 못했습니다":"This drill is no longer in the vault","· 시간을 정해 주세요":"· set the time"},
{"{}{} 쌓기":"Add {}{}","· 주제 {}":"· topic {}","«{}» 쌓았습니다{}{}":"Added «{}»{}{}"});

/* 3.409 — 일정 «회의 자료» PDF(schedule-meeting.js) */
(function(w,D,T){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);})}]);})(k,0);
})(window,{"훈련 내용":"Drills","잡힌 경기 없음":"No matches scheduled","오늘 기준":"as of today","선수단 자료 없음":"No squad data",
"세션에 고른 주제 없음":"No topics picked on sessions","세션 수":"sessions","비어 있는 곳 없음":"Nothing missing","확인할 것":"To check","비어 있는 곳":"missing entries",
"참석":"Attendees","다음 회의":"Next meeting","논의 · 결정 사항 / 담당":"Discussion · decisions / owner","훈련 내용 비어 있음":"No drills entered",
"세션 없이 넣은 훈련":"Drills without a session","이 기간에 적힌 세션이 없습니다":"No sessions in this period","날":"Day",
"주간 회의 자료":"Weekly meeting pack","월간 회의 자료":"Monthly meeting pack","연간 회의 자료":"Annual meeting pack",
"RPE × 분 · 회복은 분 × 0.3":"RPE × min · recovery is min × 0.3","RPE나 시간이 빈 세션은 세지 않습니다(«?»)":"Sessions missing RPE or time are not counted («?»)",
"이번 주 경기":"Matches this week","훈련 시간":"Training time","날짜별 세션":"Sessions by day","회의 메모":"Meeting notes",
"process_주간_회의자료":"process_weekly_meeting","주별 부하":"Load by week","RPE × 분 · 색은 하루 평균":"RPE × min · colour is the daily average",
"RPE나 시간이 빈 세션은 세지 않습니다":"Sessions missing RPE or time are not counted","이 달 경기":"Matches this month","월 부하":"Monthly load",
"주별 요약":"Weekly summary","이 달 주제 배분":"Topics this month","주제 (세션 수)":"Topics (sessions)","process_월간_회의자료":"process_monthly_meeting",
"돌아보기":"review","회의 자료":"Meeting pack","process_회의자료":"process_meeting","날짜별 가용인원":"Availability by day","빠지는 선수":"Not training","훈련 · 참여":"Trained · played","미정":"Unknown","예상":"forecast","일정 없음":"Nothing scheduled",
"휴식 · 가용인원에 적은 기록 그대로 · 적지 않은 지난 날은 참여로 봅니다 · 흐린 줄은 앞날 예상 — 오늘 상태 그대로":"Rest · as recorded in Availability · unrecorded past days count as taking part · faded rows are a forecast from today's status"},
{"{} · 경기 상대 미정":"{} · opponent not set","{} · 훈련으로만 정함 · 세션 없음":"{} · marked as training · no session","{} · {} 비어 있음":"{} · {} missing",
"외 {}곳":"+{} more","{}승 {}무 {}패":"{}W {}D {}L","process_연간_{}_회의자료":"process_annual_{}_meeting"});
