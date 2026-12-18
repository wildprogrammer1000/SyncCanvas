"use client";
import { ArrowRight, Check, Users } from "lucide-react";
import {
  BillingHeader,
  Cycle,
  TeamSeats,
  DemoNotice,
  WorkspaceChoice,
  PlanArt,
  billingUrl,
  money,
  plans,
  price,
  tiers,
  useBilling,
} from "../billing";

const descriptions = {
  starter: "혼자 작업하고 열람 링크로 공유하는 개인",
  team: "인원에 맞춰 편집 시트를 늘리는 팀",
  enterprise: "많은 구성원이 한 공간에서 협업하는 조직",
};

export default function Pricing() {
  const billing = useBilling();
  const { space, account, annual, ready, error } = billing;
  return (
    <div className="billing">
      <BillingHeader
        back={account ? "/dashboard" : "/login"}
        label={account ? "내 보드" : "로그인"}
      />
      <main className="pricing">
        <h1>우리 팀에 맞는 요금제</h1>
        <p>
          워크스페이스별 요금입니다. 열람자와 보드 게스트는 시트를 사용하지
          않아요.
        </p>
        <Cycle disabled={!ready} annual={annual} change={billing.setAnnual} />
        <DemoNotice />
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <>
            <WorkspaceChoice {...billing} />
            <div className="plans">
              {tiers.map((key) => {
                const plan = plans[key],
                  seats = key === "team" ? billing.teamSeats : plan.seats,
                  cost = price(key, annual, seats);
                const current =
                  space?.plan === key &&
                  space.seats === seats &&
                  (key === "starter" || annual === space.annual);
                const over = space && space.used + space.reserved > seats;
                const blocked =
                  (!!account && space?.role !== "OWNER") || over || current;
                const action = current
                  ? "현재 요금제"
                  : over
                    ? "시트 한도 초과"
                    : blocked
                      ? "소유자만 변경 가능"
                      : key === "starter"
                        ? "무료로 시작하기"
                        : space?.plan === key
                          ? "변경하기"
                          : plan.name + " 선택";
                return (
                  <article className={"plan tier-" + key} key={key}>
                    <div className="plan-title">
                      <PlanArt plan={key} />
                      {key === "team" && <strong>추천</strong>}
                    </div>
                    <h2>{plan.name}</h2>
                    <p>{descriptions[key]}</p>
                    <div className="price">
                      {money(cost.perMonth)}
                      <span> / 월</span>
                    </div>
                    <p className="period">
                      {!cost.total
                        ? "기간 제한 없이 무료"
                        : annual
                          ? "연 " + money(cost.total) + " 일시 결제"
                          : "매월 " + money(cost.total)}
                    </p>
                    {!ready || blocked ? (
                      <button className="plan-action" disabled>
                        {ready ? action : "불러오는 중…"}
                      </button>
                    ) : (
                      <a
                        className="plan-action"
                        href={billingUrl(
                          "/checkout",
                          billing.id,
                          annual,
                          key,
                          key === "team" ? seats : undefined,
                        )}
                      >
                        {action}
                        <ArrowRight size={17} />
                      </a>
                    )}
                    {key === "team" ? (
                      <TeamSeats
                        disabled={!ready}
                        seats={seats}
                        change={billing.setSeats}
                      />
                    ) : (
                      <div className="seat-picker fixed-seats">
                        <div className="row">
                          <strong>편집 시트</strong>
                          <b>
                            <Users size={16} />
                            {seats}석
                          </b>
                        </div>
                        <p>
                          {key === "starter"
                            ? "개인용 · 추가 시트 없음"
                            : "기본 " + seats + "석 포함 · 정액제"}
                        </p>
                      </div>
                    )}
                    <ul>
                      <li>
                        <Check />
                        {key === "starter"
                          ? "소유자만 편집"
                          : "실시간 공동 편집"}
                      </li>
                      <li>
                        <Check />
                        워크스페이스 및 폴더 관리
                      </li>
                      <li>
                        <Check />
                        {key === "starter"
                          ? "열람 전용 초대 및 링크 공유"
                          : "역할별 권한과 보드 공유"}
                      </li>
                    </ul>
                  </article>
                );
              })}
            </div>
            <section className="faq">
              <h2>자주 묻는 질문</h2>
              <details>
                <summary>시트는 어떻게 계산하나요?</summary>
                <p>
                  Starter는 소유자만 편집할 수 있습니다. Team과 Enterprise에서는
                  소유자, 관리자, 편집자는 한 명당 한 석을 사용합니다. 관리자와
                  편집자 초대는 수락 전에도 시트를 예약하며, 취소하거나 거절하면
                  반환됩니다.
                </p>
              </details>
              <details>
                <summary>요금제를 변경하면 보드가 사라지나요?</summary>
                <p>
                  보드와 멤버는 유지됩니다. 사용 및 예약 중인 시트 수보다 작은
                  요금제로 바꾸려면 먼저 시트를 비워 주세요. Starter로 변경하면
                  기존 편집 링크도 열람 전용으로 바뀝니다.
                </p>
              </details>
              <details>
                <summary>실제 비용이 발생하나요?</summary>
                <p>
                  모든 금액은 체험용입니다. 결제 대행사에 연결되지 않으며
                  로그인한 소유자의 워크스페이스에는 선택한 요금제와 시트 한도가
                  적용됩니다.
                </p>
              </details>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
