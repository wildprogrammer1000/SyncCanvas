import { applyMask, indexScene, selectable } from "./clipping";
import { withOpacity } from "./frames";
import { paint } from "./drawing";
import { local, hit, type Shape, type View, type Point } from "./geometry";

export function viewport(v: View, width: number, height: number) {
  return {
    left: -v.x / v.zoom,
    top: -v.y / v.zoom,
    right: (width - v.x) / v.zoom,
    bottom: (height - v.y) / v.zoom,
    pad: 2 + 6 / v.zoom,
  };
}
type Area = ReturnType<typeof viewport>;

// Reject only when the entire rotated box lies outside. Allow for line caps,
// antialiasing, glyph overhang and the image placeholder label.
export function visible(s: Shape, a: Area) {
  const dx = Math.max(a.left - s.x, s.x - a.right),
    dy = Math.max(a.top - s.y, s.y - a.bottom);
  const pad = a.pad + (s.type === "text" ? s.h : s.type === "image" ? 12 : 0);
  const radius = (s.w + s.h) / 2 + pad;
  if (dx > radius || dy > radius) return false;
  if (!s.angle) return dx <= s.w / 2 + pad && dy <= s.h / 2 + pad;
  const c = Math.abs(Math.cos(s.angle)),
    t = Math.abs(Math.sin(s.angle));
  return (
    dx <= (s.w * c + s.h * t) / 2 + pad && dy <= (s.h * c + s.w * t) / 2 + pad
  );
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  items: Shape[],
  v: View,
  selected: Set<string>,
  controls: boolean,
  preview: Shape[] | undefined,
  image: (id?: string) => HTMLImageElement | undefined,
  area?: Area,
) {
  const pre = new Map(preview?.map((s) => [s.id, s]));
  const parents = new Map<string, number>();
  const { chain, hidden } = indexScene(
    preview?.some((s) => s.type === "frame")
      ? items.map((s) => pre.get(s.id) ?? s)
      : items,
  );
  const overlays: Shape[] = [];
  let count = 0;
  for (const item of items) {
    const s = withOpacity(pre.get(item.id) ?? item, parents);
    pre.delete(item.id);
    if (hidden.has(s.id)) continue;
    const active = selected.has(s.id);
    if (area && !active && !visible(s, area)) continue;
    if (s.parent) {
      ctx.save();
      applyMask(ctx, chain(s));
    }
    if (s.type === "frame") {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.font = 12 / v.zoom + "px system-ui";
      ctx.fillStyle = active ? "#5843d7" : "#5b6077";
      ctx.fillText(s.name || "프레임", -s.w / 2, -s.h / 2 - 7 / v.zoom);
      ctx.restore();
    }
    if (active) overlays.push(s);
    paint(
      ctx,
      s,
      v.zoom,
      false,
      false,
      s.type === "image" ? image(s.asset) : undefined,
    );
    if (s.parent) ctx.restore();
    count++;
  }
  for (const s of pre.values()) paint(ctx, s, v.zoom, false, false);
  for (const s of overlays)
    paint(ctx, s, v.zoom, true, controls, undefined, true);
  return count + pre.size;
}

// Picking is independent of the visible list: keep the original topmost and
// zoom-dependent line tolerance, including hits right at the canvas boundary.
export function pickShape(items: Shape[], p: Point, z: number) {
  const allowed = selectable(items);
  return items.findLast((s) => {
    if (hit(s, p, z)) return allowed(s, p);
    if (s.type !== "frame") return false;
    const q = local(s, p),
      x = (q.x + s.w / 2) * z,
      y = (q.y + s.h / 2) * z;
    return (
      x >= 0 &&
      x <= (s.name || "프레임").length * 12 &&
      y >= -22 &&
      y < 0 &&
      allowed(s, p)
    );
  });
}
