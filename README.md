# SyncCanvas

[기술 문서](http://127.0.0.1:3100/docs) — 시스템 다이어그램 · 아키텍처 결정 기록(ADR) · API 설계서 · 데이터 모델

**프레임과 스타일** — Shift로 같은 계층의 여러 요소를 선택한 뒤 **프레임 만들기**(Ctrl/⌘ + Alt + G)를 누릅니다. 프레임의 빈 곳이나 레이어에서 프레임을 선택하면 하위 요소도 함께 이동·회전·복제됩니다. 모서리로는 프레임 경계만 조절합니다. 하위 요소의 **상위 프레임**을 바꾸거나 **없음**을 선택해 꺼낼 수 있습니다. **프레임 해제**는 내용을 남기며, **삭제**는 하위 요소도 지웁니다.

속성에서 텍스트 폰트, 불투명도(0~100%), 사각형·이미지·프레임의 모서리 반경(px)을 설정합니다. 프레임 불투명도는 하위 요소에 곱해집니다. 회전 핸들을 드래그할 때 **Ctrl 또는 Alt**를 누르면 15° 단위로 맞춥니다. 폰트는 기기에 설치된 글꼴에 따라 다르게 표시될 수 있습니다.

**Phase 8.5 · 보안 강화** — [변경된 공유·저장 정책과 배포 전 확인 사항](#phase-85-보안-운영)

**Phase 8 · 공개 체험과 운영 검증** — [포트폴리오 색인](portfolio/README.md) · [협업 시연](portfolio/p8-demo.mp4) · [아키텍처·ERD·복구 기록](portfolio/10-phase8.md)

**Phase 7 · 대형 보드와 키보드 편집** — [측정 보고서](portfolio/09-phase7.md) · [키보드 시연](portfolio/p7-keyboard.mp4) · [측정값](portfolio/p7/summary.json)

캔버스에서 **L**을 누르면 레이어 목록으로 이동합니다. **↑/↓** 또는 **Home/End**로 탐색하고 **Enter/Space**로 선택하면 캔버스에 초점이 돌아옵니다. 방향키로 1단위, Shift와 함께 10단위씩 이동하고 Delete로 삭제합니다. 열람자는 탐색과 선택만 가능합니다. 성능 측정은 `pnpm bench:p7`, 기존 기록 검증은 `node apps/web/bench/check.mjs`로 실행합니다.

**Phase 6 · 오프라인과 버전 복구** — [재현 절차와 저장 비용](portfolio/08-phase6.md)

로그인한 편집자는 연결이 끊겨도 작업할 수 있습니다. 같은 브라우저의 유효한 로그인 세션에서 보드를 다시 열면 로컬 변경을 불러오고, 재접속 시 권한과 문서 세대를 확인한 뒤 병합합니다. 상단 **버전 기록**에서 워크스페이스 편집자 이상은 버전을 저장하고 미리 볼 수 있습니다. 소유자·관리자가 복원하면 직전 상태도 자동 저장됩니다.

**Phase 5 · 리뷰와 결과물 공유** — [사용법·검증](portfolio/07-phase5.md) · [30초 시연](portfolio/p5-demo.mp4) · [PNG](portfolio/p5-board.png) · [SVG](portfolio/p5-board.svg)

객체를 여러 개 선택하면 오른쪽 속성에서 그룹화·정렬·간격 맞춤을 사용할 수 있습니다. 캔버스 오른쪽 위에서 이미지 추가, 객체별 댓글·멘션, PNG·SVG 내보내기와 단축키 안내를 엽니다. 모바일 열람자는 두 손가락으로 확대할 수 있습니다.

**[요금제와 모의 결제](http://127.0.0.1:3100/pricing)** — Starter(개인 무료·1석), Team(월 29,000원·기본 5석, 추가 1석당 월 5,000원), Enterprise(월 99,000원·20석)는 예시 요금제입니다. 연간 선택 시 20% 할인을 적용합니다.

결제 화면에서 **테스트 정보 채우기** → 주문 확인 동의 → 결제하기 → 구매 성공 팝업 순으로 체험합니다. 실제 결제나 자동 청구는 없으며 주문자·카드 정보는 서버에 보내지 않습니다. 비회원은 데모 보드로 이동합니다. 로그인한 소유자가 결제하면 해당 워크스페이스의 요금제, 결제 주기, 시트 한도가 변경됩니다. 사용 및 예약 시트가 새 한도를 넘으면 변경할 수 없습니다.

**Phase 4.5 · 워크스페이스 멤버 및 시트** — [역할과 시트 정책](portfolio/06-phase4-5.md)

팀 초대는 대시보드 → 멤버 관리 → 아이디 검색 → 역할 선택 → 초대 보내기에서 진행합니다. 상대방은 받은 초대에서 수락합니다. Starter는 소유자만 편집하며 멤버 초대와 보드 공유 모두 열람 전용입니다. Starter로 변경하면 기존 편집 링크도 열람 전용으로 전환됩니다. Team과 Enterprise의 관리자·편집자 초대는 수락 전부터 시트를 예약합니다. 열람자와 개별 보드 게스트는 시트를 사용하지 않습니다.

**보드 삭제** — 워크스페이스 소유자와 관리자는 일반 목록 또는 보관함에서 보드의 **⋯ → 보드 삭제 → 영구 삭제**를 선택합니다. 복원하려면 삭제 대신 **보관**을 사용하세요. 삭제하면 버전 기록, 공유 링크, 초대 및 이미지 복호화 키가 함께 없어지고 현재 연결이 종료됩니다. 삭제를 실행한 계정의 해당 브라우저에서 이 보드의 오프라인 사본도 정리합니다. 공용 S3 객체, 기존 백업 및 다른 기기의 사본은 물리적으로 삭제하지 않습니다.

**Phase 4 · 공동 편집 MVP** — [동시 편집·저장 원리](portfolio/05-phase4.md) · [90초 시연](portfolio/p4-demo.mp4)

이전 단계 — [조작·객체 명세](portfolio/04-phase3.md) · [편집 시연](portfolio/p3-demo.mp4) — [기획서](portfolio/01-phase-plan.md) · [편집 규칙](portfolio/02-phase1.md) · [ERD·권한표·API 명세](portfolio/03-phase2.md) · [기존 데모 영상](portfolio/p0-demo.mp4)

아이디(한글·영문·숫자·밑줄 3~24자, 영문 대소문자 구분 없음) 중복 확인 → 회원가입 → 새 보드 → **공유**에서 소유자와 관리자가 보드별 링크를 켜고 끕니다.

- **초대받은 사용자**(기본): 아이디를 입력해 초대하면 해당 계정의 ‘공유받은 보드’에 바로 표시됩니다. 로그인해야 하며 별도 수락은 필요 없습니다. 목록에서 개별 권한을 지정하거나 초대를 취소합니다.
- **모든 사람**: 링크가 있다면 비회원도 기본 권한으로 참여합니다. 공개 상태에서는 사용자별 설정 대신 공통 권한을 적용합니다. 링크를 전달받은 사람도 접근할 수 있습니다.
- **권한**: 처음에는 읽기 전용입니다. Team·Enterprise는 편집 가능을 선택할 수 있습니다. 워크스페이스 멤버에게는 기존 멤버 역할이 우선합니다. 링크를 끄면 이전 주소는 폐기되고 초대 목록은 유지됩니다. 기존 기간제 초대 링크는 새 공유 설정을 처음 활성화하면 회수됩니다.

[데모 체험](http://127.0.0.1:3100/?demo=1)은 시작할 때마다 별도 보드를 만듭니다. 생성 후 최대 2시간만 유지되며 링크를 받은 누구나 편집할 수 있습니다. 민감한 내용을 입력하지 마세요.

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
- apps/api: NestJS, Prisma, PostgreSQL. Redis는 체험 보드의 임시 상태를 저장합니다.
- pnpm test: 개발 서버가 실행 중인 상태에서 별도 터미널로 통합 테스트 실행 (Chrome 필요, 실제 1분 만료 검사 포함, 고유 테스트 계정과 문서가 로컬 DB에 남음)
- pnpm typecheck / pnpm build: 타입 검사 / 프로덕션 빌드
- Ctrl+C로 개발 서버 종료 후 pnpm infra:down으로 컨테이너 정지 및 제거 (DB 볼륨 유지)

## 검색 및 공유 설정

배포 시 웹 앱의 빌드 및 실행 환경에 `SITE_URL`을 실제 공개 주소(프로토콜 포함)로 설정하세요. 기본값은 `http://127.0.0.1:3100`입니다. 주소 변경 후 다시 빌드하면 사이트맵, robots.txt, 대표 URL, 공유 이미지 주소에 반영됩니다. 검색 대상은 홈, [주요 기능](https://synccanvas.seungjuh.com/features), [사용 가이드](https://synccanvas.seungjuh.com/guide), 기술 문서와 요금제입니다. 로그인·회원가입·대시보드·보드·초대·데모·워크스페이스별 요금제·결제에는 noindex를 적용합니다. 로그인 세션이 있는 탭에서 홈을 방문하면 대시보드로 이동합니다.

**검색엔진 소유 확인** — Google Search Console의 URL 접두어 속성과 네이버 서치어드바이저에 `https://synccanvas.seungjuh.com/`을 등록합니다. HTML 태그 방식으로 발급된 공개 content 값만 GitHub Actions 저장소 변수 `GOOGLE_SITE_VERIFICATION`, `NAVER_SITE_VERIFICATION`에 각각 입력합니다. 빌드 시 주입하므로 변경 후에는 새 이미지를 배포하세요. 운영 홈 소스에서 태그를 확인하고 각 콘솔에서 인증을 완료한 뒤 [사이트맵](https://synccanvas.seungjuh.com/sitemap.xml)을 제출합니다. URL 검사에서 홈과 공개 페이지 수집 상태를 확인하세요.

로컬 개발용입니다. 공개 배포 전 HTTPS/WSS, 세션 보호, 요청 제한 및 공개 데모 격리 정책을 점검하세요. DB 변경에는 Prisma 마이그레이션을 사용합니다.

## Lightsail 운영 배포

SyncCanvas는 기술 포트폴리오 시연용입니다. 기존 개인 Lightsail 인스턴스 한 대에서 웹·API·협업 서버와 PostgreSQL·Redis를 함께 운영하고, 이미지는 기존 S3·CloudFront를 사용합니다. 별도 상시 스테이징이나 관리형 DB를 추가하지 않고 로컬과 CI에서 배포 전 검증을 진행합니다.

서비스: [SyncCanvas](https://synccanvas.seungjuh.com) · [API 상태](https://synccanvas.seungjuh.com/api/health)

- 기능 브랜치와 PR은 CI만 실행합니다. `main` 푸시(병합 포함) 또는 명시적인 `deploy-*` 태그 푸시에서 [워크플로](.github/workflows/ci.yml)가 [운영 이미지](deploy/Dockerfile)를 GHCR에 빌드합니다. 테스트와 이미지 빌드가 모두 성공해야 배포합니다. 태그는 해당 커밋을 운영에 반영하므로 검증된 릴리스에만 사용하세요.
- 서버의 [운영 Compose](compose.production.yaml)는 프로젝트 이름이 `synccanvas`입니다. 웹·API·협업은 각각 루프백 13100·14100·14101에만 바인딩하고 PostgreSQL과 Redis는 전용 Docker 네트워크에서만 사용합니다. 개발용 Compose와 별개입니다.
- [Nginx](deploy/nginx.conf)가 HTTPS, /api/, /ws를 처리합니다. Route 53의 A 레코드는 인스턴스 공인 IP를 가리킵니다. 고정 IP가 아니므로 중지 후 재시작 시 IP가 바뀌면 레코드를 갱신하세요. Certbot은 웹루트 /var/www/synccanvas에서 인증하고 갱신 후 Nginx를 다시 로드합니다.
- 서버 /opt/synccanvas에는 운영 Compose, [배포 스크립트](deploy/release.sh)와 [복귀 함수](deploy/rollout.sh), 임의의 64자리 16진 DB_PASSWORD를 담은 권한 600의 .env를 둡니다. GitHub Secrets의 LIGHTSAIL_DEPLOY_KEY는 해당 스크립트로만 실행을 제한한 전용 키이며 LIGHTSAIL_KNOWN_HOSTS는 서버의 SSH 호스트 키입니다. GHCR 인증에는 실행별 단기 토큰을 사용합니다. [Nginx 반영 스크립트](deploy/nginx-rollout.sh)와 [외부 검사](deploy/smoke.py)도 같은 디렉터리에 둡니다. 호스트 스크립트와 Compose 자체의 변경은 별도 설치가 필요합니다.
- Nginx 사이트 설정은 운영 이미지에 포함합니다. CI에서 저장소와 이미지의 파일 일치를 검사하고, 서버는 같은 다이제스트에서 설정을 추출합니다. 설정이 바뀌면 기존 파일을 `backups/nginx.previous`로 저장하고 `/etc/nginx/sites-available/synccanvas`만 원자적으로 교체합니다. `nginx -t`와 무중단 reload 후 HTTPS·WSS·보안 헤더·지표 차단을 확인합니다. 서버에서 검사에 실패하면 이전 설정으로 복구하고 이미지 롤백을 시도합니다. 변경이 없으면 reload 없이 검사합니다. Actions의 후속 외부 검사는 별도 확인이며 그 자체로 서버를 롤백하지 않습니다.
- [격리 테스트](deploy/nginx-drill.sh)는 임시 인증서로 설정 문법과 실패 시 복구를 검증합니다. 설정이 포함되기 전의 이미지는 새 배포 스크립트로 재배포할 수 없으므로 이전 실행 대신 새 커밋을 빌드합니다.
- 배포는 이미지 다이제스트를 검증하고 Prisma 마이그레이션 후 컨테이너 상태를 확인합니다. 기동 실패 시 직전 이미지로 복구를 시도합니다. DB는 자동으로 되돌리지 않으므로 호환 가능한 마이그레이션을 사용하고 변경 전 백업합니다.

### 이미지 저장소 · S3와 CloudFront

- 공용 버킷 `seungjuh`(서울, `ap-northeast-2`)의 운영 경로는 `synccanvas/boards/<보드별 UUID>/<콘텐츠 ID>.<키 지문>.enc`, 로컬은 `synccanvas-local/boards/…`입니다. 파일 ID는 동일하며 보드별 UUID는 DB에서 관리합니다. 신규 파일은 디스크에 쓰지 않습니다.
- API는 업로드 권한과 파일 형식을 검사하고 신규 이미지를 AES-256-GCM으로 암호화해 S3에 조건부 저장합니다. 조회는 보드 권한을 확인한 후 API가 `https://storage.seungjuh.com/<객체 키>`에서 읽어 복호화하고 인증 태그와 원본 해시를 확인합니다. CloudFront 실패 시 S3에서 직접 읽습니다. 브라우저에 원본 URL이나 AWS 자격 증명을 전달하지 않습니다. 현재 CloudFront 주소는 서명 없이 접근 가능하므로 전체 객체 URL을 공개하지 마세요.
- 로컬은 `ASSET_ENV=local`(기본), AWS SDK 기본 자격 증명 체인을 사용합니다. 운영은 [운영 Compose](compose.production.yaml)의 `ASSET_ENV=production`과 서버의 AWS 자격 증명을 사용합니다. 역할을 연결하거나 서버 전용 환경 변수 `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, 임시 키라면 `AWS_SESSION_TOKEN`을 설정합니다. 환경별로 `arn:aws:s3:::seungjuh/synccanvas/*` 또는 `arn:aws:s3:::seungjuh/synccanvas-local/*`에만 `s3:PutObject`, `s3:GetObject` 권한을 부여합니다. CI는 실제 AWS 대신 로컬 테스트 서버를 사용합니다.
- 배포 시 운영 Compose도 갱신하고 마이그레이션을 적용합니다. 기존 디스크 원본은 읽기 전용으로 유지하므로 이전이 끝나기 전까지 DB, S3 원본과 기존 assets 볼륨을 함께 보존하세요.

서버에서 상태 확인:

~~~sh
cd /opt/synccanvas
export APP_IMAGE="$(cat current)"
docker compose -f compose.production.yaml ps
docker compose -f compose.production.yaml logs --tail=50 web api
~~~

## Phase 8.5 보안 운영

이전 버전과 달리 **공유 → 링크 재발급 → 재발급 확정**으로 기존 주소를 폐기할 수 있습니다. 링크를 끄는 경우에도 이전 주소는 다시 사용할 수 없습니다. 공개 링크로만 접근한 계정은 새 링크를 열어야 합니다. 아이디로 초대한 계정과 멤버의 설정은 그대로 남습니다.

로그아웃하면 해당 브라우저에서 이 계정의 IndexedDB 문서·이미지와 오프라인 경로 캐시를 삭제합니다. **다른 탭의 미전송 작업까지 저장 완료를 확인한 뒤 로그아웃하세요.** 삭제가 차단되면 안내에 따라 열려 있는 탭을 닫고 사이트 데이터를 정리합니다. 오프라인 기기에 이미 저장된 사본을 서버가 원격 삭제하지는 않습니다.

- 버전 기록은 자동 백업 포함 보드당 30개, 합계 32 MiB까지입니다. 한도에 도달하면 소유자·관리자가 버전을 선택하여 삭제할 수 있습니다. 삭제는 영구적이며 현재 보드에는 영향을 주지 않습니다. 백업에 실패하면 복원을 진행하지 않습니다.
- 신규 이미지 용량은 워크스페이스당 100 MiB이며 같은 보드에서 동일한 파일을 다시 사용하면 중복 집계하지 않습니다. 저장 전 용량과 키를 예약합니다. 전송 실패 시 같은 파일로 재시도하면 기존 예약을 재사용합니다. 이전 버전 복원을 위해 캔버스에서 삭제한 이미지도 포함합니다. 이 한도는 서버 전체 디스크 한도가 아닙니다.
- Nginx는 외부 프레임 삽입을 거부하고, 이미지 업로드와 버전 저장·복원 요청을 IP별로 제한합니다. CSP는 Next.js와 오프라인 셸에 필요한 인라인 스크립트·스타일을 허용하므로 모든 스크립트 삽입을 차단하는 정책은 아닙니다.

### 배포 전 확인

1. 단일 인스턴스의 기존 DB와 이미지 볼륨을 백업합니다. [마이그레이션 0010](apps/api/prisma/migrations/0010_protected_assets/migration.sql)은 파일별 키와 원본 크기를 저장합니다. DB 백업에 복호화 키가 들어 있으므로 접근을 제한하고 S3 객체와 함께 보존합니다. DB만 이전 시점으로 돌리면 백업 이후 이미지 키를 잃을 수 있습니다.
2. 호스트의 [운영 Compose](compose.production.yaml), [배포 스크립트](deploy/release.sh), [롤백 함수](deploy/rollout.sh)와 [Nginx 반영 스크립트](deploy/nginx-rollout.sh), [외부 검사](deploy/smoke.py)를 설치합니다. 운영 prefix 전용 S3 권한을 확인합니다. [Nginx 설정](deploy/nginx.conf)은 이후 이미지와 함께 자동 반영됩니다. main 병합 시 기존 자동 배포가 실행되므로 먼저 호스트 준비를 마칩니다.
3. 기존 평문 S3 객체는 API가 S3에서 직접 읽습니다. 공용 CloudFront의 서명 설정이나 기존 객체는 코드 배포로 바뀌지 않습니다. 이전 범위는 해당 환경의 서비스 prefix로 한정합니다. 기존 파일을 같은 보드에 다시 업로드해 암호화된 객체와 DB 키를 만들고, 원본 해시와 버전 복원을 확인합니다. 별도 백업 후 이전 평문 객체의 공개 경로를 차단하고 해당 URL의 CloudFront 캐시를 무효화합니다. 다른 서비스의 객체와 배포 설정을 일괄 변경하지 않습니다. 이미 내려받은 사본은 회수할 수 없습니다.
4. 공개 상태 확인은 /api/health만 사용합니다. [외부 검사](deploy/smoke.py)는 HTTPS/WSS와 지표 차단, 프레임 정책을 점검합니다. 저장 지표는 API 컨테이너 내부에서 조회합니다.

~~~sh
cd /opt/synccanvas
export APP_IMAGE="$(cat current)"
docker compose -f compose.production.yaml exec -T api node -e "fetch('http://127.0.0.1:4100/health/metrics').then(r=>r.json()).then(console.log)"
~~~
