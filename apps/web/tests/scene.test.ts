import { test, expect, vi } from "vitest";
import { drawScene, pickShape, viewport, visible } from "../src/app/scene";
import { absolute, hit, origin, world, type Shape } from "../src/app/geometry";
import { objectStore } from "../src/app/objects";
import * as Y from "yjs";

const item: Shape = {
  id: "a",
  type: "rect",
  x: 50,
  y: 40,
  w: 30,
  h: 10,
  angle: 0,
  order: 0,
  color: "#5946df",
  text: "",
};
test.each([0.01, 0.25, 1, 4])(
  "회전 및 화면 경계에서 선택 가능한 객체를 누락하지 않는다 (%s)",
  (zoom) => {
    const v = { x: 15, y: -90, zoom },
      area = viewport(v, 800, 480);
    for (const type of ["circle", "image", "text", "line", "rect"] as const) {
      for (const angle of [0, 0.7, Math.PI / 2, Math.PI]) {
        for (const x of [0, 399, 800])
          for (const y of [0, 240, 480]) {
            const p = world(v, { x, y });
            const s = { ...item, ...p, type, angle, w: 440, h: 20 };
            const edge = absolute(s, 220 + (type === "line" ? 5 / zoom : 0), 0);
            s.x += p.x - edge.x;
            s.y += p.y - edge.y;
            if (hit(s, p, zoom)) expect(visible(s, area)).toBe(true);
          }
      }
    }
    expect(visible({ ...item, x: 1e7, y: 1e7 }, area)).toBe(false);
  },
);
test("화면 밖 이미지는 요청하지 않고 들어온 미리보기와 선택 핸들은 그린다", () => {
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: () => () => {},
  });
  const image = vi.fn(() => undefined);
  const off = { ...item, type: "image" as const, asset: "picture", x: 6000 };
  const area = viewport(origin, 800, 480);
  function render(selected: string[], preview?: Shape[]) {
    return drawScene(
      ctx,
      [off],
      origin,
      new Set(selected),
      true,
      preview,
      image,
      area,
    );
  }
  expect(render([])).toBe(0);
  expect(image).not.toHaveBeenCalled();
  expect(render([], [{ ...off, x: 50 }])).toBe(1);
  expect(image).toHaveBeenCalledWith("picture");
  expect(render(["a"])).toBe(1);
  const front = { ...item, id: "front", angle: 0.2 };
  expect(pickShape([item, front], item, 1)).toBe(front);
});
test("Yjs 변경 행만 다시 해석하고 잘못된 행의 복구 및 삭제를 반영한다", () => {
  const doc = new Y.Doc();
  let items: Shape[] = [];
  const store = objectStore(doc, (rows) => (items = rows));
  store.add([item, { ...item, id: "b", order: 1 }]);
  const [first, second] = items;
  const row = doc.getMap<Y.Map<unknown>>("objects").get("a")!;
  row.set("x", 99);
  expect(items[0]).not.toBe(first);
  expect(items[1]).toBe(second);
  row.set("w", -1);
  expect(items).toEqual([second]);
  row.set("w", 30);
  row.set("order", 2);
  expect(items[1]?.id).toBe("a");
  store.remove(["a", "b"]);
  expect(items).toEqual([]);
  doc.destroy();
});
