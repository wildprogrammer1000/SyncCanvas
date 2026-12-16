# P4 · 공동 편집 MVP

[90초 시연](p4-demo.mp4) · [기획서](01-phase-plan.md) · [객체와 입력](04-phase3.md)

영상은 실제 두 Chrome 세션의 같은 보드다. 왼쪽은 소유자, 오른쪽은 초대된 편집자다. 00:13 한글 입력과 커서, 00:22 이동 후 상대의 설명을 유지하는 실행 취소, 00:42 이동과 색상 변경, 00:56 독립 확대, 01:15 새로고침과 전체 보기를 확인할 수 있다.

## 동시 편집 시퀀스

~~~mermaid
sequenceDiagram
  participant A as 소유자
  participant S as 협업 서버
  participant B as 편집자
  participant DB as PostgreSQL
  A->>S: 선택 ID와 커서 좌표 (Awareness)
  S-->>B: 편집자 화면 배율로 위치 표시
  Note over A: 드래그 시작 위치 보관, 로컬 미리보기
  B->>S: color 변경
  S->>A: color 반영
  A->>S: 드래그 종료, x와 y만 변경
  S->>B: x와 y 반영
  A->>S: 개인 실행 취소 (x와 y 복구)
  S->>B: 상대의 color 유지
  S->>DB: Yjs 상태 기록
  alt 기록 성공
    DB-->>S: 커밋 확인
    S-->>A: 저장 시점의 스냅샷
    S-->>B: 저장 시점의 스냅샷
  else 기록 실패
    S-->>A: 저장 실패, 편집자 재시도 가능
    S-->>B: 저장 실패
  end
~~~

## 데이터와 상태

- [접속 정보](../apps/web/src/app/presence.ts): Awareness의 이름, 월드 좌표, 선택 ID를 사용한다. 표시명은 로그인 아이디 또는 임시 게스트 이름이며 권한 판정에 쓰지 않는다. 같은 계정의 여러 탭은 별도 참여자로 표시한다. 커서는 최대 초당 25회 전송하고 65ms 동안 보간한다. 캔버스 이탈·창 비활성화 또는 8초 정지 시 커서를 숨긴다. 접속 정보는 보드 DB와 실행 이력에 포함되지 않는다.
- [객체 저장소](../apps/web/src/app/objects.ts): 제스처 시작과 끝을 비교해 바뀐 필드만 한 트랜잭션으로 기록한다. 다른 속성은 모두 보존하고 동일 속성은 Yjs 병합 결과를 따른다. 삭제된 키에는 이동을 적용하지 않는다.
- [실행 이력](../apps/web/src/app/history.ts): 현재 탭의 로컬 편집만 추적한다. Ctrl/Cmd + Z로 취소, Ctrl/Cmd + Shift + Z 또는 Ctrl/Cmd + Y로 다시 실행한다. 텍스트 입력 중에는 브라우저 자체 이력을 사용한다. 재입장 시 이력은 초기화된다.
- [저장 확인](../apps/api/src/collaboration.ts): 실시간 연결과 네트워크 동기화는 DB 저장과 별개다. 서버는 기록할 바이너리와 같은 시점의 Yjs 스냅샷을 캡처하고 DB 쓰기 성공 후에만 확인을 보낸다. 클라이언트는 변경 시계와 삭제 집합이 모두 현재 문서와 일치해야 저장 완료를 표시한다. 연결이 끊기면 확인 표시를 지운다. 재접속 시 마지막 확인을 요청한다.
- DB 기록 실패 시 창을 유지하고 **다시 저장**을 누른다. 기존 편집 규칙 메뉴의 실패 체험은 서버로 보내기 전의 모의 상황으로 별개다. 오프라인 영속화는 P6 범위다.

## 재현

개발 서버를 실행하고 루트에서 `pnpm test`를 실행한다.

| 검증 | 자동 테스트 |
|---|---|
| 별도 브라우저 세션에서 배율이 다른 커서, 선택 테두리, 동시 이동·색상, 각자의 실행 취소, 삭제 중 이동, 퇴장 | [collaboration.test.ts](../tests/collaboration.test.ts) |
| 독립 문서의 정규화된 객체 목록 일치, 같은 속성 충돌, 삭제 후 늦은 이동, 삭제 전 확인 거절 | [conflict.test.ts](../apps/web/tests/conflict.test.ts) |
| 격리 서버의 첫 DB 쓰기 실패 주입, 재시도 성공 직후 프로세스 강제 종료, 새 서버에서 객체 복원 | [persistence.test.ts](../apps/web/tests/persistence.test.ts) |
| 열람자 쓰기 차단과 권한 회수·만료 | [permissions.test.ts](../apps/web/tests/permissions.test.ts) |
