# 20261210 — 커뮤니티 «프로필» 칸 (SQL 편집기에서 실행)

## 왜

프로필 앱은 만든 기기에만 저장한다. 그 한 장을 커뮤니티에 올려 팀을 찾는 선수 · 자리를 찾는 코치로 보이게 한다.
이 표가 없으면 앱의 «프로필» 칸은 «준비하고 있습니다»만 보인다(만들기 · PDF 는 그대로 된다).

## 바뀌는 것

- 새 표 `ps_comm_profiles`(한 계정에 한 줄 · 계정을 지우면 같이 지워짐). 기존 표 · 정책 · 함수는 건드리지 않는다.
- 생일은 받지 않고 출생 연도만. 연락처 칸은 읽기 권한이 없고 `ps_comm_profile_contact(owner)`(로그인한 사람만)로 한 건씩 읽는다.
- 올리거나 고칠 때마다 서버가 90일 기한을 다시 적는다. 지난 줄 · 숨긴 줄은 주인과 관리자만 읽는다.
- 신고는 기존 `ps_comm_reports` 에 `pf:<owner>` 로 쌓인다. 관리자 «커뮤니티» 탭에서 «프로필 숨기기»(`ps_admin_comm_profile_hide`).

## 실행 순서

1. `20261210_comm_profiles.sql` 실행 → «Success».
2. `20261210_comm_profiles.verify.sql` — 기대:
   `tbl true · rls true · policies 4 · trig true · contact_sel false · name_sel true · anon_ins false · funcs 3 · contact_auth true · contact_anon false · hide_anon false`
3. 앱 커뮤니티 › 프로필 칸: «올라온 프로필이 없습니다»가 보이면 설치 끝.

## 알고 둘 것

- 연락처 읽기에는 횟수 제한이 없다(로그인한 누구나 한 건씩). 긁어 가는 일이 보이면 기록 표 · 제한을 더한다.
- 숨긴 프로필을 되살리는 단추는 관리자 화면에 없다 — `select public.ps_admin_comm_profile_hide('pf:<owner>', false, null);`

## 되돌리기

`20261210_comm_profiles.rollback.sql` — ⚠ 올라온 프로필이 모두 지워진다.
