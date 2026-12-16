import { absolute, fontFamily, type Character, type Shape } from "./geometry";
import { face, weight, revision } from "./webfonts";

export function sizeOf(s: Shape) {
  return s.size
    ? Math.min(1024, Math.max(1, Number(s.size) || 16))
    : (s.h / s.text.split("\n").length) * 0.76;
}
export function metrics(s: Shape, c: Character = s) {
  const size = sizeOf({ ...s, size: c.size ?? s.size });
  const italic = !!(c.italic && face(c.font)?.italic);
  const spacing = Math.max(
    -size * 0.5,
    Math.min(512, Number(s.tracking) || 0) *
      (s.trackingUnit === "%" ? size / 100 : 1),
  );
  const height = !s.size
    ? size / 0.76
    : s.lineUnit === "px"
      ? s.line
      : s.lineUnit === "%"
        ? (Number(s.line) * size) / 100
        : 1.5 * size;
  const family = fontFamily(c);
  return {
    family,
    kerning: s.kerning === "none" ? ("none" as const) : ("normal" as const),
    italic,
    size,
    spacing,
    height: Math.min(4096, Math.max(1, Number(height) || size * 1.5)),
    weight: weight(c),
    font: (italic ? "italic " : "") + weight(c) + " " + size + "px " + family,
    color: /^#[\da-f]{6}$/i.test(c.color ?? "") ? c.color! : "#24243c",
    decoration:
      c.decoration === "underline" || c.decoration === "line-through"
        ? c.decoration
        : "none",
    link:
      typeof c.link === "string" && /^https?:\/\//i.test(c.link) ? c.link : "",
  };
}
type Style = ReturnType<typeof metrics>;
type Piece = Style & {
  text: string;
  x: number;
  y: number;
  w: number;
  start: number;
  end: number;
};
type Layout = {
  pieces: Piece[];
  w: number;
  h: number;
  overflow: boolean;
  lines: number;
};
const cache = new Map<string, Layout>();
const graphemes = new Intl.Segmenter("ko", { granularity: "grapheme" });
let context: CanvasRenderingContext2D | undefined;
export function layoutText(s: Shape): Layout {
  const {
    text,
    runs,
    font,
    size,
    weight,
    italic,
    line,
    lineUnit,
    tracking,
    trackingUnit,
    box,
    justify,
    valign,
    limit,
    indent,
    paragraph,
    list,
    color,
    decoration,
    link,
  } = s;
  const key = JSON.stringify([
    revision,
    s.kerning,
    text,
    runs,
    font,
    size,
    weight,
    italic,
    line,
    lineUnit,
    tracking,
    trackingUnit,
    box,
    justify,
    valign,
    limit,
    indent,
    paragraph,
    list,
    color,
    decoration,
    link,
    box === "width" && s.sizingX !== "fill" ? 0 : s.w,
    box === "fixed" || !size ? s.h : 0,
  ]);
  const saved = cache.get(key);
  if (saved) return saved;
  const ctx = (context ??= document.createElement("canvas").getContext("2d")!);
  const base = metrics(s);
  function measure(value: string, m: Style) {
    ctx.font = m.font;
    ctx.fontKerning = m.kerning;
    ctx.letterSpacing = m.spacing + "px";
    return Math.max(0, ctx.measureText(value).width);
  }
  const auto = box === "width" && s.sizingX !== "fill";
  const width = auto || !size ? Infinity : s.w;
  const rows: {
    parts: Piece[];
    width: number;
    height: number;
    last: boolean;
    y: number;
  }[] = [];
  let parts: Piece[] = [],
    used = 0,
    y = 0,
    offset = 0,
    para = 0;
  function flush(last: boolean) {
    const height = parts.reduce((h, p) => Math.max(h, p.height), base.height);
    rows.push({ parts, width: used, height, last, y });
    y +=
      height + (last ? Math.min(4096, Math.max(0, Number(paragraph) || 0)) : 0);
    parts = [];
    used = 0;
  }
  function add(value: string, m: Style, start: number, end: number) {
    const w = measure(value, m);
    parts.push({ ...m, text: value, x: used, y: 0, w, start, end });
    used += w;
  }
  function begin() {
    used = Math.min(4096, Math.max(0, Number(indent) || 0));
    para++;
    if (list === "bullet" || list === "number")
      add(list === "bullet" ? "• " : para + ". ", base, offset, offset);
  }
  begin();
  for (const run of runs ?? [{ insert: text }]) {
    const m = run.attributes ? metrics(s, { ...s, ...run.attributes }) : base;
    for (const token of run.insert.match(/\n|[^\S\n]+|[^\s]+/gu) ?? []) {
      if (token === "\n") {
        flush(true);
        offset++;
        begin();
        continue;
      }
      const w = measure(token, m);
      if (
        used + w > width &&
        parts.length &&
        w <= width &&
        !/^\s/.test(token) &&
        !/[가-힣]/.test(token)
      )
        flush(false);
      if (used + w <= width) {
        add(token, m, offset, offset + token.length);
        offset += token.length;
        continue;
      }
      let chunk = "",
        start = offset,
        total = used;
      for (const { segment } of graphemes.segment(token)) {
        const n = measure(segment, m);
        if (total + n > width && (chunk || parts.length)) {
          if (chunk) add(chunk, m, start, offset);
          flush(false);
          chunk = "";
          start = offset;
          total = 0;
        }
        chunk += segment;
        total += n;
        offset += segment.length;
      }
      if (chunk) add(chunk, m, start, offset);
    }
  }
  flush(true);
  const count = Math.max(0, Math.floor(Number(limit) || 0));
  if (count && rows.length > count) {
    rows.length = count;
    const row = rows.at(-1)!;
    row.last = true;
    parts = row.parts;
    used = row.width;
    const dots = measure("…", base);
    while (parts.length && used + dots > width) {
      const p = parts.at(-1)!;
      const chars = Array.from(graphemes.segment(p.text), (v) => v.segment);
      while (chars.length && used + dots > width) {
        p.end -= chars.pop()!.length;
        p.text = chars.join("");
        p.w = measure(p.text, p);
        used = p.x + p.w;
      }
      if (!chars.length) parts.pop();
    }
    add("…", base, parts.at(-1)?.end ?? 0, parts.at(-1)?.end ?? 0);
    row.width = used;
  }
  const tail = rows.at(-1)!;
  const h = tail.y + tail.height,
    w = rows.reduce((a, r) => Math.max(a, r.width), 1);
  const dy =
    box === "fixed"
      ? (s.h - h) * (valign === "middle" ? 0.5 : valign === "bottom" ? 1 : 0)
      : 0;
  const pieces: Piece[] = [];
  for (const row of rows) {
    const extra = auto ? 0 : Math.max(0, s.w - row.width);
    let dx = extra * (justify === "center" ? 0.5 : justify === "right" ? 1 : 0);
    const spaces =
      justify === "justify" && !row.last
        ? row.parts.filter((p) => /^\s/.test(p.text)).length
        : 0;
    for (const p of row.parts) {
      p.x += dx;
      p.y = dy + row.y + row.height / 2 + p.size * 0.36;
      if (spaces && /^\s/.test(p.text)) dx += extra / spaces;
      const prev = pieces.at(-1);
      if (
        !spaces &&
        prev &&
        prev.y === p.y &&
        prev.font === p.font &&
        prev.color === p.color &&
        prev.link === p.link &&
        prev.decoration === p.decoration
      ) {
        prev.text += p.text;
        prev.end = p.end;
        prev.w += p.w;
      } else pieces.push(p);
    }
  }
  const result = {
    pieces,
    w,
    h,
    lines: rows.length,
    overflow: w > s.w + 0.01 || h > s.h + 0.01,
  };
  if (cache.size >= 12000) cache.delete(cache.keys().next().value!);
  cache.set(key, result);
  return result;
}
export function fitText(s: Shape): Shape {
  if (
    s.type !== "text" ||
    !s.size ||
    !s.box ||
    s.box === "fixed" ||
    typeof document === "undefined"
  )
    return s;
  const layout = layoutText(s);
  const w = s.box === "width" && s.sizingX !== "fill" ? layout.w : s.w,
    h = s.sizingY === "fill" ? s.h : layout.h;
  return w === s.w && h === s.h
    ? s
    : { ...s, w, h, ...absolute(s, (w - s.w) / 2, (h - s.h) / 2) };
}
