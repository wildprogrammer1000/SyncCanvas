# P2 · 인증과 보드 격리

[기획서](01-phase-plan.md) · [스키마](../apps/api/prisma/schema.prisma) · [REST](../apps/api/src/main.ts) · [권한 판정](../apps/api/src/access.ts) · [협업 연결](../apps/api/src/collaboration.ts)

## ERD

~~~mermaid
erDiagram
  User ||--o{ Session : authenticates
  User ||--o{ Membership : joins
  Workspace ||--|{ Membership : includes
  Workspace ||--o{ Folder : contains
  Workspace o|--o{ Board : owns
  Folder o|--o{ Board : groups
  Board ||--o{ Invite : issues
  User ||--o{ BoardGrant : receives
  Board ||--o{ BoardGrant : allows
  Invite ||--o{ BoardGrant : authorizes
~~~

가입할 때 개인 워크스페이스와 OWNER 멤버십을 함께 생성한다. 초대 수락은 워크스페이스 가입이 아니다. BoardGrant는 계정과 초대 조합으로 유일하며, 초대와 보드의 복합 외래 키로 다른 보드에 잘못 연결되는 것을 막는다. 폴더와 보드도 같은 워크스페이스에 속해야 한다. 기존 demo와 test-*는 workspaceId가 없으며 개인 목록에서 제외한다.

## 역할과 수명

| 기능 | 소유자 | 편집자 | 열람자 | 미초대 |
|---|---|---|---|---|
| 워크스페이스 및 폴더 목록 | 가능 | 불가 | 불가 | 불가 |
| 해당 보드 구독·선택·화면 이동 | 가능 | 가능 | 가능 | 불가 |
| 객체 편집 | 가능 | 가능 | 불가 | 불가 |
| 이름·폴더 변경, 보관·복원·영구 삭제 | 가능 | 불가 | 불가 | 불가 |
| 초대 목록·발급·회수 | 가능 | 불가 | 불가 | 불가 |

초대는 여러 계정이 수락할 수 있다. 유효 기간은 **수락 기한이자 접근 기한**이다. 같은 계정이 여러 링크를 수락했다면 유효한 링크 중 높은 역할을 쓴다. 링크 하나를 회수해도 다른 유효한 권한은 유지된다. 역할이 바뀌면 기존 연결을 닫고 재입장 시 역할을 다시 판정한다. 보관 중에는 소유자도 실시간 문서를 열 수 없고 복원하면 유효한 링크는 다시 동작한다.

## API

기본 주소 http://127.0.0.1:4100. JSON 요청이며 가입·로그인·상태 확인을 제외하고 Authorization: Bearer 세션토큰을 사용한다. 세션은 7일간 유효하며 브라우저 탭의 sessionStorage에 둔다. 비밀번호는 계정별 salt와 scrypt로, 세션 및 초대 토큰은 무작위 32바이트를 발급한 뒤 SHA-256 해시만 DB에 저장한다.

| 요청 | 입력과 결과 |
|---|---|
| POST /username/check | username → available. 대소문자를 구분하지 않으며 최종 가입 시 DB 고유 제약으로 다시 확인 |
| POST /register, /login | username, password(8~128자) → token |
| POST /logout | 현재 세션 폐기 및 연결 재검사 |
| GET /me | username, spaces(소유한 폴더·보드 포함), shared(공유받은 보드 요약) |
| POST /workspaces | name → 워크스페이스 |
| POST /workspaces/:id/folders | name → 폴더 |
| POST /workspaces/:id/boards | name, 선택적 folderId → 빈 보드 |
| GET /boards/:id | 보드 정보와 유효 role. 초대 계정에는 폴더·워크스페이스 ID 미제공 |
| PATCH /boards/:id | name, folderId(null이면 폴더 해제), archived 중 변경할 필드 |
| DELETE /boards/:id | 소유자·관리자만 일반 또는 보관 보드 영구 삭제 → id. 접근 불가 또는 이미 삭제된 보드는 404 |
| POST /boards/:id/invites | role(EDITOR 또는 VIEWER), minutes(1~43200) → id, expiresAt, token |
| GET /boards/:id/invites | 역할, 만료·회수 일시, 수락 계정 수. 토큰 원문 미제공 |
| DELETE /boards/:id/invites/:link | 해당 보드 초대 회수 및 연결 재검사 |
| POST /accept | token → 로그인 계정에 권한을 부여하고 보드 정보 반환 |

초대 URL은 /?join=1#invite=토큰 형식이다. 프래그먼트는 웹 서버 요청에 포함되지 않는다. 수락 시 POST 본문으로 전송하고 주소를 보드 URL로 교체한다. 잘못된 입력은 400, 세션 오류는 401, 비공개 리소스에 대한 권한 없음과 존재하지 않음은 모두 404, 아이디 중복은 409다.

## 협업 연결

ws://127.0.0.1:4101 Hocuspocus 문서명은 보드 ID, 인증 토큰은 REST와 동일한 세션 원문이다. 인증 시 권한을 판정하고 열람자는 서버의 readOnly로 설정한다. 메시지 처리 전 재검사하고 회수·보관·로그아웃 시 해당 연결을 재검사한다. 메시지가 없는 연결도 1초 간격으로 만료를 검사한다. 권한 변경 시 access-changed 알림 후 문서 연결을 닫으며, 재접속도 새 권한으로 판정한다. 로컬 단일 서버용이며 다중 서버의 권한 전파와 대규모 접속 최적화는 후속 과제다.

## 회귀 검증

- [세 계정 브라우저 테스트](../tests/accounts.test.ts): 가입, 다른 워크스페이스 쓰기 거절, 폴더·보드 생성, 공유 목록 격리, 실시간 변경 수신, 회수 직후 차단, 재수락 거절, 이름 변경, 보관·복원 및 재로그인.
- [협업 프로토콜 테스트](../apps/web/tests/permissions.test.ts): 미초대 연결 거절, 열람자 변경이 다른 복제본에 반영되지 않음, 회수 후 재연결 거절, 로그아웃 및 실제 1분 만료 후 유휴 연결 종료.
- [기존 데모 테스트](../tests/service.test.ts): 별도 공개 데모에서 P1 입력과 전송 실패 체험 유지.
