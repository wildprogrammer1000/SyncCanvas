import { usedFonts } from "./text-styles";
import { flags } from "./frames";
import { useState, useEffect } from "react";
import { fonts, fontFamily, type Shape, type Typography } from "./geometry";
import { catalog, loadFont, face, fontStatus, weight } from "./webfonts";
import { layoutText, sizeOf } from "./typography";
import type { mountBoard } from "./board";
type Engine = ReturnType<typeof mountBoard>;
const ids = Object.keys(catalog) as (keyof typeof catalog)[];
export function TypePanel({
  items,
  all,
  engine,
}: {
  items: Shape[];
  all: Shape[];
  engine: Engine;
}) {
  const s = items[0]!;
  const [query, search] = useState(""),
    [ko, filter] = useState(false),
    [open, show] = useState(false);
  const matches = ids.filter(
    (id) =>
      (!ko || catalog[id].korean) &&
      (
        fonts[id][0] +
        (id === "noto" ? "고딕" : id === "code" ? "고정폭" : "명조")
      )
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  useEffect(() => () => engine.previewFont(), [engine]);
  function shared(get: (s: Shape) => string | number) {
    const first = get(s);
    return items.every((t) => get(t) === first) ? first : "";
  }
  const patch = engine.typography;
  const current = String(shared((t) => t.font ?? "system"));
  const status = fontStatus(s, s.text);
  const min = Math.max(...items.map((t) => face(t.font)?.min ?? 100)),
    max = Math.min(...items.map((t) => face(t.font)?.max ?? 900));
  function select(
    label: string,
    key: keyof Typography,
    options: Record<string, string>,
    fallback: string,
  ) {
    return (
      <label>
        {label}
        <select
          aria-label={label}
          value={shared((t) => String(t[key] ?? fallback))}
          onChange={(e) => patch({ [key]: e.target.value })}
        >
          <option disabled hidden value="">
            혼합
          </option>
          {Object.entries(options).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function numeric(
    label: string,
    key: keyof Typography | "w" | "h",
    fallback: number,
    low = 0,
    high = 4096,
    presets?: number[],
  ) {
    const v = shared((t) =>
      key === "size"
        ? +sizeOf(t).toFixed(2)
        : key === "weight"
          ? weight(t)
          : Number(t[key] ?? fallback),
    );
    return (
      <label>
        {label}
        <input
          aria-label={label}
          type="number"
          key={String(v)}
          defaultValue={v}
          placeholder="혼합"
          min={low}
          max={high}
          step="any"
          list={presets ? key : undefined}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.value = String(v);
            if (["Enter", "Escape"].includes(e.key)) e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const n = e.target.valueAsNumber;
            if (!Number.isFinite(n)) {
              e.target.value = String(v);
              return;
            }
            const value = Math.max(low, Math.min(high, n));
            e.target.value = String(value);
            if (value !== v) patch({ [key]: value });
          }}
        />
        {presets && (
          <datalist id={key}>
            {presets.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        )}
      </label>
    );
  }
  function choose(font: string) {
    engine.previewFont();
    patch({ font });
    show(false);
    search("");
  }
  return (
    <section className="type-panel">
      <strong>타이포그래피</strong>
      <label>
        폰트
        <select
          aria-label="폰트"
          value={current}
          onChange={(e) => choose(e.target.value)}
        >
          <option disabled hidden value="">
            혼합
          </option>
          {current && !face(current) && (
            <option value={current}>
              {Object.hasOwn(fonts, current)
                ? fonts[current as keyof typeof fonts][0]
                : current}
            </option>
          )}
          {ids.map((id) => (
            <option key={id} value={id}>
              {fonts[id][0]}
            </option>
          ))}
        </select>
      </label>
      {status && (
        <small role="status">
          {status}
          {status.includes("실패") && (
            <button onClick={() => void loadFont(s, true)}>다시 시도</button>
          )}
        </small>
      )}
      <details
        open={open}
        onToggle={(e) => {
          show(e.currentTarget.open);
          if (!e.currentTarget.open) engine.previewFont();
        }}
        onMouseLeave={() => engine.previewFont()}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) engine.previewFont();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            e.preventDefault();
            show(false);
            engine.previewFont();
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            e.stopPropagation();
            const buttons = Array.from(
              e.currentTarget.querySelectorAll("button"),
            );
            const i = buttons.indexOf(e.target as HTMLButtonElement);
            buttons[
              i === -1 && e.key === "ArrowUp"
                ? buttons.length - 1
                : (i + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) %
                  buttons.length
            ]?.focus();
          }
        }}
      >
        <summary>서체 검색 · 미리보기</summary>
        <input
          type="search"
          placeholder="이름 또는 분류"
          aria-label="서체 검색"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches[0] && !e.nativeEvent.isComposing)
              choose(matches[0]);
          }}
        />
        <label>
          한글 지원만
          <input
            type="checkbox"
            checked={ko}
            onChange={(e) => filter(e.target.checked)}
          />
        </label>
        {open &&
          matches.map((id) => (
            <button
              key={id}
              onFocus={() => engine.previewFont(id)}
              onMouseEnter={() => engine.previewFont(id)}
              onMouseLeave={() => engine.previewFont()}
              onClick={() => choose(id)}
              style={{ fontFamily: fontFamily({ font: id }) }}
            >
              {fonts[id][0]} · 가나다 Aa
            </button>
          ))}
        {!matches.length && <small>검색 결과 없음</small>}
      </details>
      {numeric(
        "글자 크기",
        "size",
        24,
        1,
        1024,
        [12, 14, 16, 18, 20, 24, 32, 48, 64, 96],
      )}
      {numeric(
        "굵기",
        "weight",
        400,
        min,
        max,
        [100, 200, 300, 400, 500, 600, 700, 800, 900].filter(
          (n) => n >= min && n <= max,
        ),
      )}
      <details>
        <summary>가변 굵기 · 고급 조판</summary>
        <label>
          굵기 축
          <input
            type="range"
            min={min}
            max={max}
            defaultValue={weight(s)}
            key={weight(s)}
            onPointerUp={(e) =>
              patch({ weight: e.currentTarget.valueAsNumber })
            }
            onKeyUp={(e) => patch({ weight: e.currentTarget.valueAsNumber })}
          />
        </label>
        <button onClick={() => patch({ weight: 400, italic: false })}>
          굵기·기울임 초기화
        </button>
        {items.every((t) => t.font === "noto" || t.font === "myeongjo") &&
          select("커닝", "kerning", { normal: "적용", none: "해제" }, "normal")}
        <label>
          텍스트 배율
          <select
            aria-label="텍스트 배율"
            value=""
            onChange={(e) => engine.scaleText(+e.target.value)}
          >
            <option disabled value="">
              선택
            </option>
            {[50, 75, 125, 150, 200].map((n) => (
              <option key={n} value={n / 100}>
                {n}%
              </option>
            ))}
          </select>
        </label>
      </details>
      {items.every((t) => face(t.font)?.italic) && (
        <label>
          기울임
          <input
            type="checkbox"
            checked={!!s.italic}
            onChange={(e) => patch({ italic: e.target.checked })}
          />
        </label>
      )}
      {select(
        "상자",
        "box",
        { width: "자동 너비", height: "자동 높이", fixed: "고정 크기" },
        "width",
      )}
      {s.box &&
        s.box !== "width" &&
        s.sizingX !== "fill" &&
        numeric("상자 너비", "w", 120, 1, 32768)}
      {s.box === "fixed" && (
        <>
          {numeric("상자 높이", "h", 32, 1, 32768)}
          <label>
            넘침 자르기
            <input
              type="checkbox"
              checked={!!s.crop}
              onChange={(e) => patch({ crop: e.target.checked })}
            />
          </label>
          {layoutText(s).overflow && <small>텍스트가 상자를 벗어납니다.</small>}
        </>
      )}
      {select(
        "가로 정렬",
        "justify",
        { left: "왼쪽", center: "가운데", right: "오른쪽", justify: "양쪽" },
        "left",
      )}
      {select(
        "세로 정렬",
        "valign",
        { top: "위", middle: "중앙", bottom: "아래" },
        "top",
      )}
      {select(
        "장식",
        "decoration",
        { none: "없음", underline: "밑줄", "line-through": "취소선" },
        "none",
      )}
      {select(
        "행간 단위",
        "lineUnit",
        { auto: "자동", px: "px", "%": "%" },
        "auto",
      )}
      {s.lineUnit &&
        s.lineUnit !== "auto" &&
        numeric("행간", "line", s.lineUnit === "%" ? 150 : sizeOf(s) * 1.5, 1)}
      {select("자간 단위", "trackingUnit", { px: "px", "%": "%" }, "px")}
      {numeric("자간", "tracking", 0, -50, 512)}
      <details>
        <summary>문단과 말줄임</summary>
        {numeric("문단 간격", "paragraph", 0)}
        {numeric("첫 줄 들여쓰기", "indent", 0)}
        {select(
          "목록",
          "list",
          { none: "없음", bullet: "글머리표", number: "번호" },
          "none",
        )}
        {numeric("최대 줄 수", "limit", 0)}
        <small>0은 제한 없음 · 생략한 원문은 유지됩니다.</small>
      </details>
      <StyleLibrary s={s} all={all} engine={engine} />
      {items.length === 1 && <RangePanel key={s.text} s={s} engine={engine} />}
    </section>
  );
}

function RangePanel({ s, engine }: { s: Shape; engine: Engine }) {
  const [[start, end], setRange] = useState<[number, number]>([0, 0]);
  const [url, setUrl] = useState("");
  const apply = (patch: Typography) => engine.formatRange(s, start, end, patch);
  const valid = /^https?:\/\/[^\s]+$/i.test(url);
  return (
    <details>
      <summary>부분 서식</summary>
      <textarea
        readOnly
        aria-label="서식 범위"
        value={s.text}
        onSelect={(e) =>
          setRange([
            e.currentTarget.selectionStart,
            e.currentTarget.selectionEnd,
          ])
        }
      />
      {start === end ? (
        <small>위 문장에서 꾸밀 부분을 드래그하세요.</small>
      ) : (
        <>
          <small>선택: {s.text.slice(start, end)}</small>
          <label>
            부분 서체
            <select
              aria-label="부분 서체"
              value=""
              onChange={(e) => apply({ font: e.target.value })}
            >
              <option disabled value="">
                선택
              </option>
              {ids.map((id) => (
                <option key={id} value={id}>
                  {fonts[id][0]}
                </option>
              ))}
            </select>
          </label>
          <label>
            부분 크기
            <input
              type="number"
              min={1}
              max={1024}
              onBlur={(e) => {
                if (e.target.value && e.target.validity.valid)
                  apply({ size: e.target.valueAsNumber });
              }}
            />
          </label>
          <label>
            부분 굵기
            <select
              aria-label="부분 굵기"
              value=""
              onChange={(e) => apply({ weight: +e.target.value })}
            >
              <option value="" disabled>
                선택
              </option>
              {[300, 400, 500, 600, 700].map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
          </label>
          <label>
            부분 색상
            <input
              type="color"
              defaultValue={s.color}
              onChange={(e) => apply({ color: e.target.value })}
            />
          </label>
          <label>
            부분 장식
            <select
              aria-label="부분 장식"
              value=""
              onChange={(e) =>
                apply({
                  decoration: e.target.value as Typography["decoration"],
                })
              }
            >
              <option disabled value="">
                선택
              </option>
              <option value="underline">밑줄</option>
              <option value="line-through">취소선</option>
              <option value="none">없음</option>
            </select>
          </label>
          <input
            aria-label="링크 주소"
            type="url"
            placeholder="https://"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button disabled={!valid} onClick={() => apply({ link: url })}>
            링크 연결
          </button>
          <button onClick={() => apply({ link: "" })}>링크 해제</button>
          <button
            onClick={() =>
              apply(
                Object.fromEntries(
                  [
                    "font",
                    "size",
                    "weight",
                    "color",
                    "decoration",
                    "italic",
                    "link",
                  ].map((k) => [k, null]),
                ),
              )
            }
          >
            부분 서식 지우기
          </button>
        </>
      )}
    </details>
  );
}

function StyleLibrary({
  s,
  all,
  engine,
}: {
  s: Shape;
  all: Shape[];
  engine: Engine;
}) {
  const [name, setName] = useState(""),
    [open, setOpen] = useState(false);
  const styles = engine.textStyles(),
    linked = styles.find((t) => t.id === s.styleId);
  const counts = new Map<string, number>();
  if (open) {
    const { hidden, locked } = flags(all);
    for (const item of all)
      if (item.type === "text" && !hidden.has(item.id) && !locked.has(item.id))
        for (const id of usedFonts(item))
          counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return (
    <>
      <details>
        <summary>보드 스타일{linked ? " · " + linked.name : ""}</summary>
        <label>
          스타일 적용
          <select
            aria-label="스타일 적용"
            value={linked?.id ?? ""}
            onChange={(e) => engine.applyTextStyle(e.target.value)}
          >
            <option value="">연결 없음</option>
            {styles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        {linked && (
          <>
            <button
              onClick={() => engine.saveTextStyle(linked.name, linked.id)}
            >
              연결된 텍스트 일괄 갱신
            </button>
            <button onClick={() => engine.applyTextStyle("")}>
              스타일 연결 해제
            </button>
          </>
        )}
        <input
          aria-label="스타일 이름"
          placeholder="제목 · 본문 · 캡션"
          type="text"
          maxLength={64}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          disabled={!name.trim()}
          onClick={() => {
            engine.saveTextStyle(name);
            setName("");
          }}
        >
          현재 서식으로 만들기
        </button>
      </details>
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>사용 서체 · 일괄 대체</summary>
        <small>숨김·잠금 제외 · 부분 서식 포함</small>
        {[...counts].map(([id, n]) => (
          <label key={id}>
            {Object.hasOwn(fonts, id)
              ? fonts[id as keyof typeof fonts][0]
              : "누락: " + id}{" "}
            ({n})
            <select
              aria-label={id + " 대체"}
              value=""
              onChange={(e) => engine.replaceFont(id, e.target.value)}
            >
              <option disabled value="">
                대체
              </option>
              {ids
                .filter((f) => f !== id)
                .map((f) => (
                  <option key={f} value={f}>
                    {fonts[f][0]}
                  </option>
                ))}
            </select>
          </label>
        ))}
      </details>
    </>
  );
}
