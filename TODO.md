# THE LAST CHOICE — TODO

## 완료
- [x] 이상 판정 루프 구현
  - [x] DAY 2~9 침대 보고(이상 없음/이상 있음), 하루 하나·보고 전 잠들기 차단, `anomalyReports` 선택 필드 저장·정규화·기존 v4 호환
  - [x] 일별 이상 일정 고정: DAY 2 거울 · DAY 3 복도 그림자 · DAY 5 물건 이동 · DAY 6 거짓 문 · DAY 8 기록실 존재(안전지대 균열), DAY 1·4·7·9·10은 새로운 물리적 이상 없음
  - [x] 첫 조사 오멘을 DAY 3로 게이트하고 주변음·조명 깜빡임·복도 블랙아웃·방 복귀 변화는 기준 상태/정상 규칙으로 정리
  - [x] `getDailyRoomEvent`의 DAY 1·4·7·9와 일반 조사 문구를 기준 상태 관찰로 정리
  - [x] 기록실 본실 안전지대(`src/safe-zone.ts`): DAY 1~7 주변 공포 이벤트·시계 째깍임·복도 블랙아웃 시작 차단, DAY 8 균열, DAY 9 이후 보호 없음, 정비실 제외
  - [x] 놓친 이상 다음 날 잔상: 거울 형체, 더 가까운 복도 그림자, 더 어긋난 물건, 거짓 문, 기록실 존재·물건 이동·조명 어두움
  - [x] 오경보 시 물리적 이상 없이 주변 불안정(ambient omen 간격)만 소폭 증가
  - [x] 방 상태 레이어 순서 `daily → choice → return → anomaly aftermath` 적용 및 멱등성 테스트
  - [x] 노트북에 DAY 1 기준 상태·정상 규칙과 날짜별 보고 기록 표시(정답 여부 미노출)
  - [x] 단위 테스트 및 브라우저 E2E(`tests/browser-anomaly.spec.mjs`) 추가, `.github/workflows/deploy.yml`에 E2E 단계 추가
- [x] DAY 10 최종 대화 중 새로고침해도 대화 진행 상태 복구
- [x] 기존 v4 저장 데이터 호환성 유지
- [x] DAY 1~10 전체 진행 및 엔딩 저장 E2E 검증
- [x] 복도 조명이 꺼지는 연출의 재시작 버그 수정: 플레이어가 출구를 등진 상태에서 매 프레임 점멸 타이머가 초기화되던 문제 해결
- [x] 복도 블랙아웃 시작 조건을 순수 함수로 분리하고 경계값 테스트 추가
- [x] 블랙아웃 판정용 Three.js Vector3를 프레임마다 생성하지 않고 재사용
- [x] 상호작용 대상 레이캐스트 갱신을 초당 최대 30회로 제한
- [x] 임무 HUD 갱신을 250ms 간격으로 분리해 불필요한 프레임별 DOM 갱신 감소

## 다음 작업 — 우선순위
1. [ ] 저사양 PC(Iris Xe / RAM 8GB)에서 그림자·렌더링 부하 측정 및 품질 옵션별 실제 FPS 확인
   - [x] `?perf=1`로 10초 단위 FPS·프레임 간격·CPU 업데이트/렌더 제출 시간·드로우콜·삼각형 수를 확인하는 선택적 진단 기능 추가
   - [ ] 실제 GPU 시간과 Iris Xe / RAM 8GB PC의 품질 옵션별 수치 기록
   - [ ] 변경 전후 GPU/CPU 프레임 시간과 평균 FPS 기록
2. [x] 주요 공포 이벤트(복도 그림자·거짓 문·거울·기록실 존재)의 발동 조건과 상호 쿨다운 통합 테스트 보강
   - [x] 실제 main 루프에서 각 주요 이벤트가 공통 타임스탬프를 갱신하는지 확인
   - [x] 거울 이벤트 시작 후 다른 주요 이벤트가 20초 경계 직전까지 차단되고 경계에서 다시 허용되는지 검증
3. [x] 오디오 컨텍스트 중단/복귀, 탭 비활성화 후 재진입, 효과음 동시 재생 시나리오 검증
   - [x] 중단된 AudioContext를 사용자 입력 후 재개하고 두 번째 컨텍스트를 만들지 않는 테스트
   - [x] 겹치는 효과음이 독립 노드를 사용하고 재생 종료 시 모든 노드를 정리하는 테스트
   - [x] 창 포커스 상실·탭 숨김 시 눌린 이동 키를 해제하고 일시정지를 중복 실행하지 않는 입력 복구 테스트
   - [x] 탭 복귀 후 계속하기 버튼 클릭 시 일시정지 상태에서도 기존 AudioContext를 즉시 재개하도록 수정
   - [x] 실제 브라우저 E2E에서 탭 비활성화·복귀 후 계속하기 버튼·포인터/키보드 입력에 따른 오디오 재개와 중복 컨텍스트 미생성 확인
4. [x] 상호작용 대상 갱신 주기(30Hz)에서 빠른 마우스 회전·짧은 상호작용 입력 누락 여부 실제 플레이 확인
   - [x] E 입력 시 30Hz 캐시 대신 최신 카메라 방향으로 즉시 레이캐스트
   - [x] E 입력 직전 타깃 재조회 순서 테스트 추가
   - [x] 빠른 회전 직후 E 입력 시 카메라 월드 행렬을 먼저 갱신해 이전 프레임 시점으로 대상을 놓치던 버그 수정
   - [x] 실제 브라우저 E2E에서 빠른 회전·짧은 E 입력 6회 반복 검증

- [x] CI 오류 수정 및 재검증: 오디오 테스트 더블에 필터 Q 파라미터 반영, 효과음 재생 종료 시 오디오 노드 정리, `updateTarget` 호출에 올바른 타임스탬프 전달

## 검증 원칙
- [x] `npm test` — 로컬 256개 테스트 통과
- [x] `npm run build` — TypeScript 검사 및 Vite 프로덕션 빌드 통과
- [x] `npm run build:e2e` — E2E 빌드 통과
- [x] `node tests/browser-persistence.spec.mjs` — 브라우저 저장·진행 E2E 통과
- [x] `node tests/browser-truth-ending.spec.mjs` — 문 퍼즐 → help 선택 → 진실 엔딩 E2E 통과
- [x] `node tests/browser-escape-ending.spec.mjs` — 문 퍼즐 → leave 선택 → 탈출 엔딩 E2E 통과
- [x] `node tests/browser-recovery.spec.mjs` — 탭 복구·오디오 재개·빠른 회전 E 입력 E2E 통과(로컬 headless 저프레임 웨이포인트 타임아웃 1회 후 재실행 통과)
- [x] `node tests/browser-anomaly.spec.mjs` — 보고 필수화·새로고침 선택 복구·놓친 거울 잔상·노트북 기록·DAY 3 일정·기록실 안전지대 E2E 통과
- [x] Three.js 타깃 갱신과 Web Audio 노드 정리 관련 회귀 테스트 통과
- [x] GitHub Actions 성공과 실제 사용자 PC 플레이 테스트를 구분
- [x] GitHub Actions `973e413` 실행(`51630695512`) 성공: `npm test` 256개, build, build:e2e, 브라우저 E2E 5종(persistence·truth-ending·escape-ending·recovery·anomaly), GitHub Pages 배포 완료
- [ ] 실제 사용자 PC 플레이 테스트
- [ ] 실제 사용자 PC에서 그래픽 품질별 성능 및 장시간 플레이 확인

## 개발 기준
- 기능 수보다 기존 기능의 완성도를 우선한다.
- 편의 기능이 공포 분위기와 몰입을 해치면 추가하지 않는다.
- 코드 수정 사실과 실제 정상 작동 검증을 구분한다.
- 테스트는 실제 플레이어 상태를 재현해야 하며, 테스트용 상태 강제 주입으로 버그를 가리지 않는다.

## GitHub 문서 동기화 규칙
- 작업을 시작하기 전에 이 파일과 저장소의 현재 상태를 확인한다.
- 개발 작업이 끝날 때마다 완료·미완료 항목, 새로 발견한 문제, 다음 우선순위를 이 파일에 반영한다.
- 문서 변경은 GitHub `main` 브랜치에 직접 커밋한다. 기존 내용을 확인하지 않고 파일 전체를 덮어쓰지 않는다.
- 코드 변경과 문서 변경을 같은 작업 결과로 기록하되, 테스트하지 않은 항목은 완료로 체크하지 않는다.
- 작업 보고에는 커밋 SHA, 수정 파일, 테스트 결과, 배포 상태를 포함한다.
- GitHub 반영이 실패하면 성공했다고 말하지 않고 실패 원인과 미반영 내용을 보고한다.

## 최근 작업 결과
- [x] 이상 판정 스케줄·보고 정규화·놓침 잔상·오경보 계산 모듈(`src/anomaly.ts`)과 안전지대 모듈(`src/safe-zone.ts`) 추가
- [x] 일별 이상 일정에 맞춰 거울(DAY 2)·복도 그림자(DAY 3)·물건 이동(DAY 5)·거짓 문(DAY 6)·기록실 존재(DAY 8) 게이트 고정
- [x] 기록실 안전지대 보호 중 ambient omen·clock tick·복도 블랙아웃 시작 차단, DAY 8 기록실 존재만 허용
- [x] 놓친 이상 잔상과 오경보 주변 불안정을 저장 상태에서 멱등하게 재계산해 새로고침 후에도 유지
- [x] 노트북 기준 상태·정상 규칙·날짜별 보고 기록 표시 및 정답 비노출
- [x] 기존 DAY 조건 테스트를 새 일정에 맞게 갱신하고 이상/안전지대/잔상/기록 단위 테스트 추가
- [x] 브라우저 E2E(`tests/browser-anomaly.spec.mjs`) 추가 및 CI 워크플로에 연결
- [x] 로컬 검증: 256/256 단위 테스트, build, build:e2e, 브라우저 E2E 5종 통과
- [x] GitHub Actions 실행 `51630695512` 성공: build·E2E 5종·deploy 모두 통과
- [x] 주요 공포 이벤트의 공유 쿨다운 통합 테스트 완료
- [x] 창 포커스 상실 및 탭 숨김/복귀 시 입력 상태 복구 회귀 테스트 추가
- [x] 오디오 테스트 더블의 Web Audio 필터 `Q` 파라미터 누락 수정
- [x] 효과음 재생 종료 시 발진기·게인·패너 노드 정리 보장
- [x] E2E 테스트 훅은 `performance.now()`와 강제 갱신으로 타깃을 즉시 재조회
- [x] 빠른 회전 직후 E 입력 시 최신 카메라 월드 행렬을 먼저 갱신하도록 수정
- [x] 탭 복귀 후 계속하기 버튼 클릭 시 기존 AudioContext를 즉시 재개하도록 수정
- [x] 오디오·입력 복구 및 빠른 회전 E 입력 반복 브라우저 E2E(`tests/browser-recovery.spec.mjs`) 추가
- [x] 게임 루프는 requestAnimationFrame의 `time`을 타깃 갱신 함수에 전달
- [x] 문 퍼즐부터 help 선택과 진실 엔딩까지 검증하는 브라우저 E2E 추가
- [x] 문 퍼즐부터 leave 선택과 탈출 엔딩까지 검증하는 브라우저 E2E 추가
- [x] 서버 기동·DAY 1~10 진행·최종 문 흐름을 `tests/helpers/browser-e2e.mjs` 공통 헬퍼로 정리
- [x] CI 결과: 256/256 테스트, 프로덕션 빌드, E2E 빌드, 브라우저 E2E 5종(persistence·truth-ending·escape-ending·recovery·anomaly) 통과
- [x] GitHub Pages 배포 작업 성공

## 자동 교체 워크플로
- [x] `.github/workflows/sync-todo.yml` 추가
- [x] GitHub Actions에서 전달된 Markdown 본문으로 루트 `TODO.md` 전체 교체
- [x] 교체된 내용이 달라졌을 때만 봇 계정으로 `main`에 자동 커밋
- [x] GitHub Actions 수동 실행(`workflow_dispatch`) 지원
- [x] 외부 자동화가 `repository_dispatch`의 `todo_content`로 교체 요청하는 방식 지원
- [ ] GitHub Actions에서 실제 실행해 교체·커밋 성공 여부 확인

### 자동 실행 방법
- GitHub 저장소의 Actions 탭에서 **Sync TODO.md**를 선택하고 **Run workflow**를 누른다.
- `todo_content` 입력란에 새 `TODO.md` 전체 내용을 넣으면 실행 후 `main`의 기존 파일을 교체한다.
- 외부 자동화는 인증된 GitHub API로 `repository_dispatch` 이벤트 `sync-todo`를 보내고 `client_payload.todo_content`에 전체 Markdown을 전달할 수 있다.
- 빈 내용은 안전을 위해 거부하며, 내용이 기존 파일과 같으면 불필요한 커밋을 만들지 않는다.
