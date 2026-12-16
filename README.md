# SyncCanvas

**[요금제와 모의 결제](http://127.0.0.1:3100/pricing)** — Starter(개인 무료·1석), Team(월 29,000원·기본 5석, 추가 1석당 월 5,000원), Enterprise(월 99,000원·20석)는 예시 요금제입니다. 연간 선택 시 20% 할인을 적용합니다.

결제 화면에서 **테스트 정보 채우기** → 주문 확인 동의 → 결제하기 → 구매 성공 팝업 순으로 체험합니다. 실제 결제나 자동 청구는 없으며 주문자·카드 정보는 서버에 보내지 않습니다. 비회원은 데모 보드로 이동합니다. 로그인한 소유자가 결제하면 해당 워크스페이스의 요금제, 결제 주기, 시트 한도가 변경됩니다. 사용 및 예약 시트가 새 한도를 넘으면 변경할 수 없습니다.

**Phase 4.5 · 워크스페이스 멤버 및 시트** — [역할과 시트 정책](portfolio/06-phase4-5.md)

팀 초대는 대시보드 → 멤버 관리 → 아이디 검색 → 역할 선택 → 초대 보내기에서 진행합니다. 상대방은 받은 초대에서 수락합니다. Starter는 소유자만 편집하며 멤버 초대와 보드 공유 모두 열람 전용입니다. Starter로 변경하면 기존 편집 링크도 열람 전용으로 전환됩니다. Team과 Enterprise의 관리자·편집자 초대는 수락 전부터 시트를 예약합니다. 열람자와 개별 보드 게스트는 시트를 사용하지 않습니다.

**Phase 4 · 공동 편집 MVP** — [동시 편집·저장 원리](portfolio/05-phase4.md) · [90초 시연](portfolio/p4-demo.mp4)

이전 단계 — [조작·객체 명세](portfolio/04-phase3.md) · [편집 시연](portfolio/p3-demo.mp4) — [기획서](portfolio/01-phase-plan.md) · [편집 규칙](portfolio/02-phase1.md) · [ERD·권한표·API 명세](portfolio/03-phase2.md) · [기존 데모 영상](portfolio/p0-demo.mp4)

아이디(한글·영문·숫자·밑줄 3~24자, 영문 대소문자 구분 없음) 중복 확인 → 회원가입 → 새 보드 → 공유에서 요금제에 따라 편집자 또는 열람자 링크를 발급합니다. 별도 브라우저 프로필에서 링크를 열고 다른 계정으로 로그인해 초대를 수락하세요. 만료·회수 시 해당 링크로 얻은 권한도 사라집니다. 기존 [데모](http://127.0.0.1:3100/?demo=1)는 계정과 분리된 공개 체험이며 민감한 내용을 입력하지 마세요.

사각형·원·선·텍스트를 추가하고 선택 도구로 클릭하거나 범위를 드래그합니다. 휠은 포인터 중심 줌, Shift + 1은 전체 보기, Space + 드래그는 화면 이동, Esc는 취소입니다. 상단에서 참여자와 DB 저장 상태를 확인합니다. 이름표와 점선은 상대의 커서와 선택입니다. Ctrl/Cmd + Z로 내 작업만 취소하고 Shift를 더해 다시 실행합니다. DB 저장 실패 시 창을 닫지 말고 다시 저장하세요.

## 로컬 개발
Node.js 22.18 이상, pnpm 11.15.1, Docker Compose가 필요합니다. 최초 설치 시 프로젝트 루트에서 실행합니다.

~~~sh
cp -n apps/api/.env.example apps/api/.env
pnpm install --frozen-lockfile
pnpm infra:up
pnpm db:generate
pnpm db:migrate
pnpm dev
~~~

기존 P0/P1 DB를 처음 전환할 때만: Board 테이블만 있고 마이그레이션 이력이 없으며 [초기 스키마](apps/api/prisma/migrations/0001_baseline/migration.sql)와 일치한다면 db:migrate 직전에 `pnpm --filter api exec prisma migrate resolve --applied 0001_baseline`을 한 번 실행합니다. 빈 DB나 이미 전환된 DB에는 실행하지 않습니다.

기존 P2 계정은 원래 이메일 전체를 아이디로 입력해 로그인합니다. 업데이트 시 pnpm db:generate 및 pnpm db:migrate를 적용하세요.

이후에는 pnpm infra:up 후 pnpm dev로 실행합니다. 웹 http://127.0.0.1:3100 · API http://127.0.0.1:4100/health · PostgreSQL 55431 · Redis 56371

- apps/web: Next.js App Router, React, Tailwind CSS
- apps/api: NestJS, Prisma, PostgreSQL. Redis는 현재 연결 확인용입니다.
- pnpm test: 개발 서버가 실행 중인 상태에서 별도 터미널로 통합 테스트 실행 (Chrome 필요, 실제 1분 만료 검사 포함, 고유 테스트 계정과 문서가 로컬 DB에 남음)
- pnpm typecheck / pnpm build: 타입 검사 / 프로덕션 빌드
- Ctrl+C로 개발 서버 종료 후 pnpm infra:down으로 컨테이너 정지 및 제거 (DB 볼륨 유지)

## 검색 및 공유 설정

배포 시 웹 앱의 빌드 및 실행 환경에 `SITE_URL`을 실제 공개 주소(프로토콜 포함)로 설정하세요. 기본값은 `http://127.0.0.1:3100`입니다. 주소 변경 후 다시 빌드하면 사이트맵, robots.txt, 대표 URL, 공유 이미지 주소에 반영됩니다. 검색 대상은 홈과 요금제 페이지이며 보드·초대·데모·워크스페이스별 요금제·결제 링크에는 noindex를 적용합니다.

로컬 개발용입니다. 공개 배포 전 HTTPS/WSS, 세션 보호, 요청 제한 및 공개 데모 격리 정책을 점검하세요. DB 변경에는 Prisma 마이그레이션을 사용합니다.

## Lightsail 운영 배포

서비스: [SyncCanvas](https://synccanvas.seungjuh.com) · [API 상태](https://synccanvas.seungjuh.com/api/health)

- 기능 브랜치와 PR은 CI만 실행합니다. `main` 푸시(병합 포함) 또는 명시적인 `deploy-*` 태그 푸시에서 [워크플로](.github/workflows/ci.yml)가 [운영 이미지](deploy/Dockerfile)를 GHCR에 빌드합니다. 테스트와 이미지 빌드가 모두 성공해야 배포합니다. 태그는 해당 커밋을 운영에 반영하므로 검증된 릴리스에만 사용하세요.
- 서버의 [운영 Compose](compose.production.yaml)는 프로젝트 이름이 `synccanvas`입니다. 웹·API·협업은 각각 루프백 13100·14100·14101에만 바인딩하고 PostgreSQL과 Redis는 전용 Docker 네트워크에서만 사용합니다. 개발용 Compose와 별개입니다.
- [Nginx](deploy/nginx.conf)가 HTTPS, /api/, /ws를 처리합니다. Route 53의 A 레코드는 인스턴스 공인 IP를 가리킵니다. 고정 IP가 아니므로 중지 후 재시작 시 IP가 바뀌면 레코드를 갱신하세요. Certbot은 웹루트 /var/www/synccanvas에서 인증하고 갱신 후 Nginx를 다시 로드합니다.
- 서버 /opt/synccanvas에는 운영 Compose, [배포 스크립트](deploy/release.sh), 임의의 64자리 16진 DB_PASSWORD를 담은 권한 600의 .env를 둡니다. GitHub Secrets의 LIGHTSAIL_DEPLOY_KEY는 해당 스크립트로만 실행을 제한한 전용 키이며 LIGHTSAIL_KNOWN_HOSTS는 서버의 SSH 호스트 키입니다. GHCR 인증에는 실행별 단기 토큰을 사용합니다. 서버 설정 파일 변경 시 이미지만으로 갱신되지 않으므로 별도 반영합니다.
- 배포는 이미지 다이제스트를 검증하고 Prisma 마이그레이션 후 컨테이너 상태를 확인합니다. 기동 실패 시 직전 이미지로 복구를 시도합니다. DB는 자동으로 되돌리지 않으므로 호환 가능한 마이그레이션을 사용하고 변경 전 백업합니다.

서버에서 상태 확인:

~~~sh
cd /opt/synccanvas
export APP_IMAGE="$(cat current)"
docker compose -f compose.production.yaml ps
docker compose -f compose.production.yaml logs --tail=50 web api
~~~
