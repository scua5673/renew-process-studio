/* PROCESS STUDIO 영어 사전 — 커뮤니티(community.html · community-*.js)
   영어(cs_lang==='en')일 때만 i18n.js 가 받는다. 용어는 studio/i18n/GLOSSARY.md 를 따른다.
   D: 한국어 원문(공백은 한 칸으로) → 영어.  T: 구멍({})이 든 틀 → 영어 틀({} 차례대로, 차례를 바꾸려면 {1} {2}).
   C: CSS 선택자 → {원문: 영어} — 그 자리에서만 다른 말(없으면 {}).
   사용자 내용(선수 · 팀 이름 · 메모)은 넣지 않는다. 재기: node scripts/i18n-coverage.mjs --missing community */
(function(w,D,T,C){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);}).replace(/\{(\d)\}/g,'$$$1')}]);})(k,0);
for(k in C)(function(m,o,j){for(j in C[k])o[j]={en:C[k][j]};(w.PS_I18N_CTX_EXTRA||(w.PS_I18N_CTX_EXTRA=[])).push([k,o]);})(C[k],{});
})(window,{"이전 항목":"Previous item","다음 항목":"Next item","선택한 자료":"Selected item","원래 크기":"Restore size","크게 보기":"Expand","원본 영상":"Original video","원본 영상 보기 ↗":"Open video ↗","영상을 불러오지 못했어요. 아래 관련 훈련에서 작전판을 열어 보세요.":"Video unavailable. Open the board under Related drills below."},{},{});
/* 3.398 — 커뮤니티 «자료실» 칸(community-files.js) */
(function(w,D,T){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);})}]);})(k,0);
})(window,{"자료실":"Files","내려받아 쓰는 양식과 파일":"Templates and files to download","자료실 제목 검색":"Search files","← 자료실 목록":"← All files","내려받기":"Download","번호":"No.","분류":"Type","파일":"File","올린 날":"Posted","소개":"About","들어 있는 양식":"What's inside","쓰는 법":"How to use","찾는 글이 없습니다.":"No matching posts.","첫 글을 준비하고 있습니다.":"The first post is on its way.","PPT 양식":"PPT template","PROCESS 양식 모음":"PROCESS template pack","PROCESS 양식 모음.pptx":"PROCESS template pack.pptx","프로세스":"PROCESS","일정 · 연간 계획 · 훈련 세션 양식 18장":"18 slides: schedule, annual plan and training session templates","일정 · 연간 계획 · 훈련 세션을 파워포인트에서 바로 적는 양식 모음입니다. 스튜디오의 일정 PDF · 훈련 세션 PDF와 같은 모양이라, 인쇄해서 손으로 적거나 파워포인트에서 채워 쓸 수 있습니다.":"A pack of templates for writing schedules, annual plans and training sessions directly in PowerPoint. They match the studio's schedule and session PDFs, so you can print and write by hand or fill them in on screen.","주간 · 월간 · 일간 일정 (3장)":"Weekly, monthly and daily schedule (3 slides)","연간 계획 · 월별 계획표 (2장)":"Annual plan and month-by-month planner (2 slides)","선수 · 장비 토큰 모음 — 복사해서 훈련 양식에 붙여 씁니다 (1장)":"Player and equipment tokens — copy and paste onto a session template (1 slide)","훈련 세션 양식 — 운동장 · 모눈, 1 · 2 · 3 · 4칸 (8장)":"Training session templates — pitch or grid, 1 to 4 panels (8 slides)","작성 예시 (4장)":"Filled-in examples (4 slides)","주간 일정":"Weekly schedule","월간 일정":"Monthly schedule","연간 계획":"Annual plan","선수 · 장비 토큰":"Player and equipment tokens","훈련 세션 · 1칸":"Training session · 1 panel","훈련 세션 · 3칸":"Training session · 3 panels","내려받아 파워포인트 · 키노트 · 구글 슬라이드에서 엽니다.":"Download and open in PowerPoint, Keynote or Google Slides.","쓸 양식 장만 복사해 새 파일에 붙입니다.":"Copy only the slides you need into a new file.","토큰 모음 장에서 선수 · 콘 · 화살표를 복사해 운동장 위에 놓습니다.":"Copy players, cones and arrows from the token slide onto the pitch.","코치 프로필 덱 — 원칙과 방법론":"Coach profile deck — principles and methodology","코치 프로필 덱.pptx":"Coach profile deck.pptx","프로 구단에 보내는 코치 프로필 틀 21장":"A 21-slide coach profile template to send to professional clubs","이력서는 어디서 일했는지를 말하고, 이 덱은 어떻게 일하는지를 보여 줍니다.":"A r\u00e9sum\u00e9 says where you worked; this deck shows how you work.","게임모델, 주간 일정, 훈련, 선수 육성을 21장에 담는 틀입니다. 프로세스에 쌓아 둔 자료를 그대로 옮겨 채우면 됩니다.":"A 21-slide template for your game model, weekly schedule, training and player development. Fill it with what you already keep in PROCESS.","받는 중…":"Downloading…","준비됨 · 한 번 더 눌러 저장":"Ready · tap again to save","파일을 받지 못했습니다. 다시 눌러 주세요.":"Could not download the file. Please tap again.","표지 · 플레이 스타일 · 숫자 · 팀 원칙":"Cover, playing style, numbers and team principles","게임모델 네 국면 — 공을 가졌을 때 · 잃은 순간 · 상대에게 있을 때 · 되찾은 순간":"Four moments of the game model — in possession, on losing it, out of possession, on winning it back","주간 사이클 · 스태프 운영 · 대표 훈련 · 팀 용어":"Weekly cycle, staff, key sessions and team vocabulary","포지션별 선수 기준 · IDP 과정 · 사례":"Player criteria by position, IDP process and cases","표지":"Cover","공을 가졌을 때":"When we have the ball","플레이 스타일":"Playing style","네 국면 한 장":"Four moments on one slide","주간 사이클":"Weekly cycle","대괄호 [ ] 안은 모두 예시입니다. 내 말로 바꾸고, 해당 없는 장은 지웁니다.":"Everything in [ ] is an example. Rewrite it in your own words and delete slides that don't apply.","2번 장(채우는 법 안내)은 보내기 전에 지웁니다.":"Delete slide 2 (how to fill it in) before sending.","장마다 아래에 프로세스의 어느 메뉴에서 자료를 가져오는지, 발표자 노트에 채우는 방법이 적혀 있습니다.":"Each slide notes at the bottom which PROCESS menu the material comes from, and the speaker notes explain how to fill it in.","선수 이름과 영상은 동의받은 것만 넣습니다.":"Only include player names and video you have consent for."},{"자료 {}개":"{} resources","내려받기 · {}":"Download · {}","PPT · {}장 · {}":"PPT · {} slides · {}"});
/* 3.398 — 커뮤니티 «감독» 칸(community-manager.js) */
(function(w,D,T){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);})}]);})(k,0);
})(window,{"1 · 어느 팀 감독을 맡을까요":"1 · Which team will you manage?","1 홍길동 GK 2 김철수 DF":"1 Hong Gildong GK 2 Kim Cheolsu DF","A매치":"Internationals","K리그":"K League","해외 빅매치":"Big matches abroad","«감독» 칸을 준비하고 있습니다.":"The Manager tab is being prepared.","«미팅 만들기»를 누르면 작전판이 열리고, 포메이션과 운동장을 고른 뒤 기본 장이 깔립니다. 장을 더하거나 빼고, 화살표와 장면, 선수에게 할 말을 적습니다. 다 만들면 위쪽 «커뮤니티에 올리기»를 누릅니다.":"Press “Create meeting” to open the board, pick formations and a pitch, and get the default slides. Add or remove slides, draw arrows and scenes, and write what you'd tell the players. When done, press “Publish to community” at the top.","· 숨김":"· hidden","← 경기 목록":"← All matches","감독":"Manager","걸린 경기":"Listed matches","걸린 경기가 없습니다.":"No matches listed.","경기 · 팀 명단 관리":"Manage matches & squads","경기 걸기":"List a match","경기 목록을 불러오는 중…":"Loading matches…","경기 목록을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.":"Couldn't load matches. Check your connection and try again.","경기 종류":"Match type","경기를 걸었습니다":"Match listed","경기를 고르고 한 팀의 감독이 되어 미팅을 만들어 올립니다.":"Pick a match, take charge of one team and publish your team talk.","경기를 다시 보이게 했습니다":"Match is visible again","경기를 먼저 골라 주세요":"Pick a match first","경기를 삭제했습니다":"Match deleted","경기를 숨겼습니다":"Match hidden","경기마다 한 팀의 감독이 되어 만드는 미팅":"Team talks made by taking charge of one team per match","고친 미팅을 올렸습니다":"Updated meeting published","골키퍼는 한 명만 골라 주세요":"Pick only one goalkeeper","공개된 프로 · 대표 선수의 이름만 넣어 주세요. 엠블럼 · 사진은 넣지 않습니다.":"Enter only names of publicly known professional or national-team players. No crests or photos.","관리자만 할 수 있습니다":"Admins only","내 미팅 고쳐 올리기":"Update my meeting","내 미팅 지우기":"Delete my meeting","내가 감독이라면":"If I were the manager","내가 맡는 팀":"My team","두 팀 모두":"Both teams","로그인이 만료됐습니다. 다시 로그인해 주세요":"Your session expired. Please sign in again","로그인한 뒤 만들 수 있습니다":"Sign in to create","로그인한 뒤 올릴 수 있습니다":"Sign in to publish","맡은 팀":"Team you manage","명단 — 한 줄에 한 명 «번호 이름 포지션(GK · DF · MF · FW)». 앞의 11명이 기본 선발입니다.":"Squad — one player per line: “number name position (GK · DF · MF · FW)”. The first 11 are the default starters.","미팅 만들기 →":"Create meeting →","미팅 만들기":"Create meeting","미팅 만들기는 아이패드 · 컴퓨터에서 합니다":"Create meetings on an iPad or computer","미팅 올리기":"Publish meeting","미팅 제목·아이디 검색":"Search meetings or IDs","미팅을 불러오는 중…":"Loading meetings…","미팅을 열지 못했습니다":"Couldn't open the meeting","미팅을 올렸습니다":"Meeting published","미팅을 지웠습니다":"Meeting deleted","보관함 미팅 올리기":"Publish from library","보관함 미팅":"Library meetings","보관함에 미팅 자료가 없습니다. «＋ 내 미팅 만들기»로 먼저 만들어 주세요.":"No meetings in your library. Create one first with “+ Create my meeting”.","보이기":"Show","새 팀":"New team","서로 다른 두 팀을 골라 주세요":"Pick two different teams","선발은 11명까지 고를 수 있습니다. 먼저 한 명을 빼 주세요":"You can pick up to 11 starters. Remove one first","선수 이름은 두 팀 명단에 있는 이름만 올라갑니다. 사진과 그 밖의 이름은 자동으로 빠집니다. 한 경기에 한 개만 올릴 수 있고, 킥오프 전까지 고쳐 올릴 수 있습니다.":"Only player names from the two squads are published. Photos and other names are removed automatically. One meeting per match, editable until kick-off.","숨기기":"Hide","아직 올라온 미팅이 없습니다. 첫 감독이 되어 보세요.":"No meetings yet. Be the first manager.","앱 안에서 열면 여기서 바로 만들 수 있습니다":"Open inside the app to create here","어떻게 압박하고 어떻게 공격할지 한 줄로":"How you'd press and attack, in one line","열려 있는 경기가 없습니다. 다음 경기를 준비하고 있습니다.":"No open matches. The next one is being prepared.","예: 바깥으로 몰아서 뺏는다":"e.g. Force them wide and win it there","올라온 미팅이 없습니다.":"No meetings.","올라온 미팅이나 걸린 경기가 있어 지울 수 없습니다":"Can't delete — meetings or matches still refer to it","올리지 못했습니다. 잠시 뒤 다시 시도해 주세요":"Couldn't publish. Please try again shortly","올린 미팅을 지울까요?":"Delete your published meeting?","올릴 미팅 (보관함)":"Meeting to publish (library)","올릴 미팅을 골라 주세요":"Pick a meeting to publish","용량이 커서 올릴 수 없습니다. 슬라이드나 장면 수를 줄여 주세요":"Too large to publish. Reduce slides or scenes","원정 팀":"Away team","홈 팀":"Home team","이 경기는 마감됐습니다":"This match is closed","이 경기에 이미 올린 미팅이 있습니다. 목록을 다시 불러옵니다":"You already published for this match. Reloading the list","이 미팅은 올릴 수 없습니다":"This meeting can't be published","이 종류의 경기가 없습니다.":"No matches of this type.","이 팀은 아직 명단이 없습니다. 번호 토큰으로 시작하고, 이름은 미팅에서 직접 적을 수 있습니다.":"This team has no squad yet. Start with numbered tokens and type names in the meeting.","이미 사용 중인 아이디입니다":"That ID is taken","저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요":"Couldn't save. Please try again shortly","찾는 미팅이 없습니다.":"No matching meetings.","커뮤니티 아이디 (모두에게 보이는 이름)":"Community ID (visible to everyone)","커뮤니티 아이디는 한글 · 영문 · 숫자 · _ · . 으로 2~16자입니다":"Community IDs are 2–16 characters: letters, numbers, _ and .","킥오프 (이 시각에 마감)":"Kick-off (closes at this time)","킥오프 시각을 앞날로 정해 주세요":"Set a kick-off time in the future","킥오프가 지나 마감됐습니다":"Kick-off has passed — closed","팀 고르기":"Pick a team","팀 명단 고치기":"Edit squad","팀 명단":"Squads","팀 이름을 적어 주세요":"Enter a team name","팀이 없습니다. 먼저 팀과 명단을 넣어 주세요.":"No teams. Add a team and its squad first.","한 줄 소개":"One-line summary","한글 · 영문 · 숫자 · _ · . 2~16자":"Letters, numbers, _ and . · 2–16 characters","＋ 내 미팅 만들기":"+ Create my meeting","＋ 새 팀":"+ New team"},{"{} · 마감":"{} · closed","{} — 미팅 보기":"{} — view meeting","{} 감독 {}명 · {} 감독 {}명":"{} managers {} · {} managers {}","{} 감독 · {}":"{} manager · {}","{} 감독":"{} manager","{} 킥오프에 마감":"closes at kick-off {}","{}{} 감독":"{}{} manager","{}월 {}일 ({}) {}:{}":"{}/{} ({}) {}:{}","«{}» 경기를 삭제할까요? 올라온 미팅은 지워지지 않습니다.":"Delete the match “{}”? Published meetings are kept.","♥ {} · 담기 {}":"♥ {} · saved {}","미팅 {}개":"{} meetings","선발은 11명을 골라 주세요 (지금 {}명)":"Pick 11 starters (now {})","팀 명단을 저장했습니다 · {}명":"Squad saved · {} players","팀을 만들었습니다 · {}명":"Team created · {} players"});

/* 3.406 — 자료실 «상대 분석 양식» */
(function(w,D){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),k;for(k in D)(E[k]||(E[k]={})).en=D[k];
})(window,{"상대 분석 양식 — 국면별 분석과 경기 계획":"Opponent analysis template — phase analysis and game plan","상대 분석 양식.pptx":"Opponent analysis template.pptx","상대 분석부터 선수 미팅까지 19장":"19 slides, from opponent analysis to the team meeting","다음 상대를 본 대로 적고, 그대로 선수 미팅까지 가져가는 양식입니다.":"Write down what you saw of the next opponent and take it straight into the team meeting.","상대가 하는 것 세 줄, 우리의 대응 두 줄, 장면 하나. 국면마다 한 장에 담습니다. 국면 이름은 팀 운영 › 경기 › 상대 분석과 같습니다.":"Three lines on what they do, two on our response, one scene — one slide per phase. Phase names match Team › Match › Opponent analysis.","표지 · 한 장 요약 · 최근 경기 · 예상 선발 · 핵심 선수":"Cover, one-page summary, recent matches, expected line-up, key players","국면별 분석 — 공격 시 · 수비 시 · 수비→공격 전환 · 공격→수비 전환 (6장)":"Phase analysis — in possession, out of possession, both transitions (6 slides)","세트피스 — 상대 공격 · 상대 수비 (2장)":"Set pieces — their attack and their defence (2 slides)","경기 계획 · 오늘 세 가지 · 경기 후 예상과 실제":"Game plan, three messages for today, expected vs actual after the match","한 장 요약":"One-page summary","예상 선발":"Expected line-up","핵심 선수":"Key players","빌드업":"Build-up","오늘 세 가지":"Three messages for today","대괄호 [ ] 안은 모두 예시입니다. 본 것만 내 말로 바꾸고, 못 본 국면의 장은 지웁니다.":"Everything in [ ] is an example. Rewrite only what you saw and delete slides for phases you did not see.","2번 장(채우는 법 안내)은 미팅 전에 지웁니다.":"Delete slide 2 (how to fill it in) before the meeting.","예상 선발 장의 운동장과 선수 토큰은 도형입니다. 끌어서 옮기고 번호를 고칩니다.":"The pitch and player tokens on the line-up slide are shapes. Drag them and edit the numbers.","3 ~ 15번은 코치 분석, 16 ~ 18번은 선수 미팅에 그대로 씁니다.":"Slides 3–15 are the coaches' analysis; 16–18 go straight into the team meeting."});

/* 3.426 — 커뮤니티 «프로필» 칸(community-profiles.js) */
(function(w,D,T){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)if(!E[k])E[k]={en:D[k]};
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);})}]);})(k,0);
})(window,{"서울":"Seoul","인천":"Incheon","강원":"Gangwon","충북":"Chungbuk","충남":"Chungnam","대전":"Daejeon","세종":"Sejong","전북":"Jeonbuk","전남":"Jeonnam","광주":"Gwangju","경북":"Gyeongbuk","경남":"Gyeongnam","대구":"Daegu","울산":"Ulsan","부산":"Busan","제주":"Jeju","해외":"Abroad","경기 영상":"Match video","제안을 받습니다":"Open to offers","자리를 찾고 있습니다":"Looking for a role","팀을 찾고 있습니다":"Looking for a team","프로필에 이름을 적어 주세요":"Add a name to the profile first","활동 지역을 하나 이상 골라 주세요":"Pick at least one region","본인 또는 보호자 확인에 체크해 주세요":"Tick the player-or-guardian confirmation","로그인하면 내 프로필을 올릴 수 있습니다":"Sign in to post your profile","프로필을 만들고 커뮤니티에 올려 보세요":"Make a profile and post it to the community","내리기":"Take down","다시 올리기":"Post again","올린 내용 고치기":"Edit the post","내 프로필":"My profile","지역":"Region","출생 연도":"Birth year","조건에 맞는 프로필이 없습니다.":"No profiles match.","올라온 프로필이 없습니다. 첫 프로필을 올려 보세요.":"No profiles yet. Be the first to post one.","자리를 찾는 선수 · 코치":"Players and coaches looking for a place","로그인한 사람에게 보입니다":"Shown to signed-in users","연락처 보기":"Show contact","찾는 자리":"Looking for","← 프로필 목록":"← All profiles","활동 지역":"Regions","한 장으로 보기 (PDF)":"One-page view (PDF)","이 기기에 만든 프로필이 없습니다. 먼저 프로필을 만들어 주세요.":"There is no profile on this device yet. Make one first.","생일은 올리지 않고 «2010년생»처럼 연도만 보입니다":"The birthday stays private. Only the year is shown, like “born 2010”.","장점 · 경력 같은 자세한 내용":"Details such as strengths and career","로그인한 사람이 «연락처 보기»를 눌렀을 때만 보입니다":"Shown only when a signed-in user presses “Show contact”.","본인 또는 보호자가 올리는 프로필입니다":"This profile is posted by the person or a guardian","만 14세 미만 선수는 보호자가 확인하고 올려 주세요":"For players under 14, a guardian should review and post it.","예: 고등학교 팀 · 오른쪽 수비":"e.g. High school team · right back","올릴 프로필":"Profile to post","프로필 고치기":"Edit profile","찾고 있습니다":"Looking","팀 · 자리를 적극적으로 찾는 중":"Actively looking for a team or role","좋은 제안이면 이야기합니다":"Happy to talk about a good offer","찾는 자리 한 줄":"What you are looking for, in one line","세 곳까지":"up to three","보여 줄 칸":"What to show","이름 · 포지션(직책) · 소속은 늘 보입니다.":"Name, position (role) and team are always shown.","90일 동안 올리기":"Post for 90 days","프로필 칸을 준비하고 있습니다. 만들기와 PDF는 지금도 쓸 수 있습니다.":"The Profiles tab is being set up. You can still make profiles and PDFs.","프로필 만들기 · 고치기":"Make · edit a profile","프로필을 불러오지 못했습니다.":"Could not load profiles.","로그인하면 프로필을 올릴 수 있습니다":"Sign in to post a profile","로그인하면 연락처를 볼 수 있습니다":"Sign in to see the contact","만든 프로필은 이 기기에 저장됩니다. 커뮤니티에는 «올리기»를 눌러야 보입니다.":"Profiles are saved on this device. They appear in the community only after you press “Post”.","올릴 프로필을 골라 주세요":"Pick a profile to post","프로필에 연락처를 적은 뒤 올려 주세요":"Add a contact to the profile, then post","프로필을 올렸습니다 · 90일 동안 보입니다":"Profile posted · visible for 90 days","로그인이 만료됐습니다 · 다시 로그인해 주세요":"Your sign-in expired · please sign in again","올리지 못했습니다 · 잠시 뒤 다시 해 주세요":"Could not post · try again shortly","올린 프로필을 커뮤니티에서 내릴까요? 이 기기의 프로필은 그대로 남습니다.":"Take your profile down from the community? The profile on this device stays.","프로필을 내렸습니다":"Profile taken down","내리지 못했습니다 · 잠시 뒤 다시 해 주세요":"Could not take it down · try again shortly","연락처를 불러오지 못했습니다":"Could not load the contact","이 프로필을 신고할까요? 운영자가 확인합니다.":"Report this profile? An admin will review it.","신고를 접수했습니다":"Report received","신고하지 못했습니다 · 잠시 뒤 다시 해 주세요":"Could not report · try again shortly","한 장으로 열지 못했습니다":"Could not open the one-page view","활동 지역은 세 곳까지 고를 수 있습니다":"You can pick up to three regions","팀을 찾는 선수 · 자리를 찾는 코치":"Players looking for a team · coaches looking for a role","이름·포지션·소속 검색":"Search name, position, team","프로필 만들기":"Make a profile","만들기 · 고치기":"Make · edit","커뮤니티에 올리기":"Post to community","지금 상태":"Status","불러오는 중…":"Loading…"},{"{}년생":"born {}","이 기기에 만든 프로필 {}장":"{} profile(s) on this device","«{}» 운영자 확인으로 목록에서 내려간 상태입니다 · 오류 제보로 문의해 주세요":"“{}” was taken off the list after an admin review · contact us through Report a problem","«{}» 90일이 지나 목록에서 내려갔습니다":"“{}” left the list after 90 days","«{}» 올라가 있습니다 · {}까지 보입니다":"“{}” is posted · visible until {}","{}에 올림 · {}까지 보입니다":"Posted {} · visible until {}","프로필 {}개":"{} profiles"});
/* 3.440 프로필 경력 · 새로 올라온 프로필 (community-profiles.js) */
(function(w,D,T){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)if(!E[k])E[k]={en:D[k]};
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);})}]);})(k,0);
})(window,{"새로":"New","수상 · 대회":"Awards · competitions"},{"프로필 {}개 · 이번 주 새로 {}":"{} profiles · {} new this week"});

/* Community podcast */
(function(w,D,T){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={}),R=w.PS_I18N_RULES_EXTRA||(w.PS_I18N_RULES_EXTRA=[]),k;
for(k in D)(E[k]||(E[k]={})).en=D[k];
for(k in T)(function(k,n){R.push([new RegExp('^'+k.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{\}/g,'(.{1,80}?)')+'$'),{en:T[k].replace(/\{\}/g,function(){return '$'+(++n);}).replace(/\{(\d)\}/g,'$$$1')}]);})(k,0);
})(window,{
  "미니 허들":"Mini hurdle",
  "권장 크기":"Suggested size",
  "별도 안내 없음":"Not specified",
  "배치와 운영 자세히 보기":"Setup and instructions",
  "훈련 정렬":"Sort drills",
  "기본순":"Default",
  "역순":"Reverse",
  "훈련 분류":"Drill category",
  "이름순":"Name",
  "훈련 설계":"Drill plan",
  "작전판 재생 위치":"Playback position",
  "팟캐스트":"Podcast",
  "팟캐스트 공유":"Share podcast",
  "최신 회차":"Latest episode",
  "회차 목록":"Episodes",
  "회차 더 보기":"More episodes",
  "목록 접기":"Show fewer episodes",
  "이어 듣기":"Resume",
  "재생 중":"Now playing",
  "재생 위치":"Playback position",
  "팟캐스트 재생 진행률":"Podcast playback progress",
  "존 우든":"John Wooden",
  "부드러움보다 강한 것은 없다":"Nothing Is Stronger Than Gentleness",
  "우나이 에메리":"Unai Emery",
  "세비야는 결승에서 어떻게 흐름을 바꿨나":"How Sevilla Turned the Final Around",
  "토마스 프랑크":"Thomas Frank",
  "브렌트퍼드는 어떻게 팀을 키웠나":"How Brentford Built a Team",
  "차비":"Xavi",
  "바르셀로나의 두 시대":"Two Eras at Barcelona",
  "엔초 마레스카":"Enzo Maresca",
  "풀백은 왜 중앙으로 들어갈까":"Why Fullbacks Move Inside",
  "티아고 알칸타라":"Thiago Alcântara",
  "세 감독, 세 가지 미드필더 역할":"Three Coaches, Three Midfield Roles",
  "세스크 파브레가스":"Cesc Fàbregas",
  "압박을 끌어들여 전진하는 빌드업":"Building Up by Inviting Pressure",
  "세스크 파브레가스 · 압박을 끌어들여 전진하는 빌드업":"Cesc Fàbregas · Building Up by Inviting Pressure",
  "프로세스 팟캐스트":"PROCESS Podcast",
  "축구 전술과 코칭을 다루는 오디오 시리즈":"An audio series about football tactics and coaching",
  "전체 공유":"Share series",
  "회차 공유":"Share episode",
  "재생":"Play",
  "일시정지":"Pause",
  "공식 페이지 ↗":"Official page ↗",
  "글로 읽기":"Read the article",
  "글 닫기":"Close article",
  "회차 글":"Episode article",
  "공식 글 보기 ↗":"Read on the official site ↗",
  "글을 불러오는 중이에요.":"Loading the article.",
  "글을 불러오지 못했어요. 공식 글을 열거나 다시 시도해 주세요.":"The article could not load. Open the official article or try again.",
  "팟캐스트 미니 플레이어":"Podcast mini player",
  "재생 종료":"Stop playback",
  "팟캐스트 공유 링크":"Podcast share link",
  "공유 링크를 복사했어요.":"Link copied.",
  "아래 링크를 복사해서 공유하세요.":"Copy the link below to share.",
  "오디오를 불러오지 못했어요. 잠시 후 다시 시도하거나 공식 페이지에서 들어보세요.":"Audio couldn't load. Try again shortly or listen on the official site.",
  "Google NotebookLM으로 제작한 AI 오디오입니다.":"AI audio produced with Google NotebookLM.",
  "존 우든 · 부드러움보다 강한 것은 없다":"John Wooden · Nothing Is Stronger Than Gentleness",
  "코칭과 리더십":"Coaching and leadership",
  "23분 18초":"23m 18s",
  "우나이 에메리 · 세비야는 결승에서 어떻게 흐름을 바꿨나":"Unai Emery · How Sevilla Turned the Final Around",
  "경기 중 전술 조정":"In-game tactical adjustments",
  "11분":"11m",
  "토마스 프랑크 · 브렌트퍼드는 어떻게 팀을 키웠나":"Thomas Frank · How Brentford Built a Team",
  "구단 운영과 선수 성장":"Club management and player development",
  "15분 54초":"15m 54s",
  "차비 · 바르셀로나의 두 시대":"Xavi · Two Eras at Barcelona",
  "팀 문화와 지도 방식":"Team culture and coaching methods",
  "15분 21초":"15m 21s",
  "엔초 마레스카 · 풀백은 왜 중앙으로 들어갈까":"Enzo Maresca · Why Fullbacks Move Inside",
  "인버티드 풀백":"Inverted fullbacks",
  "13분 18초":"13m 18s",
  "티아고 알칸타라 · 세 감독, 세 가지 미드필더 역할":"Thiago Alcântara · Three Coaches, Three Midfield Roles",
  "미드필더의 역할":"Midfield roles",
  "16분 12초":"16m 12s",
  "파브레가스의 빌드업, 압박을 끌어들여 전진하는 법":"Fàbregas on Building Up by Inviting Pressure",
  "빌드업":"Build-up",
  "21분 35초":"21m 35s"
},{
  "작전판 따라 보기 · {}":"Board walkthrough · {}",
  "{}화 · {} · {}":"Episode {} · {} · {}",
  "{}화 · {}":"Episode {} · {}",
  "{}화 재생":"Play episode {}",
  "{}화 일시정지":"Pause episode {}",
  "{} {}화 · {}":"{} episode {} · {}"
});

(function(w,D){var E=w.PS_I18N_EXTRA||(w.PS_I18N_EXTRA={});for(var k in D)(E[k]||(E[k]={})).en=D[k];})(window,{
  "커뮤니티 메뉴":"Community navigation",
  "훈련":"Training",
  "이미 보관함에 있어요":"Already in your library",
  "읽고 듣기":"Read & listen",
  "참여":"Participate",
  "훈련 유형":"Training type",
  "자료 출처":"Resource source",
  "회원 아이디어":"Member ideas",
  "프로세스 아이디어":"Process ideas",
  "프로팀 훈련":"Pro club training",
  "게시글":"Post",
  "커뮤니티 게시글":"Community post",
  "다시 불러오기":"Reload",
  "공유 위치":"Share in",
  "아이디어 올리기":"Share an idea",
  "한 줄 소개 (선택)":"Short description (optional)",
  "예: 패스 후 다시 받을 위치를 찾는 훈련":"Example: Get into position to receive after passing",
  "훈련 이름·주제·코치 질문 검색":"Search drills, topics and coaching questions",
  "공유 자료를 불러오지 못했어요.":"Could not load shared resources.",
  "훈련 그림 선택":"Choose a drill diagram",
  "릴스 보기 ↗":"View Reel ↗",
  "훈련 보기":"View drill",
  "경기 분석 보기":"View match analysis",
  "작전판 보기":"View board",
  "회원 훈련":"Member drills",
  "프로세스 훈련":"Process drills",
  "목적별":"By objective",
  "구단별":"By club",
  "프로세스 훈련 분류":"Process drill collections",
  "구단":"Club",
  "훈련 형태":"Drill type",
  "훈련 설계 보기":"View drill",
  "훈련을 열지 못했어요. 다시 시도해 주세요.":"Could not open the drill. Please try again.",
  "조건에 맞는 훈련이 없어요. 검색어나 인원, 경기 국면을 바꿔 보세요.":"No matching drills. Try another search, player count or phase.",
  "훈련 번호와 인원을 확인해 주세요.":"Check the drill number and player count.",
  "훈련을 불러오는 중…":"Loading drill…",
  "바르셀로나":"Barcelona",
  "한지 플릭":"Hansi Flick",
  "5대2 론도":"5v2 rondo",
  "6번이 2번을 압박할 때, 3번은 가까이 올까요, 폭을 유지할까요?":"When No. 6 presses No. 2, should No. 3 come closer or stay wide?",
  "바이에른 뮌헨":"Bayern Munich",
  "뱅상 콤파니":"Vincent Kompany",
  "5대2에서 5대8 전환":"5v2 to 5v8 transition",
  "전환 론도":"Transition rondo",
  "6번이 공을 따내는 순간, 바깥의 12번은 어느 쪽으로 움직여야 할까요?":"Where should No. 12 move on the outside as No. 6 wins the ball?",
  "리버풀":"Liverpool",
  "아르네 슬롯":"Arne Slot",
  "3대3 미니게임 + 골키퍼 2명":"3v3 small-sided game with two goalkeepers",
  "미니게임":"Small-sided game",
  "1번이 3번에게 공을 보낼 때 2번은 어디에 남아야 다음 슈팅을 준비할 수 있을까요?":"When No. 1 passes to No. 3, where should No. 2 stay to be ready for a follow-up shot?",
  "목적별 훈련":"Drills by purpose",
  "구단·감독·훈련 번호 검색":"Search by club, coach or drill number",
  "훈련 설계 보기 →":"View drill →",
  "인스타그램 릴스 보기 ↗":"Watch on Instagram ↗",
  "조건 초기화":"Reset filters",
  "훈련 목적":"Training objective",
  "준비물":"Equipment",
  "애니메이션 보기":"Watch animation",
  "공유 자료":"Shared resources",
  "점유 게임":"Possession game",
  "공격 전개":"Attacking play",
  "전환 게임":"Transition game",
  "워밍업":"Warm-up",
  "마무리":"Finishing",
  "코칭 주제":"Coaching focus",
  "전체 코칭 주제":"All coaching focuses",
  "훈련 더 보기":"Show more drills",
  "론도":"Rondo",
  "게임 형태":"Game format",
  "실사 원본 보기 ↗":"Watch original footage ↗",
  "훈련 분류":"Drill category",
  "전체 구단":"All clubs",
  "전체 훈련 형태":"All drill types",
  "FIFA 훈련":"FIFA drills",
  "읽고 듣기 모아보기":"Browse articles and podcasts",
  "아티클":"Articles",
  "아티클 읽기":"Read article",
  "아티클 유형":"Article type",
  "아티클 검색":"Search articles",
  "해외 번역":"Translations",
  "자료 요약":"Source summaries",
  "관련 팟캐스트 듣기":"Listen to related episode",
  "← 아티클 목록":"← All articles",
  "공개된 해외 번역 글이 여기에 모입니다.":"Published translations appear here.",
  "공개된 자료 요약이 여기에 모입니다.":"Published source summaries appear here.",
  "아티클을 불러오는 중이에요.":"Loading articles…",
  "아티클 목록을 불러오지 못했어요.":"Could not load articles.",
  "검색에 맞는 아티클이 없어요.":"No articles match your search.",
  "아티클 본문을 불러오는 중이에요.":"Loading article…",
  "아티클 본문을 불러오지 못했어요.":"Could not load the article.",
  "참여 메뉴":"Participation menu",
  "선수·코치 찾기":"Find players & coaches",
  "팀을 찾는 선수와 자리를 찾는 코치의 프로필":"Profiles of players and coaches seeking a team",
  "경기 둘러보기 →":"Browse matches →",
  "프로필 둘러보기 →":"Browse profiles →",
  "경기 전에 내 팀의 미팅을 만들어 공유합니다.":"Create and share your team's pre-match meeting.",
  "압박을 넘는 빌드업":"Building Up through Pressure",
  "세 번째 선수는 언제 패스 길을 만들어 줄까?":"When does the third player open a passing lane?",
  "세 번째 사람으로 압박을 넘긴다":"Break the press with the third player",
  "압박 속에서 패스하기":"Passing under pressure",
  "프로세스 · 훈련 · 빌드업":"Process · Drill · Build-up",
  "원문 보기 ↗":"View original ↗",
  "관련 훈련 →":"Related drill →",
  "작전판을 준비하고 있어요":"Loading the board…",
  "파브레가스의 빌드업":"Fàbregas on Build-up",
  "팟캐스트 1화 · 21:35":"Podcast episode 1 · 21:35",
  "팟캐스트 듣기":"Play podcast",
  "전술노트 올리기":"Publish a tactical note",
  "엘미하 계정만 전술노트를 올릴 수 있어요":"Only the Elmiha account can publish tactical notes",
  "훈련·작전판·경기 분석 검색":"Search drills, boards, and match analysis",
  "훈련과 경기 준비에 내려받아 쓰는 양식":"Download templates for training and match preparation"
});
