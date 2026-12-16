import { fitText } from "./typography";
import { automatic, layoutFrame } from "./auto-layout";
import { resizeChild } from "./constraints";
import { local, absolute, bounds, turn, type Shape } from "./geometry";

export const container = (s: Shape) => s.type === "frame" || s.type === "group";
// Project parents before children. A parent always precedes its
// descendants in the paint list, even after concurrent layer changes.
export function hierarchy(sorted: Shape[], reverse = false) {
  if (!sorted.some((s) => s.parent)) return sorted;
  const frames = new Set(sorted.filter(container).map((s) => s.id));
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
      if (container(s) && !seen.has(s.id)) visit([{ ...s, parent: "" }]);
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
  const inherited = s.parent ? (parents.get(s.parent) ?? 1) : 1;
  const opacity = inherited * (s.opacity ?? 1);
  if (container(s)) parents.set(s.id, opacity);
  return inherited === 1 ? s : { ...s, opacity };
}

// The stored pivot stays fixed when editing a child. A group's selectable
// bounds, unlike that pivot, follow the rotated extents of its children.
export function fitted(box: Shape, kids: Shape[]) {
  if (!kids.length) return box;
  const b = bounds(
    kids.map((s) => ({ ...s, ...local(box, s), angle: s.angle - box.angle })),
  );
  return { ...box, ...absolute(box, b.cx, b.cy), w: b.r - b.l, h: b.b - b.t };
}
export function project(rows: Shape[]) {
  const origins = new Map<string, Shape>();
  const children = new Map<string, Shape[]>();
  const list = hierarchy(rows).map((s) => {
    const p = origins.get(s.parent ?? "");
    const next =
      p && s.relative
        ? { ...s, ...absolute(p, s.x, s.y), angle: p.angle + s.angle }
        : s;
    const fittedText = fitText(next);
    origins.set(s.id, fittedText);
    return fittedText;
  });
  const hasLayout = list.some(automatic);

  for (let i = list.length - 1; i >= 0; i--) {
    let s = list[i]!;
    if (s.type === "group")
      s = list[i] = fitted(
        s,
        (children.get(s.id) ?? []).filter((k) => !k.hidden),
      );
    if (automatic(s))
      s = list[i] = layoutFrame(s, (children.get(s.id) ?? []).reverse()).frame;
    if (s.parent) {
      if (!children.has(s.parent)) children.set(s.parent, []);
      children.get(s.parent)!.push(s);
    }
  }
  if (hasLayout) {
    // Resolve from the parent down after measuring intrinsic sizes bottom-up.
    const measured = new Map(list.map((s) => [s.id, s]));
    const placed = new Map<string, Shape>();
    for (let i = 0; i < list.length; i++) {
      const s = list[i]!,
        p = measured.get(s.parent ?? "");
      const ancestor = placed.get(s.parent ?? "");
      let next =
        placed.get(s.id) ??
        (p && ancestor ? resizeChild(s, p, ancestor, p.type === "group") : s);
      if (automatic(s)) {
        const flow = layoutFrame(next, children.get(s.id) ?? []);
        next = flow.frame;
        for (const [id, item] of flow.placed) placed.set(id, item);
      }
      placed.set(s.id, next);
      list[i] = next;
      const origin = origins.get(s.id)!;
      const d = local(s, origin);
      origins.set(
        s.id,
        s.type === "group" ? { ...next, ...absolute(next, d.x, d.y) } : next,
      );
    }
  }
  return { list, origins };
}
export function encodePose(s: Shape, p?: Shape) {
  if (!p) return s.relative ? { ...s, relative: false } : s;
  return { ...s, ...local(p, s), angle: s.angle - p.angle, relative: true };
}
export function flags(items: Shape[]) {
  const hidden = new Set<string>(),
    locked = new Set<string>();
  for (const s of items) {
    if (s.hidden || hidden.has(s.parent ?? "")) hidden.add(s.id);
    if (s.locked || locked.has(s.parent ?? "")) locked.add(s.id);
  }
  return { hidden, locked };
}
