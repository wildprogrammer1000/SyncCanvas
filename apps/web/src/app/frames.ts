import { bounds, turn, type Shape } from "./geometry";

// Keep world coordinates in the document. A parent always precedes its
// descendants in the paint list, even after concurrent layer changes.
export function hierarchy(sorted: Shape[], reverse = false) {
  if (!sorted.some((s) => s.parent)) return sorted;
  const frames = new Set(
    sorted.filter((s) => s.type === "frame").map((s) => s.id),
  );
  const children = new Map<string, Shape[]>(),
    roots: Shape[] = [];
  for (const s of sorted) {
    if (!s.parent) roots.push(s);
    else if (!frames.has(s.parent)) roots.push({ ...s, parent: "" });
    else {
      if (!children.has(s.parent)) children.set(s.parent, []);
      children.get(s.parent)!.push(s);
    }
  }
  const seen = new Set<string>(),
    result: Shape[] = [];
  function visit(stack: Shape[]) {
    while (stack.length) {
      const s = stack.pop()!;
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      result.push(s);
      const kids = children.get(s.id);
      if (kids)
        for (let i = 0; i < kids.length; i++)
          stack.push(kids[reverse ? i : kids.length - 1 - i]!);
    }
  }
  visit(reverse ? roots : roots.reverse());
  // Break cycles from malformed or concurrently reparented documents.
  if (result.length !== sorted.length)
    for (const s of sorted)
      if (s.type === "frame" && !seen.has(s.id)) visit([{ ...s, parent: "" }]);
  return result;
}

export function descendants(items: Shape[], ids: string[]) {
  const included = new Set(ids);
  return items.filter((s) => {
    if (s.parent && included.has(s.parent)) included.add(s.id);
    return included.has(s.id);
  });
}

export function makeFrame(items: Shape[]): Shape {
  const { l, r, t, b, cx, cy } = bounds(items);
  return {
    id: crypto.randomUUID(),
    type: "frame",
    x: cx,
    y: cy,
    w: r - l + 40,
    h: b - t + 40,
    angle: 0,
    order: Math.max(...items.map((s) => s.order)),
    text: "",
    color: "#6455e9",
    parent: items[0]!.parent ?? "",
  };
}

export function rotateItems(items: Shape[], angle: number, snap: boolean) {
  const pivot = items[0]!;
  const step = Math.PI / 12;
  const target = snap ? Math.round(angle / step) * step : angle;
  const delta = target - pivot.angle;
  return items.map((s) => {
    const d = turn(s.x - pivot.x, s.y - pivot.y, delta);
    return {
      ...s,
      x: pivot.x + d.x,
      y: pivot.y + d.y,
      angle: s === pivot ? target : s.angle + delta,
    };
  });
}

// Inherit opacity without mutating child values or writing derived state to Yjs.
export function withOpacity(s: Shape, parents: Map<string, number>) {
  const inherited = s.parent ? parents.get(s.parent) ?? 1 : 1;
  const opacity = inherited * (s.opacity ?? 1);
  if (s.type === "frame") parents.set(s.id, opacity);
  return inherited === 1 ? s : { ...s, opacity };
}
