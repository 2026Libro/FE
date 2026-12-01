# AI 인식 결과 테스트 서버 연동 (2026-11-23)

## 실행

- npm.cmd run dev → http://localhost:5173/#recognition
- 데이터 소스에서 BE HTTP 연결 선택 → 백엔드 담당자에게 받은 테스트 서버 주소 입력 → 주소 적용
- F-01 또는 R-01, 칸, 세션을 선택한다. 샘플 모드도 유지된다.
- GET은 인증 헤더 없이 요청한다. 학교망 또는 같은 Wi-Fi에서 서버 접근이 필요하다.

## 데이터 연결

- GET /shelves의 배열로 서가 선택지를 구성하고, GET /shelves/{shelf_id}의 slots로 칸을 구성한다.
- GET /scan-sessions?shelf_id=…의 items를 사용한다. 세션은 서가 전체 기준이며 HTTP 모드에서 칸을 바꿔도 선택 세션을 유지한다.
- GET /scan-sessions/{session_id}/slots/{slot_id}/order-check의 images 각각을 표시한다. 이미지마다 독립된 좌표계가 있으며 books.observation_id가 목록·박스·상세의 연결 키다.
- GET /verifications?scan_session_id=…&slot_id=…&latest_only=true&limit=100의 observation_id로 연결한다. identification_status는 인식 상태, badge는 대표 판정으로 각각 원래 코드와 한글을 표시한다. order-check의 status로 인식 상태를 대신 판정하지 않는다. 판정이 없으면 미제공으로 표시한다.
- 박스 또는 목록 선택 시 GET /observations/{observation_id}로 title_text, call_number_text, detected_text, text_fragments, identification_confidence, match_method와 candidates를 조회한다. OCR이 null이면 그대로 미제공으로 표시하고 DB 제목으로 채우지 않는다. candidates의 score와 복본 ID를 별도로 표시한다.
- inferred=true는 목록과 상세에 ‘추정’으로 표시한다.
- bbox는 원본 좌상단 기준 xywh 픽셀 좌표를 백분율로 변환한다. 이미지별 박스를 해당 이미지에만 그리며 너비는 반응형으로 맞춘다. 명세 크기가 없는 경우 로딩된 이미지의 실제 크기를 사용한다. 명세 크기와 실제 크기가 다르거나 좌표가 범위를 벗어나면 박스를 숨긴다.
- 이미지 404, 이미지 URL 없음, 이미지 크기 null, bbox null은 JSON 목록·상세 조회와 분리한다. 이미지 실패 안내와 재시도를 제공한다.
- 결과 새로고침은 현재 세션·칸의 order-check, verifications와 선택 상세를 다시 GET한다. 스캔·재인식·수정 요청은 하지 않는다. 조회 조건이 바뀌면 이전 요청을 취소하고 이전 범위 데이터를 숨긴다. 서가·세션 목록 오류의 재시도는 조회 조건도 다시 읽는다.

## 검증 결과

아래는 2026-11-23 당시 실제 서버에서 recognitionApi를 실행한 기록이다. 결과 원본은 로컬 `outputs/recognition/live-verification.json`에 보관하며 공개 저장소에는 포함하지 않는다. 이번 저장소 이전에서 실제 서버 검증을 다시 수행한 것은 아니다.

|서가 / 세션 / 칸|관측 목록 / 상세|이미지|추정 / bbox null|반복 조회 / CORS|
|---|---|---|---|---|
|F-01 / SCAN-20261123052517-eacaec / F-01-01|11 / 11|1600×1000 SVG 2장, 200|0 / 0|통과|
|F-01 / SCAN-20261123052517-eacaec / F-01-02|8 / 8|1600×1000 SVG 1장, 200|0 / 0|통과|
|R-01 / SCAN-20261123053105-6eda84 / R-01-01|21 / 21|404, 크기 null|10 / 21|통과|

F-01 모든 박스의 원본 이미지 범위와 xywh 변환을 검사했다. F-01-02의 일부 OCR 및 R-01 첫 관측에는 구조화된 OCR 제목·청구기호가 null이고 원문 조각이 제공된다. 40개 관측 상세 모두 조회했고 R-01의 원문 조각은 총 102개였다. localhost:5173의 Origin에 대한 Access-Control-Allow-Origin을 확인했다.

브라우저 검증을 시도했으나 브라우저 연결 호스트가 없었고, Windows 제어 도구도 현재 URL을 신뢰성 있게 확인하지 못해 자동 제어를 중단했다. 실제 화면에서의 박스 클릭, 행 선택, 칸 전환, 새로고침 버튼, 리사이즈 시 육안 정렬, 이미지 404 안내 표시는 미검증이다. 위 결과는 실제 HTTP와 어댑터 검증이며 브라우저 조작 검증을 의미하지 않는다.

## 재실행

- npm.cmd run build
- npm.cmd run lint
- node --experimental-strip-types --test tests/*.test.mjs
- `$env:RECOGNITION_API_URL = '백엔드 담당자에게 받은 테스트 서버 주소'` (PowerShell)
- node --experimental-strip-types scripts/verify-recognition-server.mjs (학교망 필요)

tests/fixtures/recognition에는 테스트 서버의 F-01 두 칸, R-01 한 칸의 실제 조회 JSON을 저장했다. 회귀 테스트는 다중 이미지, observation_id 연결, 상태·판정 분리, 좌표 변환, OCR/DB 분리, null 이미지 정보, 21권 목록, 추정, 원문 조각, 신뢰도 0, 응답 범위 불일치, 중복 ID, 잘못된 신뢰도 및 HTTP 반복 조회를 확인한다.

현재 세션 목록은 서버 기본 페이지(20개), 판정 목록은 최대 100개를 읽는다. 이번 테스트 데이터는 각각 범위 내에 있다. 더 많은 이력이 쌓이는 경우 페이지 탐색 확장이 필요하다.
