import { fitText } from "./typography";
import { absolute, type Shape } from "./geometry";

export const automatic = (s?: Shape) =>
  s?.type === "frame" && !!s.layout && s.layout !== "none";

// Measure lines in main/cross axes so vertical and horizontal flows share
// identical wrapping, sizing and alignment behaviour.
export function layoutFrame(box: Shape, children: Shape[]) {
  const vertical = box.layout === "column",
    grid = box.layout === "grid";
  const [main, cross] = vertical
    ? (["h", "w"] as const)
    : (["w", "h"] as const);
  const [mx, cx] = vertical
    ? (["sizingY", "sizingX"] as const)
    : (["sizingX", "sizingY"] as const);
  const gap = box.gap ?? 8,
    pad = box.padding ?? 12;
  const columns = Math.max(1, Math.floor(box.columns ?? 2));
  const available = Math.max(1, box[main] - 2 * pad);
  const hug = box[mx] === "hug",
    hugCross = box[cx] === "hug";
  const lines: {
    items: Shape[];
    length: number;
    thickness: number;
    flex: number;
  }[] = [];
  const kids = children
    .filter((s) => !s.hidden)
    .map((s) =>
      vertical && !hugCross && s.sizingX === "fill"
        ? fitText({ ...s, w: Math.max(1, box.w - 2 * pad) })
        : s,
    );
  const cell = grid
    ? hug
      ? kids.reduce((m, s) => Math.max(m, s.w), 1)
      : Math.max(1, (available - gap * (columns - 1)) / columns)
    : 0;
  for (const s of kids) {
    let line = lines.at(-1);
    const fill = s[mx] === "fill" && !hug && !grid;
    const width = grid ? cell : fill ? 0 : s[main];
    if (
      !line ||
      (grid
        ? line.items.length >= columns
        : box.wrap && !hug && line.length + gap + width > available)
    ) {
      line = { items: [], length: 0, thickness: 0, flex: 0 };
      lines.push(line);
    }
    if (line.items.length) line.length += gap;
    line.length += width;
    line.items.push(s);
    if (fill) line.flex++;
    line.thickness = Math.max(line.thickness, s[cross]);
  }
  const length = hug
    ? lines.reduce((n, l) => Math.max(n, l.length), 1)
    : available;
  if (!vertical && !hug)
    for (const l of lines) {
      l.items = l.items.map((s) =>
        s.sizingX === "fill"
          ? fitText({
              ...s,
              w: grid ? cell : Math.max(1, (length - l.length) / l.flex),
            })
          : s,
      );
      l.thickness = l.items.reduce((n, s) => Math.max(n, s.h), 0);
    }
  const thickness = hugCross
    ? Math.max(
        1,
        lines.reduce((n, l, i) => n + l.thickness + (i ? gap : 0), 0),
      )
    : Math.max(1, box[cross] - 2 * pad);
  const frame = {
    ...box,
    [main]: hug ? length + 2 * pad : box[main],
    [cross]: hugCross ? thickness + 2 * pad : box[cross],
  };
  Object.assign(
    frame,
    absolute(box, (frame.w - box.w) / 2, (frame.h - box.h) / 2),
  );
  const align = box.align === "center" ? 0.5 : box.align === "end" ? 1 : 0;
  const placed = new Map<string, Shape>();
  let v = -frame[cross] / 2 + pad;
  for (const line of lines) {
    const breadth = lines.length === 1 ? thickness : line.thickness;
    const free = Math.max(0, length - line.length);
    let u = -frame[main] / 2 + pad + (line.flex || grid ? 0 : free * align);
    for (const s of line.items) {
      const size =
        s[mx] === "fill"
          ? grid
            ? cell
            : hug
              ? s[main]
              : Math.max(1, free / line.flex)
          : s[main];
      const depth = s[cx] === "fill" && !hugCross ? breadth : s[cross];
      const a = u + size / 2 + (grid ? (cell - size) * align : 0);
      const b = v + depth / 2 + (breadth - depth) * align;
      placed.set(s.id, {
        ...s,
        [main]: size,
        [cross]: depth,
        ...absolute(frame, vertical ? b : a, vertical ? a : b),
      });
      u += (grid ? cell : size) + gap;
    }
    v += breadth + gap;
  }
  return { frame, placed };
}
