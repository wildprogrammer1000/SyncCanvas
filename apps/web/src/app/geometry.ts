export type Point = { x: number; y: number };
export type View = Point & { zoom: number };
export type Kind =
  "rect" | "circle" | "line" | "text" | "image" | "frame" | "group";
export const fonts = {
  noto: ["Noto Sans KR", "'Noto Sans KR', sans-serif"],
  myeongjo: ["Noto Serif KR", "'Noto Serif KR', 'Noto Sans KR', serif"],
  code: ["Roboto Mono", "'Roboto Mono', 'Noto Sans KR', monospace"],
  system: ["기본", "system-ui, sans-serif"],
  sans: ["고딕", "Arial, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif"],
  serif: ["명조", "Georgia, 'AppleMyungjo', 'Batang', serif"],
  mono: ["고정폭", "Menlo, Consolas, monospace"],
  cursive: ["손글씨", "'Bradley Hand', 'Comic Sans MS', cursive"],
} as const;
export const fontFamily = (s: { font?: string }) =>
  fonts[
    (s.font == null
      ? "system"
      : Object.hasOwn(fonts, s.font)
        ? s.font
        : "noto") as keyof typeof fonts
  ][1];
export type Character = {
  font?: string;
  size?: number;
  weight?: number;
  italic?: boolean;
  decoration?: "none" | "underline" | "line-through";
  color?: string;
  link?: string;
};
export type Run = { insert: string; attributes?: Character };
export type Typography = Character & {
  line?: number;
  lineUnit?: "auto" | "px" | "%";
  tracking?: number;
  trackingUnit?: "px" | "%";
  justify?: "left" | "center" | "right" | "justify";
  valign?: "top" | "middle" | "bottom";
  box?: "width" | "height" | "fixed";
  crop?: boolean;
  indent?: number;
  paragraph?: number;
  list?: "none" | "bullet" | "number";
  limit?: number;
  styleId?: string;
  kerning?: "normal" | "none";
};
export const corner = (s: Shape) => Math.min(s.radius ?? 0, s.w / 2, s.h / 2);
export type Shape = Point &
  Typography & {
    id: string;
    type: Kind;
    w: number;
    h: number;
    angle: number;
    order: number;
    color: string;
    text: string;
    group?: string;
    parent?: string;
    relative?: boolean;
    name?: string;
    hidden?: boolean;
    locked?: boolean;
    clip?: boolean;
    fill?: string;
    stroke?: boolean;
    horizontal?: Constraint;
    vertical?: Constraint;
    layout?: "none" | "row" | "column" | "grid";
    gap?: number;
    padding?: number;
    columns?: number;
    wrap?: boolean;
    align?: "start" | "center" | "end";
    sizingX?: "fixed" | "hug" | "fill";
    sizingY?: "fixed" | "hug" | "fill";
    opacity?: number;
    radius?: number;
    runs?: Run[];
    asset?: string;
  };
export type Constraint = "start" | "end" | "both" | "center" | "scale";
export const labels = {
  group: "그룹",
  frame: "프레임",
  circle: "원",
  rect: "사각형",
  line: "선",
  text: "텍스트",
  image: "이미지",
};
export const origin: View = { x: 0, y: 0, zoom: 1 };
export const screen = (v: View, p: Point) => ({
  x: v.x + v.zoom * p.x,
  y: v.y + v.zoom * p.y,
});
export const world = (v: View, p: Point) => ({
  x: (p.x - v.x) / v.zoom,
  y: (p.y - v.y) / v.zoom,
});
export function zoomAt(v: View, p: Point, scale: number) {
  const zoom = Math.min(4, Math.max(0.01, scale)),
    a = world(v, p);
  return { zoom, x: p.x - a.x * zoom, y: p.y - a.y * zoom };
}
export function turn(x: number, y: number, a: number) {
  return {
    x: x * Math.cos(a) - y * Math.sin(a),
    y: x * Math.sin(a) + y * Math.cos(a),
  };
}
export function local(s: Shape, p: Point) {
  return turn(p.x - s.x, p.y - s.y, -s.angle);
}
export function absolute(s: Shape, x: number, y: number) {
  const d = turn(x, y, s.angle);
  return { x: s.x + d.x, y: s.y + d.y };
}
export function hit(s: Shape, p: Point, z: number) {
  const { x, y } = local(s, p);
  if (s.type === "line")
    return Math.hypot(Math.max(0, Math.abs(x) - s.w / 2), y) <= 1.5 + 5 / z;
  if (s.type === "circle") return Math.hypot((2 * x) / s.w, (2 * y) / s.h) <= 1;
  const r = corner(s);
  if (r)
    return (
      Math.hypot(
        Math.max(0, Math.abs(x) - s.w / 2 + r),
        Math.max(0, Math.abs(y) - s.h / 2 + r),
      ) <= r
    );
  return Math.abs(x) <= s.w / 2 && Math.abs(y) <= s.h / 2;
}
export const angleLabel = (angle: number) =>
  (Math.round((angle * 180) / Math.PI) % 360) + "°";
export const rotationHandle = (s: Shape, z: number) =>
  absolute(s, 0, -s.h / 2 - 26 / z);
export function handles(s: Shape, z: number) {
  const corners =
    s.type === "line"
      ? ([
          [-1, 0],
          [1, 0],
        ] as const)
      : ([
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const);
  return [
    ...corners.map(([u, v]) => ({
      u,
      v,
      ...absolute(s, (u * s.w) / 2, (v * s.h) / 2),
    })),
    { u: 0, v: 0, ...rotationHandle(s, z) },
  ];
}
export function resizeShape(s: Shape, p: Point, u: number, v: number) {
  const anchor = absolute(s, (-u * s.w) / 2, (-v * s.h) / 2);
  const dx = p.x - anchor.x,
    dy = p.y - anchor.y;
  if (s.type === "line")
    return {
      ...s,
      x: anchor.x + dx / 2,
      y: anchor.y + dy / 2,
      w: Math.max(2, Math.hypot(dx, dy)),
      angle: Math.atan2(dy * u, dx * u),
    };
  const q = turn(dx, dy, -s.angle),
    w = Math.max(6, q.x * u),
    h = Math.max(6, q.y * v);
  const d = turn((w * u) / 2, (h * v) / 2, s.angle);
  return { ...s, w, h, x: anchor.x + d.x, y: anchor.y + d.y };
}
export function bounds(items: Shape[]) {
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const s of items) {
    const c = Math.abs(Math.cos(s.angle)),
      a = Math.abs(Math.sin(s.angle));
    const w = (c * s.w + a * s.h) / 2,
      h = (a * s.w + c * s.h) / 2;
    l = Math.min(l, s.x - w);
    r = Math.max(r, s.x + w);
    t = Math.min(t, s.y - h);
    b = Math.max(b, s.y + h);
  }
  return { l, r, t, b, cx: (l + r) / 2, cy: (t + b) / 2 };
}
export function fit(items: Shape[], width: number, height: number) {
  if (!items.length) return origin;
  const { l, r, t, b } = bounds(items);
  const zoom = Math.min(
    4,
    Math.max(1, width - Math.min(200, width * 0.15)) / (r - l),
    Math.max(1, height - Math.min(144, height * 0.24)) / (b - t),
  );
  return {
    zoom,
    x: width / 2 - ((l + r) * zoom) / 2,
    y: height / 2 - ((t + b) * zoom) / 2,
  };
}
