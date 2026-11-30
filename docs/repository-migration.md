# FE 저장소 이전 기록

## 범위

- 원본: https://github.com/2026Libro/libro2026 의 `fe` 브랜치 `frontend/`
- 대상: https://github.com/2026Libro/FE 의 저장소 루트
- 이전 Issue: https://github.com/2026Libro/FE/issues/1
- 작업 브랜치: `chore/#1-migrate-frontend`
- PR 대상: `develop`

기존 원격의 `frontend/`에는 초기 README만 있고 실제 관리자 화면은 로컬 미커밋 파일이었다.
현재 로컬 코드와 Git 메타데이터를 먼저 ZIP으로 백업했으며 압축 CRC 검사를 통과했다.
의존성 `node_modules/`와 빌드 `dist/`는 재생성 가능하므로 백업에서 제외했다.

## 이력 보존

원본 FE 기준 커밋: `3b29eadb3c452a5a997596ef49170fee8d3b17a4`.
`git subtree split --prefix=frontend legacy/fe`로 프론트 경로만 추출한 기준 커밋:
`fbd62729950be1d15ae4b7fade2e54b9484c0eb1`.

작성자·작성 시각·커밋 메시지를 유지하고 경로를 저장소 루트로 옮겼으므로 커밋 해시는 변경되었다.
다른 파트 코드는 새 FE 저장소에 포함하지 않는다.
원본 `main`·`fe`·`ai`·`hw`의 전체 커밋 그래프는 로컬
`.migration-backups/legacy-before-FE.bundle`에 보관했으며 `git bundle verify`를 통과했다.
기존 원격도 로컬에서 `legacy`라는 이름으로 보존하고 새 FE 원격은 `origin`으로 설정했다.
백업 ZIP과 bundle은 공개 저장소에 업로드하지 않는다.

신규 FE 저장소가 비어 있었으므로 `main`과 `develop`은 추출한 기존 FE 기준 이력으로 최초 생성한다.
새 관리자 화면 코드는 `chore/#1-migrate-frontend`에서만 커밋하고 `develop` 대상 PR로 검토한다.
이번 이전에 PR 자동 병합, 기존 저장소 삭제 및 작업 브랜치 삭제는 포함하지 않는다.
작업 브랜치는 리뷰와 병합이 완료된 후 삭제한다.

## 공개 업로드 준비

- `.env`·인증서·키, 가상환경, 의존성·빌드, 로컬 복제본·백업·검증 출력 제외
- UI의 내부 서버 기본 주소 제거: HTTP 모드에서 제공받은 BE 주소를 직접 입력
- 서버 검증 스크립트는 `RECOGNITION_API_URL`을 필수로 사용
- HTTP 단위 테스트의 주소는 실제 내부 IP 대신 예약된 `.test` 도메인 사용
- 기존 검증 스크립트의 구문 오류 수정 및 출력 디렉터리 자동 생성
- 기존 공통 Issue·PR 항목 유지, PR 대상 브랜치 안내를 `develop`으로 변경
- 공통 `.github` 저장소가 아직 비어 있어 FE에 템플릿을 보존

## 검증 범위

이전 시 린트·프로덕션 빌드·기존 자동 테스트와 서버 검증 스크립트의 구문 검사를 수행한다.
명령 및 실제 최종 결과는 이전 PR에 기록한다.
실제 BE·AI OCR 요청/결과 루프와 로봇 통합, 브라우저 조작은 이번 이전에서 검증하지 않는다.
기존 2026-11-23 서버 검증 문서는 당시 기록으로 유지하며 재검증 완료를 의미하지 않는다.
