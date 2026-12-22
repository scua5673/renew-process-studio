# 읽고 듣기 휴지통

20261222_reading_posts.sql 적용 후 진행한다. 운영에서는 기존 글을 대상으로 삭제를 연습하지 않는다.

1. preflight.sql에서 RLS 활성, 정책 세 개 및 원래 목록 함수 일치를 확인한다. 이미 열이 있다면 verify.sql로 적용 여부를 확인한다.
2. 20261222_reading_trash.sql을 실행한다. 기존 행은 변경하지 않는다. 기존 관리자 수정 권한과 판본 검사를 사용한다.
3. verify.sql에서 총 글 수가 동일하고 leaks 0, authenticated_update 및 feed_filters 참, anon_update 및 hard_delete 거짓을 확인한다.
4. 관리자 화면의 삭제는 글과 첨부를 휴지통에 보관한다. 복원은 숨김 상태로 되돌리며 공개는 별도이다. 이미 발급된 오디오 주소는 만료 전까지 유효하다.
5. 앱을 되돌려야 하면 rollback.sql로 휴지통 변경만 잠근다. 숨김 제약과 목록 필터를 유지한다. 다시 활성화하려면 적용 SQL을 재실행한다.
