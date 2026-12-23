import { BrandIcon } from "./brand-icon";
import {
  ArrowRight,
  MousePointer2,
  MessagesSquare,
  History,
  Users,
  Share2,
  Download,
  Frame,
} from "lucide-react";
import s from "./marketing.module.css";

const features = [
  [
    Users,
    "실시간 공동 편집",
    "각자 다른 도형을 움직여도 같은 보드에 반영됩니다. 팀원의 커서와 선택 범위를 보면서 작업하고, 실행 취소로 내 변경만 되돌리세요.",
  ],
  [
    Frame,
    "프레임과 자동 배치",
    "텍스트, 이미지, 도형을 프레임으로 묶으세요. 행과 열의 간격을 맞추고 프레임 단위로 옮기면 회고 보드나 화면 구성을 정리하기 쉽습니다.",
  ],
  [
    MessagesSquare,
    "객체에 남기는 댓글",
    "검토할 도형에 의견을 남기고 팀원을 멘션하세요. 어떤 부분에 대한 피드백인지 회의가 끝난 뒤에도 찾을 수 있습니다.",
  ],
  [
    Share2,
    "링크 공유와 권한 설정",
    "지정한 계정만 초대하거나 링크를 가진 누구에게나 공개하세요. Starter에서는 열람만, Team과 Enterprise에서는 편집도 허용할 수 있습니다.",
  ],
  [
    History,
    "오프라인 편집과 버전 복원",
    "로그인한 편집자는 연결이 끊겨도 작업할 수 있습니다. 재연결 시 권한과 보드 버전이 유효하면 변경을 병합합니다. 소유자와 관리자는 저장한 버전을 복원할 수 있습니다.",
  ],
  [
    Download,
    "PNG와 SVG 내보내기",
    "회의 결과를 PNG 이미지로 저장해 채팅에 공유하거나, 확대해도 선명한 벡터 도형이 필요할 때 SVG로 내보내세요.",
  ],
] as const;

export function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.site}>
      <div className={s.top} role="navigation" aria-label="주 메뉴">
        <a href="/" className="brand">
          <BrandIcon size={28} />
          SyncCanvas
        </a>
        <div className={s.links}>
          <a href="/features">주요 기능</a>
          <a href="/guide">사용 가이드</a>
          <a href="/pricing">요금제</a>
          <a href="/docs">기술 문서</a>
        </div>
        <a href="/login">로그인</a>
        <a className={s.primary} href="/register">
          회원가입
        </a>
      </div>
      <main>{children}</main>
      <div className={s.bottom}>
        <span>SyncCanvas · 싱크캔버스</span>
        <a href="/features">주요 기능</a>
        <a href="/guide">사용 가이드</a>
        <a href="/pricing">요금제</a>
        <a href="/docs">기술 문서</a>
      </div>
    </div>
  );
}

export function Workshop() {
  return (
    <figure className={s.workshop}>
      <img
        src="/workshop.png"
        width="1890"
        height="1065"
        alt="SyncCanvas 편집기에서 좋았던 점, 아쉬웠던 점, 다음에 할 일로 나눈 스프린트 회고 보드"
      />
    </figure>
  );
}

export function FeatureList({ full = false }: { full?: boolean }) {
  return (
    <div className={s.grid}>
      {features.slice(0, full ? 6 : 3).map(([Icon, title, copy]) => (
        <div key={title}>
          <Icon size={26} />
          <h3>{title}</h3>
          <p>{copy}</p>
        </div>
      ))}
    </div>
  );
}

export function Landing() {
  return (
    <PublicLayout>
      <div className={s.hero}>
        <div className={s.cursor} aria-hidden="true">
          <MousePointer2 />
          지우
        </div>
        <div className={s.cursor} aria-hidden="true">
          <MousePointer2 />
          민준
        </div>
        <p className={s.kicker}>싱크캔버스 · 실시간 협업 화이트보드</p>
        <h1>
          우리 팀의 아이디어를
          <br />
          <span>
            한 보드에
            <svg
              viewBox="0 0 300 18"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path
                d="M4 14 Q130 -2 296 10"
                fill="none"
                stroke="#b4a8ff"
                strokeWidth="7"
                strokeLinecap="round"
              />
            </svg>
          </span>{" "}
          그려보세요
        </h1>
        <p>
          회의 중 떠오른 생각을 도형과 글로 옮기고, 동료의 커서를 따라가며
          <br className={s.wide} /> 함께 다듬는 온라인 화이트보드입니다.
        </p>
        <div className={s.actions}>
          <a className={s.primary} href="/?demo=1">
            가입 없이 체험하기 <ArrowRight size={18} />
          </a>
          <a href="/guide">사용 가이드 보기</a>
        </div>
        <Workshop />
      </div>
      <section className={s.section}>
        <h2>브레인스토밍부터 디자인 리뷰까지</h2>
        <FeatureList />
        <a className={s.more} href="/features">
          전체 기능 살펴보기 <ArrowRight size={17} />
        </a>
      </section>
      <section className={s.section}>
        <h2>자주 묻는 질문</h2>
        <details>
          <summary>계정 없이도 함께 그릴 수 있나요?</summary>
          <p>
            네. 데모에서 편집자로 시작한 뒤 공유 링크를 보내세요. 링크를 받은
            누구나 편집할 수 있고 보드는 생성 후 최대 2시간 동안 유지됩니다.
            민감한 정보는 넣지 마세요.
          </p>
        </details>
        <details>
          <summary>작업한 보드를 계속 보관하려면 어떻게 하나요?</summary>
          <p>
            무료로 회원가입하고 내 워크스페이스에서 새 보드를 만드세요. 체험
            보드는 계정에 자동으로 옮겨지지 않습니다.
          </p>
        </details>
        <details>
          <summary>회의 결과만 읽을 수 있게 공유할 수 있나요?</summary>
          <p>
            보드의 공유 설정에서 읽기 전용을 선택하세요. 특정 계정만 초대하거나
            링크가 있는 모든 사람에게 공개할 수 있습니다. 워크스페이스
            멤버에게는 기존 역할이 우선합니다.
          </p>
        </details>
      </section>
    </PublicLayout>
  );
}
