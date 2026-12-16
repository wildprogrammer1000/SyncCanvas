import { fitText, sizeOf } from "./typography";
import { absolute, local, type Constraint, type Shape } from "./geometry";

// Positions are measured from the parent centre along its rotated axes.
export function constrain(
  position: number,
  size: number,
  from: number,
  to: number,
  rule: Constraint = "start",
) {
  const delta = (to - from) / 2;
  switch (rule) {
    case "both":
      return [position, Math.max(1, size + 2 * delta)] as const;
    case "center":
      return [position, size] as const;
    case "end":
      return [position + delta, size] as const;
    case "scale":
      return [
        (position * to) / from,
        Math.max(0.01, (size * to) / from),
      ] as const;
    default:
      return [position - delta, size] as const;
  }
}
export function resizeChild(
  s: Shape,
  p: Shape,
  next: Shape,
  scale = false,
): Shape {
  const q = local(p, s);
  const [x, w] = constrain(
    q.x,
    s.w,
    p.w,
    next.w,
    scale ? "scale" : s.horizontal,
  );
  const [y, h] = constrain(q.y, s.h, p.h, next.h, scale ? "scale" : s.vertical);
  return { ...s, ...absolute(next, x, y), w, h };
}
export function resizeTree(items: Shape[], root: Shape, ignore = false) {
  if (root.type === "text" && items[0]) {
    const prev = items[0];
    root = fitText({
      ...root,
      size: sizeOf(prev),
      box: Math.abs(root.h - prev.h) > 0.01 ? "fixed" : "height",
    });
  }
  if (items.length === 1 || ignore) return [root, ...items.slice(1)];
  const before = new Map(items.map((s) => [s.id, s])),
    after = new Map<string, Shape>();
  const scaling = new Set<string>();
  return items.map((s, i) => {
    const p = before.get(s.parent ?? "");
    const scale = p && (p.type === "group" || scaling.has(p.id));
    if (scale) scaling.add(s.id);
    const next =
      i === 0 ? root : p ? resizeChild(s, p, after.get(p.id)!, scale) : s;
    after.set(s.id, next);
    return next;
  });
}
