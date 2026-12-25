/* PROCESS STUDIO 영어 사전 — 팀 운영(scout.html · scouting.html · match-* · player-* · roster-*)
   영어(cs_lang==='en')일 때만 i18n.js 가 받는다. 용어는 studio/i18n/GLOSSARY.md 를 따른다.
   D: 한국어 원문(공백은 한 칸으로) → 영어.  T: 구멍({})이 든 틀 → 영어 틀({} 차례대로, 차례를 바꾸려면 {1} {2}).
   C: CSS 선택자 → {원문: 영어} — 그 자리에서만 다른 말(없으면 {}).
   사용자 내용(선수 · 팀 이름 · 메모)은 넣지 않는다. 재기: node scripts/i18n-coverage.mjs --missing team */
(function(w,D,T,C){D["평가 · 기록"]="Evaluation · records";T["{} 평가 · 기록 보기"]="View {} evaluation and records";
var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);}).replace(/\{(\d)\}/g,'$$$1')}]);})(k,0);
for(k in C)(function(m,o,j){for(j in C[k])o[j]={en:C[k][j]};(w.PS_I18N_CTX_EXTRA||(w.PS_I18N_CTX_EXTRA=[])).push([k,o]);})(C[k],{});
})(window,{
  "주장 미정": "Captain not assigned",
  "선택 중": "Selecting",
  "복귀 · 가능": "Returned · Available",
  "가용 상태": "Availability",
  "사유·메모": "Reason and notes",
  "기록하기": "Add record",
  "훈련·경기 일정": "Training and match schedule",
  "재활·휴식": "Rehabilitation and rest",
  "부상 · 메모": "Injury notes",
  "조별 요약": "Group summary",
  "참여 못 함": "Unable to participate",
  "참여 기록": "Participation record",
  "누적 출전 시간": "Total minutes played",
  "선택·이동": "Select and move",
  "이동 화살표": "Movement arrow",
  "패스 화살표": "Pass arrow",
  "자유 그리기": "Draw freehand",
  "텍스트": "Text",
  "래더": "Agility ladder",
  "그리기 색상": "Drawing colour",
  "경기 보드": "Match board",
  "득점 장면 추가": "Add a goal scored",
  "실점 장면 추가": "Add a goal conceded",
  "결과 입력됨": "Result entered",
  "리뷰 작성 중": "Review in progress",
  "리뷰 기록됨": "Review recorded",
  "결과·리뷰 입력": "Enter result and review",
  "경기 준비 열기": "Open match preparation",
  "보드 메뉴 접기": "Collapse board menu",
  "보드 메뉴 열기": "Open board menu",
  "보드 메뉴": "Board menu",
  "교체": "Substitution",
  "경기 설정": "Match settings",
  "선발 선수": "Starters",
  "저장 대기 중…": "Waiting to save…",
  "결론": "Conclusion",
  "키 플레이어": "Key player",
  "상대 분석 자료": "Opposition analysis materials",
  "다른 경기": "Other matches",
  "결과": "Result",
  "2:1 승": "2–1 win",
  "눈에 띈 것": "What stood out",
  "장면 ›": "Scenes ›",
  "키 선수": "Key players",
  "종료 시점": "End time",
  "현재 배치": "Current line-up",
  "우리 팀 배치": "Our line-up",
  "빈자리": "Vacant position",
  "·교체 반영": "· Substitutions applied",
  "이미 있음": "Already added",
  "미배정": "Unassigned",
  "· 새 조": "· New group",
  "등급 미정": "Not yet graded",
  "출신 팀": "Previous team",
  "등급": "Grade",
  "읽기로 돌아가기": "Back to reading",
  "기준 수정": "Edit criteria",
  "선수 기준 영역": "Player criteria categories",
  "공식 자료 ↗": "Official materials ↗",
  "참고 용어": "Reference terms",
  "＋ 항목": "＋ Add item",
  "새 항목": "New item",
  "관찰 포인트": "Observation points",
  "항목 이름": "Item name",
  "보완점": "Areas for improvement",
  "전체 해제": "Clear selection",
  "선수 뎁스": "Squad depth",
  "후보 뎁스": "Recruitment depth chart",
  "선발과 리저브": "Starters and reserves",
  "선발 배치": "Starting line-up",
  "상대 배치": "Opposition line-up",
  "상대 비우기": "Clear opposition line-up",
  "수비수": "Defender",
  "편집 도구": "Editing tools",
  "편집 닫기": "Close editor",
  "배치·명단 편집": "Edit line-up and squad list",
  "판 편집 끝": "Finish editing board",
  "판 편집": "Edit board",
  "＋ 후보 등록": "＋ Add prospect",
  "＋ 여러 명": "＋ Add multiple players",
  "포지션 필터": "Position filter",
  "포인트 미평가": "Points not yet assessed",
  "소속 미입력": "Club not entered",
  "번호 미입력": "Number not entered",
  "예: 좌측 풀백": "e.g. left back",
  "포지션 추가": "Add position",
  "이름 바꾸기": "Rename",
  "소속 미등록": "No club registered",
  "검색 결과 없음": "No search results",
  "배치 없음": "No line-up set",
  "조 변경 끝": "Finish editing groups",
  "조 변경": "Change groups",
  "＋ 포지션": "＋ Position",
  "새 줄": "New row",
  "↑ 작전판": "↑ Tactics board",
  "비교": "Compare",
  "포지션별 작전판": "Tactics board by position",
  "공격 방향 ↑": "Attacking direction ↑",
  "선택한 포지션": "Selected position",
  "필터 초기화": "Reset filters",
  "비교 선택": "Select for comparison",
  "연결됨": "Linked",
  "미연결": "Not linked",
  "선수 비교": "Compare players",
  "후보 상세": "Prospect details",
  "선수 상세 항목": "Player details",
  "IDP 연결됨": "IDP linked",
  "IDP 미연결": "IDP not linked",
  "성장 과제": "Development priorities",
  "팀 평가": "Team assessment",
  "팀 평가표 열기": "Open team assessment",
  "평가 포지션": "Position assessed",
  "코치 관찰 메모": "Coach’s observation notes",
  "이전 관찰 기록": "Previous observations",
  "메모 편집": "Edit note",
  "IDP 열기": "Open IDP",
  "계정 연결": "Link account",
  "영입 등급": "Recruitment grade",
  "비교 항목": "Comparison criteria",
  "클럽 경력": "Club history",
  "주 포지션": "Primary position",
  "하이라이트": "Highlights",
  "영역별 점수": "Scores by category",
  "종합 평균": "Overall average",
  "세부 평가": "Detailed assessment",
  "목표 레벨": "Target level",
  "선수 성장": "Player development",
  "계획 강도": "Planned intensity",
  "오늘 세션 열기": "Open today’s session",
  "오늘 훈련 인원": "Players training today",
  "출전 가능": "Available for selection",
  "오늘 못 뜀": "Unavailable today",
  "평가 미완료": "Assessment incomplete",
  "가용 집계": "Availability summary",
  "경기 진행 상태": "Match status",
  "상대·대회 검색": "Search opponents or competitions",
  "볼 비소유 시": "Out of possession",
  "담당 상대": "Opponent to mark",
  "우리 팀 득점": "Goals scored",
  "상대 득점": "Opposition goals",
  "구간별 점수": "Score by period",
  "득실 장면": "Goals scored and conceded",
  "국면별 리뷰": "Review by phase of play",
  "출전 시간(분)": "Minutes played",
  "선수 평점": "Player rating",
  "압박 속 판단": "Decision-making under pressure",
  "전진과 배급": "Progression and distribution",
  "역압박과 복귀": "Counterpressing and recovery",
  "가속과 감속": "Acceleration and deceleration",
  "반복 고강도": "Repeated high-intensity efforts",
  "균형과 경합": "Balance and duels",
  "소통과 팀 역할": "Communication and team role",
  "실수 후 회복": "Response after mistakes",
  "주도적 학습": "Self-directed learning",
  "1대1 돌파": "Beating an opponent one-on-one",
  "1대1 수비": "One-on-one defending",

"쿼터별 한눈에":"Periods at a glance",
"첫 구간은 경기 선발과 후보에 반영됩니다. 이후 구간은 계획으로 저장됩니다.":"The first period sets the match starters and substitutes. Later periods are saved as plans.",
"진행한 구간은 실제 배치입니다. 교체는 실시간 기록에서 입력하세요.":"Played periods show actual lineups. Record substitutions in the live tracker.",
"선수를 끌어 놓거나 이름을 누른 뒤 자리를 선택하세요.":"Drag a player into place, or tap a name and then a position.",
"명단에서 빼기":"Remove player",
"＋ 후보":"+ Substitute",
"첫 구간 복사":"Copy first period",
"준비한 명단":"Planned lineup",
"먼저 선수 이름을 선택하세요.":"Select a player first.",
"＋ 메모":"+ Note",
"메모 수정":"Edit note",
"쿼터별 한눈에에서 선발과 후보를 배치할 수 있어요.":"Assign starters and substitutes under Periods at a glance.",
"먼저 실시간 기록에서 교체 대기를 확인해 주세요.":"Check queued substitutions in the live tracker first.",
"훈련 시간대":"Training time",
"하루":"All day",
"훈련 시간대를 선택하면 해당 훈련의 인원과 부상자를 따로 기록할 수 있습니다.":"Choose a training time to record attendance and injuries for that session.",
"훈련 시간대를 확인해 주세요.":"Check the training time.",
"전체 명단":"Full squad",
"구간 내 교체":"Substitutions",
"이 구간은 배치 기록이 없어 명단만 표시합니다.":"Only the squad is shown because no formation was recorded for this period.",
"이 구간에는 배정된 선수가 없습니다.":"No players assigned to this period.",
"이 구간에는 실시간 배치 기록이 없습니다.":"No live formation was recorded for this period.",
"아직 시작하지 않은 구간입니다.":"This period has not started yet.",
"실시간 기록에서 경기 방식과 선발을 설정하면 구간별 배치를 볼 수 있어요.":"Set the match format and starters in the live tracker to view formations by period.",
"출전 예정":"Expected to play",
"시작 전 배치":"Starting positions",
"포지션 삭제":"Delete position","포지션 편집":"Edit position","포지션 카드를 삭제했어요":"Position card deleted","선수단 뎁스에서 이 포지션 카드를 삭제합니다.":"Delete this position card from the squad depth chart.","명은 미배치로 옮겨집니다. 선수 기록은 유지됩니다.":" players will be moved to unassigned. Player records are kept.","포지션을 삭제할까요?":"Delete this position?",},{},{});
/* 3.281 — 가용인원 기록 창의 까닭 문장(scout.html avSaveReason) */
(function(w,D,T){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);}).replace(/\{(\d)\}/g,'$$$1')}]);})(k,0);
})(window,{
"선수단 자료":"Squad data",
"기록하지 못했습니다. 입력은 남아 있습니다. 다시 시도하거나 창을 닫고 최신 기록을 확인해 주세요.":"The record could not be saved. Your entry is still here. Try again, or close this window and check the latest record."
},{
"선수 {}":"Player {}"
});
/* 3.283 — 가용인원 «학년 나누기» · 선수 추가 시트 · 선수 편집 창의 조 · 학년(roster-audience.js) */
(function(w,D,T,C){D["학년 나누기"]="Split by year group";D["학년 미지정"]="No year group";D["조"]="Group";D["학년"]="Year group";D["없음"]="None";D["미지정"]="Unassigned";D["1학년"]="Year 1";D["2학년"]="Year 2";D["3학년"]="Year 3";
T["{}학년"]="Year {}";T["가능 {} / {}명"]="{} of {} available";T["{}명"]="{} players";
var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);}).replace(/\{(\d)\}/g,'$$$1')}]);})(k,0);
for(k in C)(function(m,o,j){for(j in C[k])o[j]={en:C[k][j]};(w.PS_I18N_CTX_EXTRA||(w.PS_I18N_CTX_EXTRA=[])).push([k,o]);})(C[k],{});
})(window,{},{},{});
/* 3.287 — 경기 정보 «대회 이름»(구분에 «대회»가 생겨 이름 칸과 가른다 · match-kind.js) */
(function(w,D,T,C){D["대회 이름"]="Competition name";
var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);}).replace(/\{(\d)\}/g,'$$$1')}]);})(k,0);
for(k in C)(function(m,o,j){for(j in C[k])o[j]={en:C[k][j]};(w.PS_I18N_CTX_EXTRA||(w.PS_I18N_CTX_EXTRA=[])).push([k,o]);})(C[k],{});
})(window,{},{},{});
/* 3.339 — 선수단 명단 표에서 바로 넣기 · 여러 명 빼기 · 조 바꾸기 · 스카우팅에서 불러오기(player-workspace.js) */
(function(w,D,T,C){
D["방금 추가"]="Just added";D["⇣ 스카우팅에서 불러오기"]="⇣ Import from scouting";D["스카우팅에서 불러오기"]="Import from scouting";D["스카우팅에서"]="From scouting";
D["· 체크해서 비교 · 조 바꾸기 · 빼기"]="· tick to compare · change group · remove";D["· 최대 3명 비교"]="· compare up to 3";D["보이는 선수 모두 선택"]="Select all shown players";
D["새 선수 바로 넣기"]="Quick add player";D["새 선수 등번호"]="New player number";D["이름 치고 Enter"]="Type a name, press Enter";D["새 선수 이름"]="New player name";D["새 선수 포지션"]="New player position";D["새 선수 조"]="New player group";
D["비교는 3명까지"]="Compare up to 3";D["조 바꾸기"]="Change group";D["명단에서 빼기"]="Remove from squad";
D["명단이 바뀌었어요. 선수를 다시 골라 주세요"]="The squad changed. Please select the players again";D["조가 바뀌었어요. 다시 골라 주세요"]="The groups changed. Please choose again";
D["삭제 기록을 남기지 못해 명단을 그대로 두었어요 · 자료 확인에서 확인해 주세요"]="The delete record could not be written, so the squad stays as it was · Check it in Data check";
D["삭제 저장 확인이 필요합니다 · 자료 확인에서 확인하세요"]="The delete needs a save check · Check it in Data check";
D["스카우팅은 운영진만 볼 수 있어요"]="Only staff can see scouting";D["스카우팅 자료를 확인하는 중이에요 · 잠시 뒤 다시 열어 주세요"]="Checking scouting data · Please open it again in a moment";
D["포지션 미정"]="Position not set";D["· 이미 명단에 있어요"]="· already on the squad";D["· 같은 이름이 명단에 있어요"]="· same name on the squad";
D["조건에 맞는 후보가 없어요"]="No candidates match";D["스카우팅에 등록한 후보가 없어요"]="No scouting candidates yet";
D["명단에 넣기"]="Add to squad";D["후보 검색"]="Search candidates";D["넣을 조"]="Group to add to";
D["고른 후보를 우리 팀 명단에 새 선수로 넣어요. 이름 · 포지션 · 등번호 · 주발 · 소속팀 · 프로필을 옮기고, 후보와 그 평가 기록은 스카우팅에 그대로 남아요."]="Selected candidates join our squad as new players. Name, position, number, foot, club and profile come across; the candidate and their scouting notes stay in scouting.";
D["팀 또는 편집 권한이 바뀌었어요. 창을 다시 열어 주세요."]="The team or edit permission changed. Please open this again.";
D["고른 후보가 그사이 명단에 들어왔어요. 창을 다시 열어 주세요."]="The selected candidates joined the squad in the meantime. Please open this again.";
T["{}명 명단에 넣기"]="Add {} to squad";T["{} 명단에 넣기"]="Add {} to squad";T["{}명을 명단에 넣었어요"]="Added {} to the squad";
T["{}명을 명단에서 삭제할까요? {} 평가 기록도 함께 지워져요."]="Remove {} from the squad? {} Their evaluations are removed too.";
T["{}명을 명단에서 지웠어요 · 팀 반영은 동기화 상태에서 확인할 수 있어요"]="Removed {} from the squad · Check the team update in sync status";
T["{}명을 지웠어요 · 나머지는 삭제 기록을 남기지 못해 그대로 두었어요"]="Removed {} · The rest stay because their delete record could not be written";
T["{}명 · 조 바꾸기"]="{} · change group";T["{}은 이미 명단에 있어요"]="{} is already on the squad";T["외 {}명"]="and {} more";
T["· {}명은 이미 명단에 있어 건너뜀"]="· {} already on the squad, skipped";
var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);}).replace(/\{(\d)\}/g,'$$$1')}]);})(k,0);
for(k in C)(function(m,o,j){for(j in C[k])o[j]={en:C[k][j]};(w.PS_I18N_CTX_EXTRA||(w.PS_I18N_CTX_EXTRA=[])).push([k,o]);})(C[k],{});
})(window,{},{},{});
/* 시즌별 선수단(roster-season.js · player-workspace.js) */
(function(w,D,T,C){
D["졸업"]="Graduated";D["현재 명단으로"]="Back to current squad";D["졸업 처리"]="Mark graduated";D["졸업생 명단"]="Graduates";D["지난 시즌 명단 · 보기 전용"]="Past season squad · view only";D["지금 시즌으로"]="Back to this season";D["· 지금"]="· now";D["시즌 고르기"]="Choose season";D["명단에서 뺀 선수예요"]="This player was removed from the squad";D["그날의 번호 · 조 · 학년 그대로 · 이름을 누르면 프로필"]="Number, group and year as they were · tap a name for the profile";D["이어짐"]="Continued";D["명단에서 뺌"]="Removed";D["다음 시즌"]="Next season";D["이 시즌에 적힌 선수가 없어요"]="No players recorded for this season";D["· 저장 확인이 필요해요"]="· please check that it saved";D["현재 명단으로 돌렸지만 저장 확인이 필요해요"]="Moved back to the current squad, but please check that it saved";D["그대로 둬요"]="Stays as is";D["기록과 함께 졸업생으로 남아요"]="Kept as graduates with their records";D["한 학년 위로"]="Up one year";D["그대로"]="As is";D["→ 졸업"]="→ Graduated";D["학년을 적은 선수가 아직 없어요. 선수 프로필에 학년을 적으면 졸업과 진급을 한 번에 넘겨요."]="No players have a school year yet. Add it in the player profile to graduate and promote in one step.";D["명단이 그사이 바뀌었어요. 창을 다시 열어 주세요."]="The squad changed in the meantime. Please reopen this window.";D["졸업생 전체"]="All graduates";D["＋ 선수 ▾"]="＋ Player ▾";D["명단 출력"]="Print squad";D["배치 · 명단 편집"]="Edit placement · squad";D["배치 · 명단 편집 닫기"]="Close placement · squad editing";D["조 이름 바꾸기"]="Rename groups";D["조 추가"]="Add group";D["편집 권한"]="Edit permission";D["새 시즌 시작…"]="Start new season…";D["시즌 미리 만들기"]="Plan a season";D["바로 넣기"]="Add inline";D["여러 명 붙여 넣기"]="Paste several";D["프로필까지 적어 추가"]="Add with full profile";D["선수 넣는 방법"]="How to add players";D["선수 넣기"]="Add players";D["시즌 옮기기"]="Move season";D["미리 만든 시즌 · 예상 명단"]="Planned season · projected squad";D["· 지난"]="· past";D["· 미리"]="· planned";D["예상"]="projected";D["담아 둔"]="saved";D["선수단은 넘겼어요 · 스카우팅 목록은 스카우팅에서 «시즌 옮기기»로 넘겨 주세요"]="The squad moved on · move the scouting list with «Move season» in Scouting";D["시즌을 만들었지만 저장 확인이 필요해요"]="Season created, but please check that it saved";D["스카우팅을 보는 임원이 지울 수 있어요"]="An executive who can see scouting can delete this";D["시즌을 지웠지만 저장 확인이 필요해요"]="Season deleted, but please check that it saved";D["지금 명단으로 셈한 예상이에요"]="Projected from the current squad";D["이 시즌 지우기"]="Delete this season";D["예상 학년"]="Projected year";D["팀 · 예상 학년"]="Group · projected year";D["이 시즌까지 이어지는 선수가 아직 없어요"]="No current players continue into this season yet";D["지난 시즌 스카우팅"]="Past season scouting";D["미리 만든 시즌"]="Planned season";D["체크해서 «시즌 옮기기»"]="Tick, then «Move season»";D["명단에 넣음"]="Joined the squad";D["다른 시즌 목록에서 후보를 체크하고 «시즌 옮기기»로 담아요."]="Tick candidates in another season and use «Move season» to put them here.";D["옮길 시즌이 아직 없어요 · 시즌 칩에서 «시즌 미리 만들기»를 눌러 주세요"]="No other season yet · use «Plan a season» in the season chip";D["옮길 시즌"]="Move to season";D["새 시즌 명단에 1학년으로 넣어요"]="Added to the new season squad as year 1";D["새 시즌 명단에 넣어요"]="Added to the new season squad";D["· 영입대상"]="· target";D["＋ 신입"]="＋ New";D["스카우팅 후보"]="Scouting candidates";
T["{} 졸업"]="Graduated {}";T["↗ {} 시즌 시작…"]="↗ Start {} season…";T["{}명을 졸업 처리할까요? {} 프로필 · 평가 · 기록은 그대로 남아요. 가용인원 · 작전판 불러오기는 현재 선수만 보여요."]="Mark {} players as graduated? {} Profiles, evaluations and records stay. Availability and board import show current players only.";T["졸업 처리 · 시즌 칩의 «졸업생 전체»에서 봐요{}"]="marked graduated · see «All graduates» in the season chip{}";T["{}명을 현재 명단으로 돌렸어요"]="Moved {} back to the current squad";T["{}명은 {}학년 그대로"]="{} stay in year {}";T["{}학년 선수"]="Year {} players";T["{}학년 넘기기"]="Move year {} on";T["{}학년 {}명"]="Year {} · {} players";T["학년 없음 {}명은 그대로 둬요."]="{} players without a school year stay as they are.";T["{} 시즌 시작"]="Start {} season";T["{} 시즌 {}명에서 이어 가요. 이름을 눌러 끄면 그 선수는 지금 학년에 남아요."]="Continuing from {} season, {} players. Tap a name to keep that player in the same year.";T["{} 시즌 {}명"]="{} season · {} players";T["· 졸업 {}명 · {} 시즌 명단은 그대로 남아요"]="· {} graduating · the {} season squad is kept";T["{} 시즌"]="{} season";T["시작 · 졸업 {}명 · 진급 {}명{}"]="started · {} graduated · {} moved up{}";T["{} 시즌 명단으로 돌렸어요"]="Back to the {} season squad";T["＋ {} 시즌 미리 만들기"]="＋ Plan {} season";T["담아 둔 {}명으로 시작해요."]="starts with the {} saved candidates.";T["스카우팅 후보 {}명은 {} 시즌 목록으로 넘어가요. {} 시즌 스카우팅은 {}"]="{} scouting candidates move to the {} season list. {} season scouting {}";T["· 졸업 {}명{} · {} 시즌 명단은 그대로 남아요"]="· {} graduating{} · the {} season squad is kept";T["· 스카우팅 {}명은 {} 시즌 목록으로"]="· {} scouting candidates to the {} season list";T["미리 만든 시즌은 {}개까지예요"]="Up to {} planned seasons";T["{} 시즌을 만들었어요"]="{} season created";T["이 시즌에 담아 둔 스카우팅 후보 {}명을 먼저 옮겨 주세요"]="Move the {} scouting candidates saved in this season first";T["{} 시즌을 지웠어요"]="{} season deleted";T["/ 예상 {}명"]="/ {} projected";T["포지션 미지정 {}"]="No position {}";T["그 전에 졸업 {}명"]="{} graduate before then";T["이 시즌 스카우팅 후보 {}명"]="{} scouting candidates for this season";T["{}명을 {} 후보로 옮겼어요"]="Moved {} to {} candidates";T["{}명 · 시즌 옮기기"]="{} · move season";T["스카우팅에서 {}명"]="{} from scouting";T["{} · 후보와 평가는 스카우팅에 그대로"]="{} · candidates and evaluations stay in scouting";T["· 신입 {}명"]="· {} new";
/* 3.354 — 목록에서 바로(조별 묶음 · 조/학년 칸 · 줄 더 보기) · 학년 «신입생» */
D["신입생"]="New intake";D["조 · 학년"]="Group · Year";D["프로필 수정"]="Edit profile";D["학년 바꾸기"]="Change year";D["조 없음"]=D["조 없음"]||"No group";D["1학년이 돼요"]="Moves to Year 1";D["학년 미지정"]=D["학년 미지정"]||"Year not set";D["학년을 바꿨지만 저장 확인이 필요해요"]="Year changed, but the save needs checking";
/* 3.359 — 학교급(초 · 중 · 고 · 대 · 성인팀) */
D["학교급"]="School level";T["학교급 · {}"]="School level · {}";D["학교급 고르기"]="Choose school level";D["학교급 →"]="School level →";D["정하지 않음"]="Not set";D["정하지 않음 · 3학년까지"]="Not set · up to Year 3";T["{}학년까지"]="up to Year {}";D["학년 없음"]=D["학년 없음"]||"No years";D["초등학교"]="Primary school";D["중학교"]="Middle school";D["고등학교"]="High school";D["대학교"]="University";D["성인팀"]="Senior team";T["{}학년이 졸업 학년입니다"]="Year {} is the graduating year";D["학년 없이 씁니다"]="Runs without years";D["이름을 눌러 끄면 그 선수는 지금 학년에 남아요."]="Tap a name to switch it off and that player stays in the current year.";D["성인팀은 명단 그대로 새 시즌으로 넘어갑니다."]="A senior team moves to the new season with the roster as it is.";T["{} 시즌 {}명에서 이어 가요. {}"]="Continuing from {} season with {} players. {}";
var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);}).replace(/\{(\d)\}/g,'$$$1')}]);})(k,0);
for(k in C)(function(m,o,j){for(j in C[k])o[j]={en:C[k][j]};(w.PS_I18N_CTX_EXTRA||(w.PS_I18N_CTX_EXTRA=[])).push([k,o]);})(C[k],{});
})(window,{},{},{});

/* 3.408 — 경기 › 상대 분석을 «상대 분석 양식» 차례로(match-opp-plus.js) */
(function(w,D){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),k;for(k in D)(E[k]||(E[k]={})).en=D[k];})(window,{
"한 장 요약 — 결론":"One-page summary — conclusion","장점 · 단점":"Strengths · weaknesses","최근 경기":"Recent matches",
"상대의 최근 경기 — 한 줄에 한 경기 · 결과와 포메이션":"The opponent's recent matches — one per line · result and formation",
"＋ 경기 추가":"+ Add match","예상 선발 · 포메이션":"Expected lineup · formation",
"한 줄에 한 명 — 번호 · 이름 · 포지션 · 골키퍼부터 공격수 차례로":"One player per line — number · name · position · goalkeeper to forwards",
"＋ 선수 추가":"+ Add player","«＋ 새 상대 분석»으로 미팅을 만들면 이 이름이 첫 장의 상대 선수에 들어갑니다.":"When you create a meeting with “+ New opponent analysis”, these names go onto the opponent players on the first slide.",
"국면별 분석":"Phase analysis","상대가 하는 것을 한 줄씩 — 여덟 국면 · «장면 ›»은 아래 보드를 그 국면으로":"One line per phase on what the opponent does — eight phases · “Scene ›” switches the board below to that phase",
"관찰 메모":"Observation notes","전진 · 마무리":"Progression · finishing","블록 · 골문 수비":"Block · goal defence",
"세트피스 공격":"Set pieces — attacking","세트피스 수비":"Set pieces — defending",
"상대가 뒤에서 풀어 나올 때 — 형태 · 주로 가는 길":"When they build from the back — shape · usual route",
"우리 진영에서 — 누가 어디로 들어오나 · 마무리 방식":"In our half — who arrives where · how they finish",
"상대가 앞에서 누를 때 — 형태 · 신호 · 비는 곳":"When they press high — shape · trigger · the gap",
"상대가 내려섰을 때 — 블록 높이 · 약한 쪽 · 크로스 수비":"When they sit back — block height · weak side · defending crosses",
"상대가 공을 되찾은 순간 — 누가 어디로 뛰나":"The moment they win the ball — who runs where",
"상대가 공을 잃은 순간 — 바로 누르나 · 내려서나":"The moment they lose the ball — counter-press or drop",
"상대 코너킥 · 프리킥 — 키커 · 주 타깃 · 약속":"Their corners · free kicks — taker · main target · routine",
"상대가 지킬 때 — 지역 · 대인 · 비는 곳":"When they defend — zonal · man-to-man · the gap"
});
/* 3.419 — 스카우팅 단계 · 포지션: 후보 자료 확인 중에 누른 변경 */
(function(w,D){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),k;for(k in D)(E[k]||(E[k]={})).en=D[k];})(window,{
"후보 자료 확인 중 · 끝나면 저장합니다":"Checking candidate data · will save when done",
"저장하지 못했습니다 · 잠시 뒤 다시 눌러 주세요":"Couldn't save · please try again shortly"
});
/* 3.421 — 후보 프로필 «구분 › 우리 선수» */
(function(w,D){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),k;for(k in D)(E[k]||(E[k]={})).en=D[k];})(window,{
"이미 선수단에 있는 선수입니다":"This player is already on the squad",
"선수단에 넣었습니다 · 스카우팅 후보는 그대로 남습니다":"Added to the squad · the scouting candidate stays as is"
});
/* 3.449 — 스카우팅 표 위 한 줄 등록 */
(function(w,D){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),k;for(k in D)(E[k]||(E[k]={})).en=D[k];})(window,{
"새 후보 바로 등록":"Quick-add a candidate",
"후보 이름 치고 Enter":"Type a name, press Enter",
"새 후보 이름":"New candidate name",
"새 후보 포지션":"New candidate position",
"소속 팀":"Club",
"새 후보 소속 팀":"New candidate club",
"후보 자료 확인 중 · 끝나면 등록합니다":"Checking candidate data · will register when done"
});

/* 실시간 경기 기록 */
(function(w,D,T){
var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);}).replace(/\{(\d)\}/g,'$$$1')}]);})(k,0);
})(window,{
  "실시간 기록": "Live match",
  "경기 시계·전술 보드·교체": "Clock, tactics and substitutions",
  "시작 전": "Ready",
  "일시 정지": "Pause",
  "경기 종료": "Full time",
  "성인": "Adult",
  "명단 외": "Outside squad",
  "전·후반": "Two halves",
  "3쿼터": "3 periods",
  "4쿼터": "4 periods",
  "연령대": "Age group",
  "경기 방식": "Format",
  "구간당 시간": "Minutes per period",
  "경기 리뷰 열기": "Open review",
  "재개": "Resume",
  "종료 취소": "Reopen period",
  "시간 수정": "Adjust clock",
  "＋ 득점": "+ Goal",
  "＋ 실점": "+ Conceded",
  "선발 설정": "Set starters",
  "직접 배치": "Custom",
  "상대 분석에서 가져오기": "Load from opponent analysis",
  "실시간 전술 보드": "Live tactics board",
  "전술 보드": "Tactics board",
  "상대 대형": "Opponent shape",
  "상대 선수를 끌어 이동 · 눌러서 등번호 수정": "Drag to move an opponent · tap to edit the number",
  "상대 등번호": "Opponent number",
  "등번호를 확인해 주세요.": "Check the shirt number.",
  "교체 실행": "Make sub",
  "교체 카드": "Substitutions",
  "선수단에 선수를 등록하면 교체 카드를 준비할 수 있어요.": "Add players to your squad to prepare substitutions.",
  "＋ 교체 준비": "+ Prepare sub",
  "↓ 나가는 선수": "↓ Off",
  "↑ 들어가는 선수": "↑ On",
  "실점": "Conceded",
  "시간 미상": "Time unknown",
  "득실과 교체를 기록하면 여기에 시간순으로 표시돼요.": "Goals and substitutions appear here in time order.",
  "경기 기록": "Match log",
  "직접 설정": "Custom",
  "경기 인원": "Players per side",
  "풋살 5 대 5": "Futsal 5v5",
  "경기 인원 설정": "Players per side",
  "우리 팀 (1~22명)": "Our team (1–22)",
  "상대 팀 (1~22명)": "Opponent (1–22)",
  "팀별 인원을 1~22명으로 입력해 주세요.": "Enter 1 to 22 players per team.",
  "우리 11": "Our 11",
  "선택한 포메이션으로 상대 토큰 배치": "Place opponents in this formation",
  "축소": "Collapse",
  "보관함에 담기": "Save to library",
  "토큰 크기": "Token size",
  "경기 상황": "Phase of play",
  "인스윙": "Inswing",
  "아웃스윙": "Outswing",
  "골문 쪽으로": "Towards goal",
  "득점 기록": "Goal details",
  "실점 기록": "Goal conceded",
  "실점 당시 상대 등번호": "Opponent numbers at the time of the goal",
  "등번호 선택": "Choose number",
  "등번호 또는 이름 입력": "Enter shirt number or name",
  "등번호 직접 입력": "Enter shirt number",
  "득점자와 어시스트는 다른 번호를 선택해 주세요.": "Choose different numbers for the scorer and the assist.",
  "득점자 · {}": "Scorer · {}",
  "실점 · {} · 도움 {}": "Conceded · {} · Assist {}",
  "실점 · {} · 도움 없음": "Conceded · {} · Unassisted",
  "실점 · {}": "Conceded · {}",
  "어시스트": "Assist",
  "득점자": "Scorer",
  "득점 당시 출전 선수": "On the pitch at the time of the goal",
  "다른 선수": "Other players",
  "도움 없음": "Unassisted",
  "선수 선택": "Choose players",
  "＋ 어시스트": "＋ Assist",
  "선택 해제": "Clear selection",
  "선수단에 선수를 등록하면 경기 리뷰에서 선택할 수 있어요.": "Add players to the squad to pick them in the match review.",
  "골문 바깥으로": "Away from goal",
  "낙하 지점": "Target",
  "휘어짐": "Curve",
  "전체 코트": "Full pitch",
  "반 코트": "Half pitch",
  "코너로": "Reset ball",
  "코너킥": "Corner",
  "프로세스 보드": "Process Board",
  "빠른 배치": "Quick setup",
  "니어 포스트": "Near post",
  "파 포스트": "Far post",
  "박스 밖": "Outside the box",
  "공격 왼쪽": "Attack left",
  "공격 오른쪽": "Attack right",
  "수비 왼쪽": "Defend left",
  "수비 오른쪽": "Defend right",
  "보관함에 작전판을 담았어요.": "Saved this board to the library.",
  "보관함 편집 권한을 확인해 주세요.": "Check your library permissions.",
  "보관함에 담지 못했어요. 다시 시도해 주세요.": "Could not save to the library. Please try again.",
  "끌어서 이동 · 우리 선수는 눌러서 교체 준비 · 상대는 등번호 수정": "Drag to move · Tap our player to prepare a sub or an opponent to edit their number",
  "구간당 시간을 1~90분으로 입력해 주세요.": "Enter 1 to 90 minutes per period.",
  "경기 자료를 확인한 뒤 다시 시도해 주세요.": "Check the match data and try again.",
  "출전 선수와 대기 선수를 다시 확인해 주세요.": "Check the players on the pitch and on the bench.",
  "마지막 교체를 취소하고 출전 선수를 되돌릴까요?": "Undo the last substitution and restore the players on the pitch?",
  "이 득실 기록을 취소할까요?": "Remove this goal?",
  "경기 리뷰에서 기존 점수를 확인해 주세요.": "Check the current score in the match review.",
  "기존 점수는 시간 미상으로 남기고 새 득실 기록을 추가할까요?": "Keep the current goals as untimed entries and add this goal?",
  "경기 시간 수정": "Adjust match time",
  "초": "Seconds",
  "분과 초를 확인해 주세요.": "Check the minutes and seconds.",
  "경기를 종료하고 최종 점수를 기록할까요?": "End the match and save the final score?",
  "전반 시작": "Start first half",
  "후반 시작": "Start second half",
  "전반 종료": "End first half",
  "후반 종료": "End second half",
  "전반을 마치고 휴식할까요?": "End the first half for the break?"
},{
  "{} 대 {}": "{} v {}",
  "{} 대 {} ✎": "{} v {} ✎",
  "우리 팀{}": "Our team{}",
  "상대 대형{}": "Opponent shape{}",
  "{} · {}분 × {}": "{} · {} min × {}",
  "{} 종료": "End {}",
  "상대 {}": "Opponent {}",
  "득점 · {} · 도움 {}": "Goal · {} · Assist {}",
  "득점 · {} · 도움 없음": "Goal · {} · Unassisted",
  "어시스트 · {}": "Assist · {}",
  "대기 {} · 완료 {}": "{} ready · {} made",
  "교체 · {} → {}": "Sub · {} → {}",
  "상대 대형 · {}": "Opponent shape · {}",
  "실시간 기록 · {} · {}분 × {}": "Live match · {} · {} min × {}",
  "{}을 마치고 휴식할까요?": "End {} for the break?",
  "{} 시작": "Start {}",
  "전반 {}": "1st half {}",
  "후반 {}": "2nd half {}"
});
