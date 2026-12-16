import { hierarchy } from "./frames";
import { Frame, Layers } from "lucide-react";
import {
  memo,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { labels, type Shape } from "./geometry";
import type { mountBoard } from "./board";

const rowHeight = 40;
const overscan = 5;
type Props = {
  items: Shape[];
  selected: string[];
  engine: ReturnType<typeof mountBoard> | null;
};
export const LayerList = memo(function LayerList({
  items: source,
  selected,
  engine,
}: Props) {
  const { items, depth, indices } = useMemo(() => {
    const depth = new Map<string, number>();
    const indices = new Map(source.map((s, i) => [s.id, i]));
    for (const s of source)
      depth.set(s.id, s.parent ? (depth.get(s.parent) ?? 0) + 1 : 0);
    return {
      items: source.some((s) => s.parent)
        ? hierarchy(source, true).reverse()
        : source,
      depth,
      indices,
    };
  }, [source]);
  const list = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState(0),
    [height, setHeight] = useState(0);
  const [current, setCurrent] = useState<string>();
  const pendingFocus = useRef<number | null>(null);
  const length = items.length;
  const virtual = length > 100;
  const start = virtual
    ? Math.max(
        0,
        Math.min(Math.floor(scroll / rowHeight) - overscan, length - 1),
      )
    : 0;
  const end = virtual
    ? Math.min(length, Math.ceil((scroll + height) / rowHeight) + overscan)
    : length;
  const active = items.findIndex((s) => s.id === current);
  const tab = active === -1 ? 0 : length - 1 - active;
  useLayoutEffect(() => {
    const el = list.current!;
    const observer = new ResizeObserver(() => setHeight(el.clientHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const i = pendingFocus.current;
    if (i === null) return;
    const button = list.current?.querySelector<HTMLButtonElement>(
      '[data-row="' + i + '"]',
    );
    if (button) {
      pendingFocus.current = null;
      button.focus({ preventScroll: true });
    }
  });
  function focusRow(i: number) {
    const el = list.current!;
    const next = Math.max(0, Math.min(length - 1, i));
    const top = next * rowHeight;
    el.scrollTop = Math.max(
      top + rowHeight - el.clientHeight,
      Math.min(top, el.scrollTop),
    );
    setScroll(el.scrollTop);
    setCurrent(items[length - 1 - next]!.id);
    const button = el.querySelector<HTMLButtonElement>(
      '[data-row="' + next + '"]',
    );
    if (button) button.focus({ preventScroll: true });
    else pendingFocus.current = next;
  }
  function navigate(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    switch (e.key) {
      case "ArrowUp":
        focusRow(i - 1);
        break;
      case "ArrowDown":
        focusRow(i + 1);
        break;
      case "Home":
        focusRow(0);
        break;
      case "End":
        focusRow(length - 1);
        break;
      case "Delete":
      case "Backspace":
        // Never delete a previously selected object while browsing other rows.
        if (selected.includes(items[length - 1 - i]!.id))
          engine?.action("delete");
        break;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
  }
  const ids = new Set(selected);
  const rows = Array.from({ length: end - start }, (_, i) => start + i);
  // Keep the tab stop mounted even when the user scrolls it out of view.
  if (length && (tab < start || tab >= end)) rows.push(tab);
  return (
    <>
      <h2 id="layer-heading">
        레이어 <span>{length}</span>
      </h2>
      <div
        className="layers"
        ref={list}
        onScroll={(e) => setScroll(e.currentTarget.scrollTop)}
      >
        {!length ? (
          <p>레이어가 없습니다.</p>
        ) : (
          <div
            role="list"
            aria-labelledby="layer-heading"
            style={{ height: length * rowHeight, position: "relative" }}
          >
            {rows.map((i) => {
              const index = length - 1 - i,
                s = items[index]!;
              return (
                <div
                  key={s.id}
                  role="listitem"
                  aria-posinset={i + 1}
                  aria-setsize={length}
                  style={{
                    position: "absolute",
                    top: i * rowHeight,
                    width: "100%",
                  }}
                >
                  <button
                    data-row={i}
                    style={{
                      height: rowHeight,
                      paddingLeft: 10 + Math.min(6, depth.get(s.id) ?? 0) * 14,
                    }}
                    tabIndex={i === tab ? 0 : -1}
                    aria-pressed={ids.has(s.id)}
                    aria-describedby="layer-keys"
                    onFocus={() => setCurrent(s.id)}
                    onKeyDown={(e) => navigate(e, i)}
                    onClick={(e) =>
                      engine?.select(s.id, e.shiftKey, e.detail === 0)
                    }
                  >
                    {s.type === "frame" ? (
                      <Frame aria-hidden size={16} color={s.color} />
                    ) : (
                      <i style={{ background: s.color }} />
                    )}
                    {s.type === "group" && (
                      <Layers size={14} aria-hidden="true" />
                    )}
                    <span>
                      {s.type === "text"
                        ? s.text
                        : labels[s.type] + " " + (indices.get(s.id)! + 1)}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <span className="a11y-only" id="layer-keys">
        위아래 방향키로 탐색하고 Enter로 선택해 캔버스로 이동합니다. Home과
        End로 처음과 끝으로 이동합니다.
      </span>
    </>
  );
});
