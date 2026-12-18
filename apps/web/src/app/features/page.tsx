import { FeatureList, PublicLayout } from "../marketing";
import s from "../marketing.module.css";
import { pageMetadata } from "../seo";
export const metadata = pageMetadata("/features", false);
export default function Features() {
  return (
    <PublicLayout>
      <div className={s.inner}>
        <p className={s.kicker}>SyncCanvas 주요 기능</p>
        <h1>함께 쓰는 온라인 화이트보드</h1>
        <p>
          아이디어를 모을 때는 같은 화면에서 함께 그리고, 비동기 리뷰가 필요할
          때는 객체에 댓글을 남기세요.
        </p>
        <FeatureList full />
        <section className={s.section}>
          <h2>누구와 어떻게 작업하시나요?</h2>
          <h3>한 번의 회의라면</h3>
          <p>
            가입 없이 데모 링크를 공유하세요. 모두가 실시간으로 그릴 수 있지만,
            2시간 후에는 보드가 사라집니다. 회의가 끝나기 전에 결과물을
            내보내세요.
          </p>
          <h3>계속 이어지는 프로젝트라면</h3>
          <p>
            워크스페이스에서 폴더별로 보드를 정리하세요. Starter에서는 소유자만
            편집하고 다른 사람은 열람할 수 있습니다. 여러 명이 편집하려면 Team
            또는 Enterprise를 선택하세요. 현재 결제는 시연용이며 실제로 청구되지
            않습니다.
          </p>
          <div className={s.actions}>
            <a className={s.primary} href="/guide">
              회고 보드 만들기
            </a>
            <a href="/pricing">요금제 비교</a>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
