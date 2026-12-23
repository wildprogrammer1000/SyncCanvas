import { BrandIcon } from "../brand-icon";
import {
  ArrowLeft,
  ArrowUpRight,
  Monitor,
  Server,
  Radio,
  Database,
  HardDrive,
  Timer,
} from "lucide-react";
import { pageMetadata } from "../seo";
import Contents from "./contents";
import { endpoints, models } from "./reference";
import s from "./docs.module.css";

export const metadata = pageMetadata("/docs", false);
const repo = "https://github.com/wildprogrammer1000/SyncCanvas";

const decisions = [
  [
    "Yjs로 동시 편집 병합",
    "두 사람이 같은 보드에서 서로 다른 객체를 수정할 때 마지막 저장본으로 덮어쓰면 한 사람의 작업이 사라진다.",
    "객체별 속성을 Y.Map으로 관리하고 Hocuspocus로 변경분을 교환한다. 커서와 선택은 문서 밖의 Awareness로 보낸다.",
    "연결이 끊긴 동안의 변경도 병합할 수 있다. 다만 같은 속성에 대한 동시 입력이 사용자의 의도대로 합쳐진다는 보장은 없다.",
  ],
  [
    "동기화와 저장 확인 분리",
    "상대 화면에 변경이 보여도 DB 쓰기는 실패할 수 있다. 상태 벡터만 비교하면 삭제만 일어난 변경을 놓칠 수 있다.",
    "연속 입력은 450ms 동안 모아 최장 2초 간격으로 저장을 시도한다. 저장 후 삭제 정보까지 담은 Yjs 스냅샷으로 확인 메시지를 보낸다.",
    "사용자는 저장 실패를 구분하고 재시도할 수 있다. 대신 일반 보드의 전체 상태를 매번 직렬화하므로 큰 문서일수록 쓰기 비용이 커진다.",
  ],
  [
    "복원할 때 문서 세대 교체",
    "이전 버전으로 되돌린 뒤 오프라인 기기가 재접속하면 되돌린 변경이 다시 들어올 수 있다.",
    "보드 행을 잠그고 직전 상태의 자동 백업, 대상 상태 적용, generation 증가를 한 트랜잭션에서 처리한다. 이전 방의 연결을 종료한다.",
    "이전 세대의 쓰기를 거부할 수 있다. 기존 참여자는 다시 열어야 하며 자동 백업을 저장할 공간이 없으면 복원도 중단된다.",
  ],
  [
    "이미지와 복호화 키 분리",
    "보드 공유를 해제해도 정적 이미지 주소만으로 원본을 열 수 있으면 접근 제어가 무력해진다.",
    "이미지는 AES-256-GCM으로 암호화해 객체 저장소에 두고 키는 BoardAsset에 둔다. API가 보드 권한을 확인한 뒤 원본을 반환한다.",
    "보드 삭제 시 키도 삭제된다. 다운로드마다 API를 거치며 저장소의 암호문이나 기존 백업까지 물리적으로 지우지는 않는다.",
  ],
  [
    "체험 보드는 Redis에 임시 저장",
    "익명 방문자의 작업이 일반 워크스페이스에 계속 쌓이지 않아야 한다.",
    "체험마다 새 키를 만들고 만료 시간을 2시간으로 지정한다. 저장 시 기존 키와 남은 수명을 유지하고 상태 크기를 256 KiB로 제한한다.",
    "별도 정리 작업 없이 만료된다. 편집 중에도 수명이 연장되지 않으며 만료된 문서는 늦게 도착한 저장 요청으로 되살릴 수 없다.",
  ],
];

function Architecture() {
  return (
    <section id="architecture">
      <h1>시스템 다이어그램</h1>
      <p>
        SyncCanvas는 보드 관리에는 HTTP를, 실시간 공동 편집에는 WebSocket을
        사용합니다.
      </p>
      <figure className={s.figure}>
        <div className={s.map}>
          <svg
            viewBox="0 0 600 340"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M300 66V98H150V140 M300 98H450V140 M150 200V240H100V274 M150 240H300V274 M450 200V240H500V274 M450 240H300" />
            {[150, 450].map((x) => (
              <path key={x} d={`M${x - 5} 132l5 6 5-6`} />
            ))}
            {[100, 300, 500].map((x) => (
              <path key={x} d={`M${x - 5} 266l5 6 5-6`} />
            ))}
          </svg>
          <div className={s.client}>
            <Monitor />
            Next.js · React<span>보드 편집기 · Yjs</span>
          </div>
          <div className={s.protocol}>HTTPS /api</div>
          <div className={s.protocol}>WSS /ws</div>
          <div className={s.service}>
            <Server />
            NestJS<span>인증 · 보드 관리</span>
          </div>
          <div className={s.service}>
            <Radio />
            Hocuspocus<span>실시간 동기화</span>
          </div>
          <div className={s.store}>
            <HardDrive />
            S3<span>암호화 이미지</span>
          </div>
          <div className={s.store}>
            <Database />
            PostgreSQL<span>계정 · 보드 · 버전</span>
          </div>
          <div className={s.store}>
            <Timer />
            Redis<span>체험 보드</span>
          </div>
        </div>
        <figcaption>
          운영 환경에서는 Nginx가 /api 요청과 /ws 연결을 분기합니다. NestJS는
          체험 보드를 생성할 때도 Redis에 접근합니다.
        </figcaption>
      </figure>
      <h2>보드를 열고 저장하기까지</h2>
      <ol className={s.steps}>
        <li>
          <b>접근 확인</b> 로그인한 사용자가 보드를 열면 API가 멤버 역할과 공유
          권한을 확인하고 현재 문서 세대를 반환합니다.
        </li>
        <li>
          <b>방 연결</b> 편집기는 세대에 맞는 협업 방에 접속합니다. 서버는
          권한을 다시 확인하고 열람자의 연결을 읽기 전용으로 설정합니다.
        </li>
        <li>
          <b>변경 병합</b> 편집자의 Yjs 변경분이 다른 참여자에게 전달됩니다.
          로그인한 편집자의 브라우저는 IndexedDB에도 변경을 보관합니다.
        </li>
        <li>
          <b>저장 확인</b> 서버가 현재 세대의 상태를 PostgreSQL에 기록한 뒤 저장
          결과를 방에 알립니다. 체험 보드는 Redis에만 기록합니다.
        </li>
      </ol>
    </section>
  );
}

function Api() {
  return (
    <section id="api">
      <h1>API 설계서</h1>
      <p>
        운영 기본 경로는 <code>/api</code>, 로컬 주소는{" "}
        <code>http://127.0.0.1:4100</code>입니다. 아래 경로는 기본 경로를 제외한
        값입니다.
      </p>
      <h2>인증과 권한</h2>
      <p>
        로그인·가입 시 받은 7일 세션 토큰을{" "}
        <code>Authorization: Bearer &lt;token&gt;</code>으로 보냅니다. 기본
        본문은 JSON입니다. 관리 권한은 소유자와 관리자에게 있으며, 관리자 역할
        부여와 다른 관리자 변경은 소유자만 가능합니다. 편집 멤버는 관리 권한자와
        워크스페이스 편집자를 포함합니다.
      </p>
      <h2>보드 생성 예시</h2>
      <pre>{`POST /api/workspaces/ws1/boards
Authorization: Bearer <token>
Content-Type: application/json

{ "name": "제품 회의", "folderId": null }

201 Created
{
  "id": "board1", "name": "제품 회의",
  "folderId": null, "archived": false,
  "generation": 0,
  "updatedAt": "2026-12-01T09:00:00.000Z"
}`}</pre>
      <h2>REST 엔드포인트</h2>
      <p>
        경로의 :변수는 실제 ID로 바꿉니다. ?로 끝나는 필드는 선택 사항입니다.
      </p>
      {Object.entries(endpoints).map(([group, rows]) => (
        <details key={group} open>
          <summary>
            {group} <span>{rows.length}</span>
          </summary>
          {rows.map(([method, path, access, contract]) => (
            <div className={s.endpoint} key={method + path}>
              <strong data-method={method}>{method}</strong>
              <code>{path}</code>
              <p>
                <b>{access}</b> · {contract}
              </p>
            </div>
          ))}
        </details>
      ))}
      <h2>입력 규칙과 예외</h2>
      <ul>
        <li>
          가입 아이디는 한글·영문·숫자·밑줄 3~24자, 비밀번호는 8~128자입니다.
          보드와 버전 이름은 앞뒤 공백을 뺀 1~80자입니다.
        </li>
        <li>
          공유 설정은 한 번에 하나의 명령을 받습니다. 예:{" "}
          <code>{'{"type":"enabled","value":true}'}</code>. public은 value,
          role은 role, invite와 remove는 username, permission은 username과
          role을 받습니다. rotate는 토큰을 교체합니다.
        </li>
        <li>
          보드 공유 역할은 VIEWER 또는 EDITOR입니다. Starter의 게스트는 열람만
          가능합니다. 공유 설정을 만든 뒤에는 새 기간제 초대를 발급할 수
          없습니다.
        </li>
        <li>
          이미지는 PNG, JPEG, WebP 단일 프레임만 허용합니다. 최대 5 MiB, 1,600만
          화소이며 체험 보드에는 업로드할 수 없습니다.
        </li>
        <li>
          버전 저장·복원에는 현재 generation(0 이상의 정수)이 필요합니다. 자동
          백업을 포함해 보드당 최대 30개, 총 32 MiB입니다.
        </li>
      </ul>
      <h2>오류 응답</h2>
      <p>
        400은 입력 오류, 401은 인증 실패, 403은 권한 제한입니다. 접근할 수 없는
        보드는 404로도 응답합니다. 409는 세대 불일치나 중복 초대 같은 충돌,
        413은 용량·개수 초과입니다. 세대 충돌 시 최신 보드를 다시 열어야 합니다.
      </p>
      <pre>
        {
          '409 Conflict\n{"message":"최신 보드를 다시 열어 주세요.","error":"Conflict","statusCode":409}'
        }
      </pre>
      <h2>WebSocket · /ws</h2>
      <p>
        Hocuspocus Provider의 문서 이름은 세대 0이면 보드 ID, 이후에는{" "}
        <code>보드ID~세대</code>입니다. 로그인 사용자는 세션 토큰을, 익명 공개
        링크 사용자는 <code>share:공유토큰</code>을 사용합니다.
      </p>
      <p>
        Yjs 동기화와 별도로 save-status로 저장 상태를 조회합니다. 서버는
        pending, saved:스냅샷 또는 save-failed를 보냅니다. 편집자는 실패 후
        retry-save를 보낼 수 있습니다. access-changed 또는 generation-changed를
        받으면 연결이 종료되므로 접근 권한과 세대를 다시 확인합니다.
      </p>
    </section>
  );
}

export default function Page() {
  return (
    <div className={s.docs}>
      <div className={s.bar}>
        <div>
          <a href="/" className="brand">
            <BrandIcon size={26} />
            SyncCanvas
          </a>
          <span>기술 문서</span>
          <a href={repo} target="_blank" rel="noreferrer">
            GitHub <ArrowUpRight size={15} />
          </a>
          <a href="/">
            <ArrowLeft size={15} /> 홈으로
          </a>
        </div>
      </div>
      <div className={s.layout}>
        <Contents />
        <main>
          <Architecture />
          <section id="adr">
            <h1>
              아키텍처 결정 기록 <small>ADR</small>
            </h1>
            <p>
              현재 구현에 반영된 다섯 가지 결정을 문제, 선택, 결과 순으로
              정리했습니다.
            </p>
            {decisions.map(([title, problem, decision, result], i) => (
              <div key={title} className={s.decision}>
                <h2>
                  <small>ADR-00{i + 1}</small>
                  {title}
                </h2>
                <dl>
                  {[problem, decision, result].map((text, index) => (
                    <div key={index}>
                      <dt>{["문제", "선택", "결과"][index]}</dt>
                      <dd>{text}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </section>
          <Api />
          <section id="data">
            <h1>데이터 모델</h1>
            <p>
              PostgreSQL에는 계정, 권한, 보드 상태를 저장합니다. 개별 도형은
              테이블의 행이 아니라 Yjs 문서에 들어 있습니다.
            </p>
            <h2>주요 관계</h2>
            <pre>{`User 1 ── N Membership N ── 1 Workspace
User 1 ── N Session
Workspace 1 ── N Folder
Workspace 1 ── N Board
Board 1 ── N BoardVersion
Board 1 ── N BoardAsset
Board 1 ── 0..1 BoardShare
BoardShare 1 ── N ShareRecipient N ── 1 User
Board 1 ── N Invite 1 ── N BoardGrant`}</pre>
            <p>
              1은 하나, N은 여러 개, 0..1은 없거나 하나를 의미합니다.
              워크스페이스 관계는 일반 보드 기준입니다.
            </p>
            <h2>테이블과 기본 키</h2>
            <dl className={s.models}>
              {models.map(([model, key, description]) => (
                <div key={model}>
                  <dt>
                    {model}
                    <code>PK · {key}</code>
                  </dt>
                  <dd>{description}</dd>
                </div>
              ))}
            </dl>
            <h2>보드 내부 구조</h2>
            <p>
              Board.state와 BoardVersion.state는 Yjs 업데이트를 바이트로
              저장합니다. objects 맵은 객체 ID별 속성과 부모 참조를, reviews는
              댓글을, textStyles는 이름이 있는 타이포그래피 스타일을 담습니다.
              실시간 커서와 선택 범위는 버전에 포함하지 않습니다.
            </p>
            <a
              className={s.source}
              href={repo + "/blob/main/apps/api/prisma/schema.prisma"}
            >
              Prisma 스키마 원문 <ArrowUpRight size={16} />
            </a>
          </section>
        </main>
      </div>
    </div>
  );
}
