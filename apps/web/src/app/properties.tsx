import { automatic } from "./auto-layout";
import { container, descendants } from "./frames";
import { Frame, Ungroup } from "lucide-react";
import type { mountBoard } from "./board";
import { type Constraint, fonts, corner, type Shape } from "./geometry";

function Numeric({
  label,
  value,
  max,
  apply,
}: {
  label: string;
  value: number | undefined;
  max: number;
  apply: (n: number) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={0}
        max={max}
        key={value ?? "mixed"}
        placeholder="혼합"
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === "Escape")
            e.currentTarget.value = e.currentTarget.defaultValue;
          if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const input = e.currentTarget;
          if (!Number.isFinite(input.valueAsNumber)) {
            input.value = input.defaultValue;
            return;
          }
          const next = Math.min(
            max,
            Math.max(0, Math.round(input.valueAsNumber)),
          );
          input.value = String(next);
          if (next !== value) apply(next);
        }}
      />
    </label>
  );
}
export function Properties({
  items,
  all,
  engine,
}: {
  items: Shape[];
  all: Shape[];
  engine: ReturnType<typeof mountBoard>;
}) {
  const first = items[0]!;
  const shared = (get: (s: Shape) => number) =>
    items.every((s) => get(s) === get(first)) ? get(first) : undefined;
  const siblings = items.every(
    (s) => (s.parent || "") === (first.parent || ""),
  );
  const excluded = new Set(
    descendants(
      all,
      items.map((s) => s.id),
    ).map((s) => s.id),
  );
  const parents = all.flatMap((s, i) =>
    container(s) && !excluded.has(s.id)
      ? [
          {
            id: s.id,
            label:
              s.name || (s.type === "frame" ? "프레임 " : "그룹 ") + (i + 1),
          },
        ]
      : [],
  );
  const parent = all.find((s) => s.id === first.parent);
  const single = items.length === 1;
  const font = first.font ?? "system";
  return (
    <div className="shape-fields">
      {siblings &&
        parent?.type === "frame" &&
        (!parent.layout || parent.layout === "none") &&
        (["horizontal", "vertical"] as const).map((axis) => {
          const x = axis === "horizontal";
          return (
            <label key={axis}>
              {x ? "가로 제약" : "세로 제약"}
              <select
                value={first[axis] ?? "start"}
                onChange={(e) =>
                  engine.style({ [axis]: e.target.value as Constraint })
                }
              >
                <option value="start">{x ? "왼쪽" : "위쪽"}</option>
                <option value="end">{x ? "오른쪽" : "아래쪽"}</option>
                <option value="both">{x ? "좌우 고정" : "상하 고정"}</option>
                <option value="center">가운데</option>
                <option value="scale">비율 유지</option>
              </select>
            </label>
          );
        })}

      {siblings && !automatic(first) && (
        <button onClick={engine.autoLayout} title="Shift + A">
          자동 레이아웃 추가
        </button>
      )}
      {single &&
        (automatic(first) || automatic(parent)) &&
        (["sizingX", "sizingY"] as const).map((axis) => (
          <label key={axis}>
            {axis === "sizingX" ? "가로 크기" : "세로 크기"}
            <select
              value={first[axis] ?? "fixed"}
              onChange={(e) => engine.style({ [axis]: e.target.value })}
            >
              <option value="fixed">고정</option>
              {automatic(first) && <option value="hug">내용 맞춤</option>}
              {automatic(parent) && <option value="fill">채우기</option>}
            </select>
          </label>
        ))}
      {single && automatic(first) && (
        <>
          <label>
            자동 배치
            <select
              value={first.layout}
              onChange={(e) =>
                engine.style({ layout: e.target.value as Shape["layout"] })
              }
            >
              <option value="none">해제</option>
              <option value="row">가로</option>
              <option value="column">세로</option>
              <option value="grid">그리드</option>
            </select>
          </label>
          <label>
            정렬 방식
            <select
              value={first.align ?? "start"}
              onChange={(e) =>
                engine.style({ align: e.target.value as Shape["align"] })
              }
            >
              <option value="start">시작</option>
              <option value="center">중앙</option>
              <option value="end">끝</option>
            </select>
          </label>
          <Numeric
            label="객체 간격"
            value={first.gap ?? 8}
            max={2048}
            apply={(gap) => engine.style({ gap })}
          />
          <Numeric
            label="내부 여백"
            value={first.padding ?? 12}
            max={2048}
            apply={(padding) => engine.style({ padding })}
          />
          {first.layout === "grid" ? (
            <Numeric
              label="열 개수"
              value={first.columns ?? 2}
              max={100}
              apply={(columns) =>
                engine.style({ columns: Math.max(1, columns) })
              }
            />
          ) : (
            <label>
              줄바꿈
              <input
                type="checkbox"
                checked={!!first.wrap}
                onChange={(e) => engine.style({ wrap: e.target.checked })}
              />
            </label>
          )}
        </>
      )}
      {single && container(first) && (
        <>
          <label>
            레이어 이름
            <input
              key={first.name}
              maxLength={80}
              defaultValue={first.name ?? ""}
              placeholder={first.type === "group" ? "그룹" : "프레임"}
              onBlur={(e) => engine.style({ name: e.target.value.trim() })}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
          </label>
          {first.type === "frame" && (
            <>
              <label>
                화면 규격
                <select
                  value=""
                  onChange={(e) => {
                    const [w, h] = e.target.value.split("x").map(Number);
                    if (w && h) engine.size(w, h);
                  }}
                >
                  <option value="">직접 지정</option>
                  <option value="390x844">모바일 390 × 844</option>
                  <option value="430x932">대형 모바일 430 × 932</option>
                  <option value="768x1024">태블릿 768 × 1024</option>
                  <option value="1440x1024">데스크톱 1440 × 1024</option>
                  <option value="1920x1080">Full HD · 발표 1920 × 1080</option>
                </select>
              </label>
              <Numeric
                label="너비"
                max={32768}
                value={Math.round(first.w)}
                apply={(w) => engine.size(Math.max(1, w), first.h)}
              />
              <Numeric
                label="높이"
                max={32768}
                value={Math.round(first.h)}
                apply={(h) => engine.size(first.w, Math.max(1, h))}
              />
              <button onClick={engine.fitContents}>내용에 맞추기</button>
              <label>
                내용 자르기
                <input
                  type="checkbox"
                  checked={!!first.clip}
                  onChange={(e) => engine.style({ clip: e.target.checked })}
                />
              </label>
              <label>
                테두리
                <input
                  type="checkbox"
                  checked={first.stroke !== false}
                  onChange={(e) => engine.style({ stroke: e.target.checked })}
                />
              </label>
              <label>
                배경 채우기
                <input
                  type="checkbox"
                  checked={!!first.fill}
                  onChange={(e) =>
                    engine.style({ fill: e.target.checked ? "#ffffff" : "" })
                  }
                />
              </label>
              {first.fill && (
                <label>
                  배경색
                  <input
                    type="color"
                    value={first.fill}
                    onChange={(e) => engine.style({ fill: e.target.value })}
                  />
                </label>
              )}
            </>
          )}
        </>
      )}
      {items.every((s) => s.type === "text") && (
        <label>
          폰트
          <select
            value={
              items.every((s) => (s.font ?? "system") === font) ? font : ""
            }
            onChange={(e) =>
              engine.style({ font: e.target.value as keyof typeof fonts })
            }
          >
            <option value="" disabled hidden>
              혼합
            </option>
            {Object.entries(fonts).map(([key, [label, family]]) => (
              <option key={key} value={key} style={{ fontFamily: family }}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <Numeric
        label="불투명도 (%)"
        max={100}
        value={shared((s) => Math.round((s.opacity ?? 1) * 100))}
        apply={(n) => engine.style({ opacity: n / 100 })}
      />
      {items.every((s) => ["rect", "frame", "image"].includes(s.type)) && (
        <Numeric
          label="모서리 반경 (px)"
          max={Math.floor(
            Math.max(...items.map((s) => Math.min(s.w, s.h) / 2)),
          )}
          value={shared((s) => Math.floor(corner(s)))}
          apply={(radius) => engine.style({ radius })}
        />
      )}
      {siblings && parents.length > 0 && (
        <label>
          {parent?.type === "group" ? "상위 그룹" : "상위 프레임"}
          <select
            value={first.parent ?? ""}
            onChange={(e) => engine.reparent(e.target.value)}
          >
            <option value="">없음</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {siblings && (
        <div>
          {!(first.type === "frame" && items.length === 1) && (
            <button onClick={engine.frameSelection} title="Ctrl/⌘ + Alt + G">
              <Frame size={15} />
              프레임 만들기
            </button>
          )}
          {first.type === "frame" && items.length === 1 ? (
            <button onClick={engine.unframe}>
              <Ungroup size={15} />
              프레임 해제
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
