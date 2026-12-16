import { bounds, type Shape } from "./geometry";

export const alignment = {
  l: "왼쪽 정렬",
  cx: "가로 가운데 정렬",
  r: "오른쪽 정렬",
  t: "위쪽 정렬",
  cy: "세로 가운데 정렬",
  b: "아래쪽 정렬",
  x: "가로 간격 맞춤",
  y: "세로 간격 맞춤",
};
export type Align = keyof typeof alignment;
export function units(items: Shape[]) {
  const sets = new Map<string, Shape[]>();
  for (const s of items) {
    const key = s.group ? "g:" + s.group : s.id;
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key)!.push(s);
  }
  return [...sets.values()];
}
export function expand(items: Shape[], ids: string[]) {
  const selected = new Set(ids),
    groups = new Set(
      items.filter((s) => s.group && selected.has(s.id)).map((s) => s.group),
    );
  // A selected ancestor already transforms its entire subtree.
  const covered = new Set<string>();
  return items
    .filter((s) => {
      const inherited = s.parent && covered.has(s.parent);
      if (inherited || selected.has(s.id) || groups.has(s.group)) {
        if (s.type === "frame" || s.type === "group") covered.add(s.id);
        return !inherited;
      }
      return false;
    })
    .map((s) => s.id);
}
export function arrange(items: Shape[], mode: Align) {
  const boxes = units(items).map((shapes) => ({ shapes, ...bounds(shapes) }));
  const all = bounds(items),
    changes = new Map<string, Shape>();
  const axis =
    mode === "x" || mode === "l" || mode === "r" || mode === "cx" ? "x" : "y";
  function shift(shapes: Shape[], by: number) {
    for (const s of shapes) changes.set(s.id, { ...s, [axis]: s[axis] + by });
  }
  if (mode === "x" || mode === "y") {
    if (boxes.length < 3) return items;
    const start = axis === "x" ? "l" : "t",
      end = axis === "x" ? "r" : "b";
    boxes.sort((a, b) => a[start] - b[start]);
    let edge = boxes[0]![start];
    const gap =
      (boxes.at(-1)![end] -
        edge -
        boxes.reduce((n, s) => n + s[end] - s[start], 0)) /
      (boxes.length - 1);
    for (const box of boxes) {
      shift(box.shapes, edge - box[start]);
      edge += box[end] - box[start] + gap;
    }
  } else for (const box of boxes) shift(box.shapes, all[mode] - box[mode]);
  return items.map((s) => changes.get(s.id)!);
}
export type Guides = { x?: number; y?: number };
export function snap(moving: Shape[], others: Shape[], zoom: number) {
  const box = bounds(moving),
    guides: Guides = {},
    delta = { x: 0, y: 0 };
  const targets = others.map((s) => bounds([s]));
  for (const axis of ["x", "y"] as const) {
    const keys =
      axis === "x" ? (["l", "cx", "r"] as const) : (["t", "cy", "b"] as const);
    let limit = 5 / zoom;
    for (const target of targets)
      for (const a of keys)
        for (const b of keys) {
          const d = target[a] - box[b];
          if (Math.abs(d) < limit) {
            limit = Math.abs(d);
            guides[axis] = target[a];
            delta[axis] = d;
          }
        }
  }
  return {
    guides,
    items: moving.map((s) => ({ ...s, x: s.x + delta.x, y: s.y + delta.y })),
  };
}
