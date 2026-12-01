프론트엔드 연동 API 명세 (조회 중심)
대상 화면: 서가 → 칸 → 스캔 세션 → 결과 상세

응답 예시는 개발 서버(로컬 시드 데이터)에서 실제로 받은 값입니다. 긴 목록은 일부만 실었습니다.
[구현됨] 지금 바로 호출할 수 있는 API입니다.
[제안] 아직 없는 API이며, 합의되면 백엔드에서 추가합니다.
[가정] 값은 구현돼 있지만 팀 합의 전이라 바뀔 수 있습니다.
확정이 필요한 항목은 마지막 장 "결정 필요 목록"에 모았습니다.
1. 공통 규칙
항목
내용
Base URL
http://<서버>:8000 (로컬: http://127.0.0.1:8000, Swagger: /docs)
CORS
기본 허용: localhost:3000, localhost:5173 (127.0.0.1 포함). 다른 주소는 .env의 CORS_ORIGINS에 추가
인증
조회(GET)는 인증 없음. 쓰기(생성·취소·수정)는 헤더 X-Admin-Token: <토큰> 필요. [가정] 로그인 방식이 정해지면 교체
시간
모두 UTC, ISO 8601 + Z (예: 2026-10-30T03:29:58Z). 화면 표시는 프론트에서 KST로 변환
목록 응답
{ "items": [...], "total": 53, "limit": 20, "offset": 0 }. limit는 최대 100
상태 코드 값
모두 대문자 문자열 (예: "MISPLACED_SUSPECTED")
null
값이 없거나 판정할 수 없을 때는 필드를 빼지 않고 null로 보냄
오류 응답 (모든 API 공통)
{
  "error": {
    "code": "NOT_FOUND",
    "message": "서가 'A-09'를 찾을 수 없습니다.",
    "details": null
  }
}
HTTP	code	의미
401	UNAUTHORIZED	관리자 토큰 없음·불일치
403	FORBIDDEN	권한 없음
404	NOT_FOUND	대상 없음
409	ALREADY_EXISTS / DUPLICATE_REQUEST / INVALID_STATE	중복, 또는 현재 상태에서 불가능한 요청 (예: 이미 끝난 작업 취소)
422	VALIDATION_ERROR	요청 형식 오류. details[].field에 문제 필드
500	INTERNAL_ERROR	서버 오류
2. ID 규칙
[가정] 형식은 app/core/ids.py의 정규식 하나로 관리합니다. 바뀌면 그 파일만 고칩니다.

대상	형식	예시	비고
서가	^[A-Z]-\d{2}$	A-03	구역 A의 3번 서가. zone은 앞 글자
칸	^[A-Z]-\d{2}-\d{2}$	A-03-02	서가 ID + 칸 번호. position은 1부터
도서(서지)	정수	30	같은 책 제목 단위
복본	도서관 등록번호 ^EM\d+$ (예전 형식 BOOK-\d+도 허용)	EM0223782	실제 책 한 권. 위치·판정은 모두 복본 기준
스캔 세션	SCAN-…	SCAN-20261030032958-e5ff26	백엔드가 생성
관측	OBS-…	OBS-20261030032958-e5ff26-003	AI가 생성. 책등 1개를 1번 본 기록
검증 결과	정수	1238	판정 1건. 결과 상세 화면의 기준 ID
로봇 / 작업	R001 / TASK-…
화면 라우팅 키 권장: 서가 shelf_id, 칸 slot_id, 세션 scan_session_id, 결과 상세 verification_id(정수)

3. 화면별 API
3-1. 서가 목록 — GET /shelves [구현됨]
[
  {
    "id": "A-03", "zone": "A", "name": null, "description": null,
    "slots": [
      { "id": "A-03-01", "position": 1 },
      { "id": "A-03-02", "position": 2 }
    ]
  }
]
페이지 없이 배열 전체를 반환합니다.

3-2. 서가 상세(칸별 등록 도서) — GET /shelves/{shelf_id} [구현됨]
{
  "id": "A-03", "zone": "A", "name": null, "description": null,
  "slots": [
    { "id": "A-03-01", "position": 1, "registered_copies": [] },
    { "id": "A-03-02", "position": 2, "registered_copies": [
      { "book_copy_id": "BOOK-125", "book_id": 30, "title": "파이썬 프로그래밍", "loan_status": "AVAILABLE" },
      { "book_copy_id": "BOOK-126", "book_id": 30, "title": "파이썬 프로그래밍", "loan_status": "AVAILABLE" }
    ]},
    { "id": "A-03-04", "position": 4, "registered_copies": [
      { "book_copy_id": "BOOK-128", "book_id": 32, "title": "데이터베이스 개론", "loan_status": "CHECKED_OUT" }
    ]}
  ]
}
⚠ 이 목록은 등록 위치 기준(원래 꽂혀 있어야 할 책) 입니다. 스캔에서 실제로 보인 책이 아닙니다. 칸 화면에서 "등록 도서"와 "스캔 결과"를 구분해서 표시해 주세요.

3-3. 스캔 세션 목록 — GET /scan-sessions?shelf_id=A-03&limit=20&offset=0 [구현됨]
최신순입니다. shelf_id를 빼면 전체 세션을 반환합니다.

{
  "items": [
    {
      "id": "SCAN-20261030032958-e5ff26",
      "robot_id": "R001",
      "shelf_id": "A-03",
      "status": "COMPLETED",
      "started_at": "2026-10-30T03:29:58.373894Z",
      "finished_at": "2026-10-30T03:29:58.478725Z",
      "observation_count": 5
    }
  ],
  "total": 11, "limit": 20, "offset": 0
}
세션 1개는 서가 1개 전체를 대상으로 합니다. 칸 단위 세션은 없습니다.

3-4. 스캔 세션 상세 — GET /scan-sessions/{session_id} [구현됨]
목록의 항목 1개와 같은 형식입니다. 진행률과 집계는 들어 있지 않습니다(→ 6장).

3-5. 세션 결과 목록 — GET /verifications?scan_session_id=…&slot_id=…&latest_only=true&limit=100 [구현됨]
id 내림차순입니다.

slot_id: 칸 필터입니다. 관측된 결과는 관측 칸(observed_slot_id), 미관측 결과는 등록 칸(registered_slot_id) 기준으로 거릅니다.
latest_only=true: 대체된 결과(superseded_by가 있는 행)를 뺍니다. 화면에서는 항상 true를 권장합니다.
그 밖의 필터: identification_status, location_verdict, observation_status, workflow_status, book_copy_id, observation_id
