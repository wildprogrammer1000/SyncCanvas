import { PublicLayout, Workshop } from "../marketing";
import s from "../marketing.module.css";
import { pageMetadata } from "../seo";
export const metadata = pageMetadata("/guide", false);
const steps = [
  [
    "보드 열기",
    "잠깐 연습하려면 데모에서 편집자로 시작하세요. 다음 회의에도 같은 보드를 쓰려면 먼저 로그인한 뒤 워크스페이스에서 ‘새 보드’를 누르고 이름을 입력해 ‘만들기’를 선택하세요.",
  ],
  [
    "회고 주제 세 개 배치하기",
    "하단 도구에서 사각형을 선택하고 보드를 클릭하세요. 색상과 크기를 조절한 뒤 텍스트 도구로 ‘좋았던 점’, ‘아쉬웠던 점’, ‘다음에 할 일’을 적으세요. 여러 요소를 Shift로 선택하고 프레임으로 묶으면 한 번에 옮길 수 있습니다.",
  ],
  [
    "참여자 초대하기",
    "오른쪽 위 ‘공유’를 누르세요. 데모에서는 링크를 복사해 전달하면 됩니다. 일반 보드는 소유자나 관리자가 공유 링크를 켜고 ‘초대받은 사용자’에 동료의 아이디를 추가합니다. 함께 작성하려면 편집 가능한 요금제에서 ‘편집 가능’을 선택하세요.",
  ],
  [
    "각자 아이디어를 적고 검토하기",
    "각 열 아래에 의견을 하나씩 적으세요. Space를 누른 채 드래그하면 화면이 이동하고 Shift + 1로 전체 내용을 볼 수 있습니다. 더 논의할 항목을 선택한 뒤 댓글에서 담당자를 멘션하세요.",
  ],
  [
    "회의 결과 남기기",
    "‘다음에 할 일’에 담당자와 기한을 적으세요. 오른쪽 위 ‘내보내기’에서 PNG 또는 SVG를 선택합니다. 일반 보드의 편집 멤버라면 ‘버전 기록’에서 회의 날짜로 버전을 저장해 두세요.",
  ],
];
export default function Guide() {
  return (
    <PublicLayout>
      <div className={s.inner}>
        <p className={s.kicker}>SyncCanvas 사용 가이드</p>
        <h1>온라인 팀 회고 보드 만들기</h1>
        <p>
          지난 작업을 세 가지 주제로 나눠 돌아보고, 다음 회의에서 확인할 일까지
          정리해 보세요.
        </p>
        <Workshop />
        <ol className={s.steps}>
          {steps.map(([title, copy], i) => (
            <li key={title}>
              <h2>
                <span>{i + 1}</span>
                {title}
              </h2>
              <p>{copy}</p>
            </li>
          ))}
        </ol>
        <div className={s.actions}>
          <a href="/?demo=1" className={s.primary}>
            데모에서 연습하기
          </a>
          <a href="/register">무료 계정 만들기</a>
        </div>
      </div>
    </PublicLayout>
  );
}
