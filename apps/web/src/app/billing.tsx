"use client";
import { BrandIcon } from "./brand-icon";
import { useEffect, useState } from "react";
import { ArrowLeft, FlaskConical } from "lucide-react";
import { message, request, sessionKey, type Account, type Space } from "./api";
import plans from "../../../api/src/plans.json";
import "./billing.css";

export { plans };
export type Plan = keyof typeof plans;
export const tiers = ["starter", "team", "enterprise"] as const;
export const money = (amount: number) => "₩" + amount.toLocaleString("ko-KR");
export function price(plan: Plan, annual: boolean, seats = plans[plan].seats) {
  const extra =
    plan === "team" ? (seats - plans.team.seats) * plans.team.extraMonthly : 0;
  const monthly = plans[plan].monthly + extra;
  const total = annual ? monthly * 12 * 0.8 : monthly;
  return {
    extra,
    total,
    perMonth: annual ? total / 12 : total,
    discount: annual ? monthly * 12 - total : 0,
  };
}
export function billingUrl(
  path: string,
  spaceId: string,
  annual: boolean,
  plan?: Plan,
  seats?: number,
) {
  const params = new URLSearchParams({ cycle: annual ? "annual" : "monthly" });
  if (spaceId) params.set("space", spaceId);
  if (seats) params.set("seats", String(seats));
  if (plan) params.set("plan", plan);
  return path + "?" + params;
}
export function useBilling() {
  const [account, setAccount] = useState<Account>(),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [chosen, setSeats] = useState<number>();
  const [id, setId] = useState(""),
    [annual, setAnnual] = useState(false),
    [plan, setPlan] = useState<Plan>("team");
  useEffect(() => {
    let active = true;
    async function load() {
      const params = new URLSearchParams(location.search);
      const target = params.get("plan");
      setPlan(tiers.find((t) => t === target) ?? "team");
      try {
        const me = sessionStorage.getItem(sessionKey)
          ? await request<Account>("/me")
          : undefined;
        if (!active) return;
        const wanted =
          params.get("space") || sessionStorage.getItem("sync.space");
        const space =
          me?.spaces.find((s) => s.id === wanted) ??
          (!params.has("space")
            ? (me?.spaces.find((s) => s.role === "OWNER") ?? me?.spaces[0])
            : undefined);
        if (me && params.has("space") && !space)
          throw Error("워크스페이스를 찾을 수 없습니다.");
        setAccount(me);
        setId(space?.id ?? "");
        const count = Number(params.get("seats"));
        if (
          Number.isInteger(count) &&
          count >= plans.team.seats &&
          count <= plans.team.maxSeats
        )
          setSeats(count);
        setAnnual(
          params.has("cycle")
            ? params.get("cycle") === "annual"
            : (space?.annual ?? false),
        );
      } catch (e) {
        if (active) setError(message(e));
      } finally {
        if (active) setReady(true);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);
  const space = account?.spaces.find((s) => s.id === id);
  const teamSeats =
    chosen ??
    Math.max(
      plans.team.seats,
      space?.plan === "team" ? space.seats : 0,
      (space?.used ?? 0) + (space?.reserved ?? 0),
    );
  function select(value: string) {
    setId(value);
    setSeats(undefined);
  }
  return {
    teamSeats,
    setSeats,
    account,
    space,
    id,
    select,
    annual,
    setAnnual,
    plan,
    ready,
    error,
  };
}
export function BillingHeader({
  back,
  label,
}: {
  back: string;
  label: string;
}) {
  return (
    <header>
      <a href="/" className="brand">
        <BrandIcon size={27} />
        SyncCanvas
      </a>
      <a href={back}>
        <ArrowLeft size={16} />
        {label}
      </a>
    </header>
  );
}
export function WorkspaceChoice({
  account,
  space,
  select,
}: {
  account?: Account;
  space?: Space;
  select: (id: string) => void;
}) {
  if (!account) return null;
  if (!space)
    return (
      <p>
        요금제를 적용하려면 <a href="/">워크스페이스를 생성하세요.</a>
      </p>
    );
  return (
    <div className="workspace-choice">
      <label htmlFor="billing-space">워크스페이스</label>
      <select
        id="billing-space"
        value={space.id}
        onChange={(e) => select(e.target.value)}
      >
        {account.spaces.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <p>
        소유자 {space.members.find((m) => m.role === "OWNER")?.username} · 현재
        요금제 {plans[space.plan].name}
      </p>
      {space.role !== "OWNER" && <p>소유자만 요금제를 변경할 수 있습니다.</p>}
    </div>
  );
}
export function DemoNotice() {
  return (
    <div className="demo-notice">
      <FlaskConical size={19} />
      <span>
        <b>모의 결제</b>실제 결제나 자동 청구는 이루어지지 않습니다.
      </span>
    </div>
  );
}
export function Cycle({
  disabled = false,
  annual,
  change,
}: {
  disabled?: boolean;
  annual: boolean;
  change: (value: boolean) => void;
}) {
  return (
    <div className="cycle" role="group" aria-label="결제 주기">
      <button
        type="button"
        disabled={disabled}
        aria-pressed={!annual}
        onClick={() => change(false)}
      >
        월간
      </button>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={annual}
        onClick={() => change(true)}
      >
        연간 <em>20% 할인</em>
      </button>
    </div>
  );
}
export function PlanArt({ plan }: { plan: Plan }) {
  const count = tiers.indexOf(plan) + 1;
  return (
    <svg className="plan-art" viewBox="0 0 88 76" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <g
          key={i}
          transform={"translate(0 " + (54 - 13 * i - (3 - count) * 5) + ")"}
        >
          <path
            d="M8 -4 L44 -19 80 -4 V2 Q80 5 76 7 L49 20 Q44 22 39 20 L12 7 Q8 5 8 2Z"
            fill="currentColor"
            opacity={i === count - 1 ? 1 : 0.48}
          />
          <path
            d="M12 -9 39 -22 Q44 -24 49 -22 L76 -9 Q84 -5 76 -1 L49 12 Q44 14 39 12 L12 -1 Q4 -5 12 -9Z"
            stroke="white"
            strokeWidth="1.6"
            fill="currentColor"
          />
          <path
            d="M12 -9 39 -22 Q44 -24 49 -22 L76 -9 Q84 -5 76 -1 L49 12 Q44 14 39 12 L12 -1 Q4 -5 12 -9Z"
            fill="white"
            opacity={i === count - 1 ? 0.17 : 0.55}
          />
          {i === count - 1 && (
            <path d="M33 -5 44 -10 55 -5 44 0Z" fill="white" />
          )}
        </g>
      ))}
    </svg>
  );
}
export function TeamSeats({
  disabled = false,
  seats,
  change,
}: {
  disabled?: boolean;
  seats: number;
  change: (n: number) => void;
}) {
  const { seats: base, maxSeats, extraMonthly } = plans.team;
  const [draft, setDraft] = useState<string>();
  return (
    <div className="seat-picker">
      <div className="row">
        <strong>편집 시트</strong>
        <div className="seat-step">
          <button
            type="button"
            aria-label="시트 빼기"
            disabled={disabled || seats <= base}
            onClick={() => change(seats - 1)}
          >
            −
          </button>
          <input
            type="number"
            disabled={disabled}
            aria-label="Team 편집 시트 수"
            value={draft ?? seats}
            min={base}
            max={maxSeats}
            onChange={(e) => {
              const n = e.currentTarget.valueAsNumber;
              setDraft(e.currentTarget.value);
              if (Number.isInteger(n) && n >= base && n <= maxSeats) change(n);
            }}
            onBlur={() => setDraft(undefined)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
          />
          <button
            type="button"
            aria-label="시트 추가"
            disabled={disabled || seats >= maxSeats}
            onClick={() => change(seats + 1)}
          >
            +
          </button>
        </div>
      </div>
      <p>
        기본 {base}석 포함 · 추가 1석당 월 {money(extraMonthly)}
      </p>
    </div>
  );
}
