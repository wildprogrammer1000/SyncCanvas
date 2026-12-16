import { corner, hit, type Point, type Shape } from "./geometry";
import { flags } from "./frames";
// Scene arrays are immutable snapshots; pan, zoom and cursor updates reuse them.
const cache = new WeakMap<Shape[], ReturnType<typeof build>>();
export function indexScene(items: Shape[]) {
  let index = cache.get(items);
  if (!index) {
    index = build(items);
    cache.set(items, index);
  }
  return index;
}
export function masks(items: Shape[]) {
  return indexScene(items).chain;
}
function build(items: Shape[]) {
  const clips = new Map<string, Shape>();
  for (const s of items) {
    const inherited = clips.get(s.parent ?? "");
    if (s.type === "frame" && s.clip) clips.set(s.id, s);
    else if (inherited) clips.set(s.id, inherited);
  }
  function* chain(s: Shape) {
    let mask = clips.get(s.parent ?? "");
    while (mask) {
      yield mask;
      mask = clips.get(mask.parent ?? "");
    }
  }
  return { ...flags(items), chain };
}
export function applyMask(
  ctx: CanvasRenderingContext2D,
  chain: Iterable<Shape>,
) {
  for (const s of chain) {
    const transform = ctx.getTransform();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.beginPath();
    ctx.roundRect(-s.w / 2, -s.h / 2, s.w, s.h, corner(s));
    ctx.clip();
    ctx.setTransform(transform);
  }
}
export function selectable(items: Shape[]) {
  const { hidden, locked, chain } = indexScene(items);
  return (s: Shape, p: Point) => {
    if (hidden.has(s.id) || locked.has(s.id)) return false;
    for (const mask of chain(s)) if (!hit(mask, p, 1)) return false;
    return true;
  };
}
