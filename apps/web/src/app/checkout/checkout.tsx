"use client";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  CreditCard,
  LockKeyhole,
  PenLine,
} from "lucide-react";
import { message, request } from "../api";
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
  useBilling,
} from "../billing";

const sample = {
  payer: "김하늘",
  email: "demo@example.com",
  number: "4242 4242 4242 4242",
  expiry: "12/39",
  code: "123",
};
const blank = { payer: "", email: "", number: "", expiry: "", code: "" };
function digits(value: string, length: number) {
  return value.replace(/\D/g, "").slice(0, length);
}
export default function Checkout() {
  const billing = useBilling();
  const { account, space, annual, ready, plan: key, id } = billing;
  const plan = plans[key],
    seats = key === "team" ? billing.teamSeats : plan.seats,
    cost = price(key, annual, seats),
    paid = cost.total > 0;
  const [fields, setFields] = useState(blank),
    [agreed, agree] = useState(false),
    [busy, setBusy] = useState(false),
    [success, setSuccess] = useState(false),
    [error, setError] = useState("");
  const back = billingUrl(
    "/pricing",
    id,
    annual,
    undefined,
    key === "team" ? seats : undefined,
  );
  const blocked =
    account &&
    (!space || space.role !== "OWNER" || space.used + space.reserved > seats);
  function change(field: keyof typeof blank, value: string) {
    setError("");
    setFields((prev) => ({ ...prev, [field]: value }));
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || blocked || success || !agreed) return;
    if (!fields.payer.trim()) return setError("이름을 입력하세요.");
    if (
      paid &&
      (fields.number !== sample.number ||
        fields.expiry !== sample.expiry ||
        fields.code !== sample.code)
    )
      return setError(
        "예시 카드만 사용할 수 있습니다. 테스트 정보 채우기를 눌러 주세요.",
      );
    setBusy(true);
    setError("");
    try {
      if (space) {
        await request("/workspaces/" + space.id + "/demo-checkout", "POST", {
          plan: key,
          seats,
          annual: paid && annual,
        });
        sessionStorage.setItem("sync.space", space.id);
      }
      setFields(blank);
      setSuccess(true);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  const next = space ? "/dashboard" : "/?demo=1";
  return (
    <div className="billing">
      <BillingHeader back={back} label="요금제로 돌아가기" />
      <main className="checkout">
        <h1>{paid ? "결제하기" : "무료 요금제 신청"}</h1>
        <DemoNotice />
        {billing.error ? (
          <p role="alert">{billing.error}</p>
        ) : !ready ? (
          <p>주문 정보를 불러오는 중…</p>
        ) : (
          <>
            <form autoComplete="off" onSubmit={submit} className="order">
              <section className="billing-form">
                <div className="row">
                  <h2>주문자 정보</h2>
                  <button
                    type="button"
                    className="fill-demo"
                    disabled={busy}
                    onClick={() => {
                      setFields(sample);
                      setError("");
                    }}
                  >
                    <PenLine size={15} />
                    테스트 정보 채우기
                  </button>
                </div>
                <p>실제 개인정보나 카드 정보는 입력하지 마세요.</p>
                <fieldset disabled={busy}>
                  <label>
                    이름
                    <input
                      value={fields.payer}
                      onChange={(e) => change("payer", e.target.value)}
                      required
                      maxLength={60}
                      placeholder={sample.payer}
                    />
                  </label>
                  <label>
                    이메일
                    <input
                      value={fields.email}
                      onChange={(e) => change("email", e.target.value)}
                      type="email"
                      required
                      maxLength={254}
                      placeholder={sample.email}
                    />
                  </label>
                  {paid && (
                    <>
                      <h2>
                        <CreditCard size={20} />
                        테스트 카드
                      </h2>
                      <p>
                        아래 예시 값만 사용할 수 있으며 입력한 정보는 전송하거나
                        저장하지 않습니다.
                      </p>
                      <label>
                        카드 번호
                        <input
                          inputMode="numeric"
                          value={fields.number}
                          onChange={(e) =>
                            change(
                              "number",
                              digits(e.target.value, 16).replace(
                                /(.{4})(?=.)/g,
                                "$1 ",
                              ),
                            )
                          }
                          required
                          placeholder={sample.number}
                        />
                      </label>
                      <div className="pair">
                        <label>
                          유효기간 (MM/YY)
                          <input
                            inputMode="numeric"
                            required
                            value={fields.expiry}
                            onChange={(e) =>
                              change(
                                "expiry",
                                digits(e.target.value, 4).replace(
                                  /^(..)(.)/,
                                  "$1/$2",
                                ),
                              )
                            }
                            placeholder={sample.expiry}
                          />
                        </label>
                        <label>
                          보안 코드 (CVC)
                          <input
                            inputMode="numeric"
                            type="password"
                            required
                            autoComplete="off"
                            value={fields.code}
                            onChange={(e) =>
                              change("code", digits(e.target.value, 3))
                            }
                            placeholder={sample.code}
                          />
                        </label>
                      </div>
                    </>
                  )}
                </fieldset>
              </section>
              <section className="order-summary" inert={busy || success}>
                <h2>주문 요약</h2>
                <div className={"summary-plan tier-" + key}>
                  <PlanArt plan={key} />
                  <div>
                    <b>{plan.name}</b>
                    <p>편집 시트 {seats}석</p>
                  </div>
                  <a href={back}>변경</a>
                </div>
                <WorkspaceChoice
                  {...billing}
                  select={(value) => {
                    billing.select(value);
                    agree(false);
                    setError("");
                  }}
                />
                {key === "team" && (
                  <TeamSeats
                    seats={seats}
                    change={(n) => {
                      if (n !== seats) {
                        billing.setSeats(n);
                        agree(false);
                        setError("");
                      }
                    }}
                  />
                )}
                {key === "starter" && (
                  <p>
                    소유자만 편집할 수 있습니다. 기존 편집 링크도 열람 전용으로
                    변경됩니다.
                  </p>
                )}
                {!account && (
                  <p className="guest">
                    비로그인 체험입니다. 워크스페이스에 적용하려면{" "}
                    <a
                      href={
                        "/?checkout=" +
                        key +
                        "&cycle=" +
                        (annual ? "annual" : "monthly") +
                        (key === "team" ? "&seats=" + seats : "")
                      }
                    >
                      로그인
                    </a>
                    하세요.
                  </p>
                )}
                {paid && (
                  <Cycle
                    annual={annual}
                    change={(value) => {
                      billing.setAnnual(value);
                      agree(false);
                    }}
                  />
                )}
                <div className="row">
                  <span>
                    {paid && annual ? "기본 요금 × 12개월" : "기본 요금"}
                  </span>
                  <b>{money(plan.monthly * (annual ? 12 : 1))}</b>
                </div>
                {cost.extra > 0 && (
                  <div className="row">
                    <span>
                      추가 {seats - plans.team.seats}석
                      {annual ? " × 12개월" : ""}
                    </span>
                    <b>{money(cost.extra * (annual ? 12 : 1))}</b>
                  </div>
                )}
                {cost.discount > 0 && (
                  <div className="row discount">
                    <span>연간 할인 (20%)</span>
                    <b>−{money(cost.discount)}</b>
                  </div>
                )}
                <div className="row total">
                  <strong>모의 결제 금액</strong>
                  <b>{money(cost.total)}</b>
                </div>
                {blocked ? (
                  <p role="alert">
                    {space && space.used + space.reserved > seats
                      ? "사용 및 예약 중인 시트가 요금제 한도를 초과합니다."
                      : "소유한 워크스페이스를 선택하세요."}
                  </p>
                ) : (
                  <>
                    <label className="agreement">
                      <input
                        type="checkbox"
                        required
                        checked={agreed}
                        onChange={(e) => agree(e.target.checked)}
                      />
                      {space
                        ? "주문 내용과 워크스페이스 시트 변경에 동의합니다."
                        : "주문 내용을 확인하고 모의 결제에 동의합니다."}
                    </label>
                    {error && <p role="alert">{error}</p>}
                    <button
                      className="primary purchase"
                      disabled={busy || success}
                    >
                      {busy
                        ? "처리 중…"
                        : paid
                          ? money(cost.total) + " 결제하기"
                          : "무료로 시작하기"}
                      <ArrowRight size={18} />
                    </button>
                    <div className="no-charge">
                      <LockKeyhole size={15} />
                      실제 청구 금액 0원 · 자동 결제 없음
                    </div>
                  </>
                )}
              </section>
            </form>
            {success && (
              <dialog
                className="purchase-success"
                aria-labelledby="success-title"
                ref={(el) => {
                  if (el && !el.open) el.showModal();
                }}
                onCancel={(e) => {
                  e.preventDefault();
                  location.replace(next);
                }}
              >
                <div className="success-mark">
                  <Check size={34} />
                </div>
                <h2 id="success-title">구매 성공</h2>
                <p>
                  {space
                    ? space.name + "에 " + plan.name + " 요금제를 적용했습니다."
                    : plan.name + " 모의 결제가 완료되었습니다."}
                </p>
                <p>편집 시트 {seats}석 · 실제 청구 금액 0원</p>
                <button
                  className="primary purchase"
                  onClick={() => location.replace(next)}
                >
                  {space ? "워크스페이스로 이동" : "데모 보드 체험하기"}
                  <ArrowRight size={18} />
                </button>
              </dialog>
            )}
          </>
        )}
      </main>
    </div>
  );
}
