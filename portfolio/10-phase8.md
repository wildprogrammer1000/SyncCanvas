# Phase 8 · 공개 체험과 배포 검증

[운영 사이트](https://synccanvas.seungjuh.com) · [로컬 체험](http://127.0.0.1:3100/?demo=1) · [두 브라우저 시연](p8-demo.mp4) · [실행 가이드](../README.md) · [성능 보고서](09-phase7.md)

> 이후 변경: [P8.5 보안 운영](../README.md#phase-85-보안-운영)에서 신규 이미지를 암호화하고 지표 조회를 API 내부로 한정했다. 아래는 P8 당시 기록이다.

2026-12-16 기준 로컬 검증 기록이다. 기존 운영 사이트에서는 HTTPS 상태 확인과 WSS 연결이 성공했고 다른 Origin은 403이었다. 신규 지표 경로는 기존 배포에서 404다. 이번 버전의 운영 배포와 서버 전용 S3 권한 검증은 아직 완료하지 않았다.

## 로컬 인수 결과

- 타입 검사와 빌드 성공. Chrome 통합 테스트 포함 18개 파일에서 43개 테스트가 통과했다. 로딩 중 결제 주기 선택이 덮어써지던 문제는 계정 정보 확인 후에만 주기·시트 선택을 활성화하도록 수정했다.
- 운영용 Dockerfile로 로컬 이미지를 빌드하고 [독립 Compose 검사](../deploy/image-check.sh)로 빈 DB에 마이그레이션 9개 적용, 4개 컨테이너 정상 상태, 웹 응답, 지표 조회, 체험 보드 생성을 확인했다. 검사 후 해당 프로젝트와 볼륨만 제거했다. CI에서는 배포 대상 다이제스트로 같은 검사를 수행하도록 구성했다.

## 데모와 실제 협업의 차이

- **바로 체험**: 로그인 화면 → 데모 체험 → 역할 선택 → 데모 보드. 새 보드마다 32바이트 난수로 주소를 만든다. 공유하려면 편집 화면에서 링크를 복사한다. 링크의 #room 부분은 HTTP 요청 경로에 포함되지 않는다. 링크를 가진 누구나 역할을 다시 고를 수 있으므로 기밀 자료를 입력하지 않는다.
- **격리와 정리**: 계정 보드를 복사하지 않는다. Redis에 해시 키와 Yjs 상태만 두며 생성 시점부터 최대 2시간이다. 저장 시 XX·KEEPTTL로 만료된 문서 재생성과 기한 연장을 막는다. 유휴 연결도 매초 확인한다. 체험 저장 한도는 보드당 256 KiB이며 Redis 재시작 시 더 일찍 사라질 수 있다. 이미지 업로드, 영구 저장과 오프라인 복구는 체험 대상이 아니다.
- **계정 협업**: [인수 테스트](../tests/phase6.test.ts)는 서로 다른 두 Chrome 컨텍스트에서 테스트 계정과 Team 모의 결제를 사용한다. 초대 전 접근 거부 → ID 초대와 열람 → 편집으로 변경 → 양쪽 편집 → 한쪽 네트워크 중단 → 각자 변경 → 재연결 후 양쪽 4개 객체와 저장 완료 → PNG 다운로드 → 초대 회수 및 접근 거부를 검증한다. 영상 자막은 녹화할 때만 붙는다. 별도 시나리오에서 오프라인 재시작과 버전 복원·복원 취소도 검증한다. [데모 테스트](../apps/api/tests/demo.test.ts)는 다른 방에 변경이 보이지 않는지, DB 미생성, TTL, 만료 뒤 재입장 거부를 검사한다.

## 아키텍처와 결정

~~~mermaid
flowchart LR
  C["Chrome · Canvas / IndexedDB"] -->|HTTPS 및 WSS| N
  subgraph Lightsail
    N[Nginx] -->|/| W[Next.js]
    N -->|/api/| A[NestJS]
    N -->|/ws| H[Hocuspocus · Yjs]
    A --> P[(PostgreSQL)]
    H --> P
    A --> R[(Redis · 체험 TTL)]
    H --> R
  end
  A -->|쓰기 및 원본 조회| S[S3]
  A -->|읽기| F[CloudFront]
  F --> S
~~~

협업 서버와 API는 한 프로세스다. 한 대에서 문서와 저장 잠금을 관리하므로 별도 메시지 브로커나 상시 스테이징 서버가 필요 없다. 대신 인스턴스 장애 때 전체 서비스가 중단된다. 계정 보드는 PostgreSQL에 저장하며 복원 시 세대 번호를 바꿔 이전 세대의 쓰기를 차단한다. [병합 결정](05-phase4.md) · [오프라인과 복원](08-phase6.md)

공용 버킷의 운영 경로는 synccanvas/boards/, 로컬은 synccanvas-local/boards/다. API가 읽기·편집 권한을 확인하며 브라우저에는 객체 키 대신 콘텐츠 ID만 제공한다. CloudFront URL 자체는 서명되지 않으므로 경로가 유출되면 앱 권한으로 회수할 수 없다. 서버 전용 권한은 운영 prefix의 GetObject·PutObject만 필요하다. CI는 대체 엔드포인트를 사용하므로 운영 IAM 검증을 대신하지 않는다.

## 데이터 모델

~~~mermaid
erDiagram
  User ||--o{ Session : authenticates
  User ||--o{ Membership : joins
  Workspace ||--o{ Membership : contains
  User ||--o{ WorkspaceInvite : sends
  User ||--o{ WorkspaceInvite : receives
  Workspace ||--o{ WorkspaceInvite : reserves
  Workspace ||--o{ Folder : organizes
  Workspace o|--o{ Board : owns
  Folder o|--o{ Board : groups
  Board ||--o{ BoardVersion : snapshots
  Board ||--o{ BoardAsset : protects
  Board ||--o| BoardShare : configures
  BoardShare ||--o{ ShareRecipient : permits
  User ||--o{ ShareRecipient : accesses
  Board ||--o{ Invite : legacy
  Invite ||--o{ BoardGrant : grants
  Board ||--o{ BoardGrant : scopes
  User ||--o{ BoardGrant : accepts
~~~

[Prisma 스키마](../apps/api/prisma/schema.prisma) · 체험 문서는 이 관계도에 저장되지 않는다. Invite와 BoardGrant는 기존 기간제 링크 호환용이다.

## 장애 대응 및 복구 기록

| 점검 | 관찰 및 대응 |
|---|---|
| 상태 | /api/health는 DB와 Redis를 확인한다. /api/health/metrics는 프로세스 시작 후 연결·재연결·저장 성공·실패 수, 최근 최대 128회 저장 시도 p95(ms)를 반환한다. 재연결은 같은 클라이언트의 재동기화 신호 기준이며 새로고침은 새 연결이다. |
| 지연·실패 | API 로그에서 slow-save(1초 초과), save-failed를 확인한다. 저장 확인 전 탭을 닫지 않고 DB·Redis 상태와 디스크 여유를 점검한 뒤 다시 저장한다. 로컬 데모·인수 테스트 시점 표본은 연결 11회, 재연결 1회, 저장 성공 7회, 실패 0회, p95 17ms였다. 운영 부하 측정치는 아니다. |
| DB 복원 | 쓰기가 없을 때 루트에서 `bash deploy/restore-drill.sh` 실행. 로컬 PostgreSQL 16을 pg_dump -Fc로 백업해 새 임시 DB에 복원했다. Board 244행·BoardVersion 54행 포함 13개 테이블의 건수와 정렬된 행 해시가 일치했다(약 1.6초). 임시 DB와 파일은 종료 시 삭제한다. |
| 이미지 복귀 | `bash deploy/rollback-drill.sh`로 포트와 네트워크가 없는 별도 Compose 프로젝트에서 두 로컬 이미지를 대역으로 사용했다. 교체 후 검사 실패를 유도해 이전 컨테이너와 current 포인터를 확인했다. 실제 운영 장애를 발생시키지 않았다. |

[배포 스크립트](../deploy/release.sh)는 마이그레이션 전 서버의 backups에 덤프를 만들고 목록을 확인한다. 배포 성공 후 최근 3개만 남긴다. [기동 검사](../deploy/rollout.sh)가 실패하면 직전 이미지로 돌아간다. 배포 후 외부 [HTTPS·WSS 검사](../deploy/smoke.py)가 실패하면 프록시와 로그를 먼저 점검한다. 외부 검사 실패는 자동 복귀하지 않는다.

수동 복귀는 배포를 중지하고 서버의 /opt/synccanvas에서 이전 다이제스트와 DB 호환성을 확인한 뒤 수행한다.

~~~sh
(
  set -eu
  flock -w 300 9
  export APP_IMAGE="$(cat previous)"
  docker compose -f compose.production.yaml up -d --wait --wait-timeout 100
  cp current previous.new
  printf '%s\n' "$APP_IMAGE" > current.new
  mv current.new current
  mv previous.new previous
) 9>.lock
~~~

이미지 복귀는 DB를 되돌리지 않는다. DB를 복구해야 하면 쓰기를 중단하고 현 상태를 별도 보존한 뒤 검증된 덤프를 새 DB에 복원한다. 건수·내용과 이미지 참조를 확인한 뒤 연결 대상을 전환한다. 같은 디스크에 둔 덤프는 인스턴스 손실에 대응하지 못하고 S3와 기존 이미지 볼륨을 포함하지 않는다.
