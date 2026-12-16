import { test, expect } from "vitest";
import {
  absolute,
  fit,
  hit,
  origin,
  resizeShape,
  screen,
  world,
  zoomAt,
  type Shape,
} from "../src/app/geometry";
const shape: Shape = {
  id: "a",
  type: "rect",
  x: 42,
  y: -37,
  w: 120,
  h: 80,
  angle: Math.PI / 3,
  order: 0,
  color: "red",
  text: "",
};
test.each([0.25, 1, 4])(
  "배율 %s에서 좌표·선택·이동 및 줌 기준점 유지",
  (zoom) => {
    const v = { x: 127, y: -40, zoom };
    const p = screen(v, shape);
    expect(world(v, p)).toEqual({ x: 42, y: -37 });
    expect(hit(shape, world(v, p), zoom)).toBe(true);
    expect(world(v, { x: p.x + 20 * zoom, y: p.y - 30 * zoom })).toEqual({
      x: 62,
      y: -67,
    });
    expect(world(zoomAt(origin, p, zoom), p)).toEqual(p);
  },
);
test("회전된 사각형의 고정 모서리, 선 판정과 전체 보기", () => {
  const anchor = absolute(shape, -60, -40);
  const resized = resizeShape(shape, absolute(shape, 100, 90), 1, 1);
  const corner = absolute(resized, -resized.w / 2, -resized.h / 2);
  expect(corner.x).toBeCloseTo(anchor.x);
  expect(corner.y).toBeCloseTo(anchor.y);
  expect(hit({ ...shape, type: "line" }, absolute(shape, 15, 20), 1)).toBe(
    false,
  );
  const v = fit([shape, resized], 800, 600);
  for (const s of [shape, resized])
    for (const dx of [-1, 1])
      for (const dy of [-1, 1]) {
        const p = screen(v, absolute(s, (s.w * dx) / 2, (s.h * dy) / 2));
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(800);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(600);
      }
});
