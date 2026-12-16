import { descendants } from "./frames";
import { Frame, Ungroup } from "lucide-react";
import type { mountBoard } from "./board";
import { fonts, corner, type Shape } from "./geometry";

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
    s.type === "frame" && !excluded.has(s.id)
      ? [{ id: s.id, index: i + 1 }]
      : [],
  );
  const font = first.font ?? "system";
  return (
    <div className="shape-fields">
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
          상위 프레임
          <select
            value={first.parent ?? ""}
            onChange={(e) => engine.reparent(e.target.value)}
          >
            <option value="">없음</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                프레임 {p.index}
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
