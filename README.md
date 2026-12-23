# <img src="apps/web/src/app/icon.png" width="36" alt=""> SyncCanvas

팀이 같은 보드에서 도형과 텍스트를 함께 편집하고, 객체에 댓글을 남기고, 이전 버전으로 돌아갈 수 있는 **실시간 협업 화이트보드**입니다.

[서비스](https://synccanvas.seungjuh.com) · **[회원가입 없이 체험](https://synccanvas.seungjuh.com/?demo=1)** · [협업 영상](portfolio/p8-demo.mp4) · [기술 문서](https://synccanvas.seungjuh.com/docs)

![Next.js 16](https://img.shields.io/badge/Next.js-16-171717?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![NestJS 11](https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs)
![Yjs](https://img.shields.io/badge/Yjs-CRDT-6554E8)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)

![두 사용자가 회고 보드에서 작업하는 모습. 상대방이 원을 추가하고 이동한 뒤 색을 바꾸면 내 화면에도 반영됩니다.](portfolio/screens/collaboration.gif)

**직접 확인하기** · **소유자로 시작 → 데모 보드 → 공유**에서 복사한 링크를 다른 브라우저에서 열고 한쪽에서 도형을 움직여 보세요. 링크를 가진 누구나 편집할 수 있으며, 체험 보드는 최대 2시간 후 삭제됩니다.

[주요 화면](#주요-화면) · [기술 스택](#기술-스택) · [화면 흐름](#화면-흐름) · [아키텍처](#아키텍처) · [ERD](#데이터베이스-구조) · [설계 결정](#설계-결정) · [성능 측정](#성능-측정) · [로컬 실행](#로컬-실행)

## 주요 화면

| 워크스페이스 · 폴더별 보드 관리 | 편집기 · 팀원의 커서와 선택 영역 |
|:---:|:---:|
| ![대시보드](portfolio/screens/dashboard.png) | ![회고 보드 편집](portfolio/screens/editor.png) |
| **멤버 관리 · 역할과 잔여 시트** | **버전 기록 · 저장 시점 미리보기** |
| ![멤버 관리](portfolio/screens/members.png) | ![버전 기록](portfolio/screens/versions.png) |

[요금제 화면](portfolio/screens/pricing.png) · [모바일 기능 소개](portfolio/screens/mobile.png) · [사용 가이드](https://synccanvas.seungjuh.com/guide)

## 기술 스택

| 영역 | 기술 | 역할 |
|---|---|---|
| 웹 | Next.js 16, React 19, TypeScript, Tailwind CSS 4 | 대시보드와 편집 UI |
| 편집기 | Canvas 2D, Yjs, IndexedDB | 객체 렌더링, 문서 병합, 오프라인 작업 |
| 서버 | NestJS 11, Hocuspocus, WebSocket | 계정·권한 API와 실시간 동기화 |
| 데이터 | Prisma 6, PostgreSQL, Redis | 계정·보드 영구 저장과 체험 보드 임시 저장 |
| 운영 | AWS Lightsail, S3, CloudFront, Nginx, Docker Compose | 서비스 배포, 이미지 보관·조회, HTTPS/WSS |
| 개발·검증 | pnpm Workspace, Vitest, Playwright, GitHub Actions | 모노레포 관리, 브라우저 테스트, CI/CD |

## 핵심 기능

- **편집** — 도형·이미지·서식 있는 텍스트를 프레임으로 묶고 행·열·격자로 자동 배치합니다.
- **협업** — 팀원의 커서와 선택 영역을 보며 동시에 편집하고, 다른 사람의 변경은 남긴 채 내 작업만 취소합니다.
- **리뷰** — 객체에 댓글과 멘션을 남기고 결과물을 PNG 또는 SVG로 내보냅니다.
- **복구** — 연결이 끊겨도 작업을 이어가고, 저장한 버전을 미리 본 뒤 복원합니다.
- **접근 관리** — 워크스페이스 역할과 개별 보드 공유 권한을 구분합니다. 모의 결제로 요금제와 편집 시트 한도를 변경하며 실제 청구는 없습니다.

## 화면 흐름

```mermaid
flowchart TD
    Home[홈] --> Auth[회원가입 또는 로그인] --> Dash[대시보드]
    Home --> Demo[비회원 체험] --> Editor[캔버스 편집기]
    Dash --> Boards[보드 생성 또는 열기] --> Editor
    Dash --> Team[멤버 초대와 역할 관리]
    Dash --> Plan[요금제 선택] --> Checkout[모의 결제]
    Editor --> Review[공동 편집과 댓글]
    Editor --> Export[PNG · SVG 내보내기]
    Editor --> Manage[공유 설정과 버전 기록]
```

체험 보드는 임시 문서입니다. 일반 보드의 공유 설정 변경과 버전 복원은 소유자·관리자만 할 수 있습니다.

## 아키텍처

```mermaid
flowchart TD
    Web[Next.js · Canvas] <-->|문서 변경| Doc[Yjs]
    Doc <--> Local[(IndexedDB)]
    Web <-->|HTTPS · 계정과 권한| API[NestJS API]
    Doc <-->|WSS · 편집과 커서| Sync[Hocuspocus]
    API --> ORM[Prisma]
    Sync --> ORM
    ORM --> DB[(PostgreSQL)]
    Sync --> Trial[(Redis · 체험 보드)]
    API --> Trial
    API --> Assets[S3 · CloudFront]
```

일반 보드는 API에서 접근 권한을 확인하고 WebSocket으로 편집 내용을 주고받습니다. 이미지는 문서에 원본을 넣지 않고, [이미지 API](apps/api/src/assets.ts)가 보드 권한을 확인한 뒤 제공합니다.

## 데이터베이스 구조

```mermaid
erDiagram
    User ||--o{ Membership : joins
    Workspace ||--o{ Membership : includes
    Workspace ||--o{ WorkspaceInvite : invites
    Workspace ||--o{ Folder : contains
    Workspace |o--o{ Board : owns
    Folder |o--o{ Board : organizes
    Board ||--o{ BoardVersion : snapshots
    Board ||--o{ BoardAsset : references
    Board ||--o| BoardShare : configures
    BoardShare ||--o{ ShareRecipient : permits
    User ||--o{ ShareRecipient : receives
```

- **소속과 공유** — `Membership`은 팀 안에서의 역할을, `ShareRecipient`는 특정 보드를 공유받은 계정의 권한을 나타냅니다.
- **문서와 이력** — 도형과 댓글은 별도 테이블이 아니라 Yjs 문서 안에 있습니다. 현재 문서는 `Board.state`에 바이너리로 저장하고, 과거 시점은 `BoardVersion`으로 관리합니다.

핵심 관계만 표시했습니다. 세션, 초대 발신자·수신자, 기존 기간제 초대와 권한까지 포함한 [전체 Prisma 스키마](apps/api/prisma/schema.prisma)를 확인할 수 있습니다.

## 설계 결정

| 문제 | 구현 방식 | 검증 근거 |
|---|---|---|
| 한 사람이 도형을 옮기는 동안 다른 사람이 색을 바꾸면? | [객체 속성](apps/web/src/app/objects.ts)을 Yjs 맵에 나눠 기록하고 [개인별 이력](apps/web/src/app/history.ts)으로 내 이동만 취소합니다. | [두 브라우저 동시 편집 테스트](tests/collaboration.test.ts) |
| 오프라인인 사이 관리자가 과거 버전을 복원하면? | 복원할 때 문서 세대 번호를 바꿉니다. [재접속 시 권한과 세대](apps/api/src/collaboration.ts)를 확인해 예전 변경이 복원본에 섞이지 않도록 합니다. | [오프라인·복원 테스트](tests/phase6.test.ts) |
| 여러 편집자가 초대를 한꺼번에 수락하면? | [팀 초대](apps/api/src/team.ts)를 보낼 때부터 편집 시트를 예약합니다. 열람자와 보드 게스트는 시트를 차지하지 않습니다. | [시트 정책과 검증](portfolio/06-phase4-5.md) |

## 성능 측정

1만 개 객체가 있는 보드에서 화면 밖의 객체를 그리지 않도록 바꿔 **프레임당 그리기 호출을 94.8% 줄였습니다.**

| 측정 항목 | 전체 그리기 | 화면 밖 제외 |
|---|---:|---:|
| 프레임당 그리기 호출 중앙값 | 10,000회 | 523회 |
| 합성 입력 → 그리기 명령 완료 p95 | 4.1ms | 1.4ms |
| 프레임 간격 p95 | 17.4ms | 17.7ms |

시간은 5회 실험에서 구한 회차별 p95의 중앙값입니다. 프레임 간격은 비슷했고, 개선된 부분은 입력 후 그리기 명령을 마치기까지 걸리는 시간입니다.

[실험 조건과 결과](portfolio/09-phase7.md) · [회차별 측정값](portfolio/p7/summary.json) · [벤치마크 코드](apps/web/bench/)

## 프로젝트 구조

| 경로 | 내용 |
|---|---|
| [apps/web/src/app](apps/web/src/app/) | 화면, 캔버스 엔진, 협업 클라이언트 |
| [apps/api/src](apps/api/src/) · [prisma](apps/api/prisma/) | API, 동기화 서버, 데이터 모델과 마이그레이션 |
| [tests](tests/) | 계정·편집·협업·복원 시나리오 |
| [deploy](deploy/) · [workflows](.github/workflows/) | Nginx 설정, 배포·복귀 스크립트, CI/CD |

## 로컬 실행

Node.js 22.18 이상, pnpm 11.15.1, Docker Compose가 필요합니다. 새 환경에서 저장소 루트 기준으로 실행하세요.

```sh
cp -n apps/api/.env.example apps/api/.env
pnpm install --frozen-lockfile
pnpm infra:up
pnpm db:generate
pnpm db:migrate
pnpm dev
```

[로컬 웹](http://127.0.0.1:3100) · [API 상태](http://127.0.0.1:4100/health) · [기존 DB 이전 및 이미지 저장소 설정](GUIDE.md#로컬-개발)

<details>
<summary>검증 및 종료 명령</summary>

- 타입 검사와 프로덕션 빌드: `pnpm typecheck` · `pnpm build`
- 통합 테스트: 개발 서버 실행 중 별도 터미널에서 `pnpm test` (Chrome 필요, 로컬 DB에 테스트 데이터 생성)
- 성능 측정: `pnpm bench:p7`
- 종료: 개발 서버에서 Ctrl+C 후 `pnpm infra:down` (DB 볼륨 유지)

</details>

## 상세 문서

[설계 결정·API 명세](https://synccanvas.seungjuh.com/docs) · [개발 단계별 기록](portfolio/README.md) · [사용법과 운영 가이드](GUIDE.md) · [배포와 복귀](GUIDE.md#lightsail-운영-배포) · [보안 정책](GUIDE.md#phase-85-보안-운영)
