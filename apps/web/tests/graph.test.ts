import { expect, test } from "vitest";
import * as Y from "yjs";
import { project, rotateItems, descendants } from "../src/app/frames";
import { layoutFrame } from "../src/app/auto-layout";
import { resizeTree, constrain } from "../src/app/constraints";
import { objectStore } from "../src/app/objects";
import { localHistory } from "../src/app/history";
import { pickShape } from "../src/app/scene";
import type { Shape } from "../src/app/geometry";
const f: Shape = {
  id: "f",
  type: "frame",
  x: 100,
  y: 100,
  w: 200,
  h: 200,
  color: "#222222",
  angle: 0,
  order: 0,
  text: "",
};
const a: Shape = {
  ...f,
  id: "a",
  type: "rect",
  parent: "f",
  w: 40,
  h: 20,
  order: 1,
  x: 30,
  y: 40,
};
const b = { ...a, id: "b", x: 90, order: 2 };
function replica() {
  const doc = new Y.Doc();
  let items: Shape[] = [];
  const store = objectStore(doc, (s) => (items = s)),
    history = localHistory(doc, () => {});
  return {
    doc,
    store,
    history,
    get items() {
      return items;
    },
  };
}
test("두 편집자의 부모 이동과 자식 이동은 오래된 드래그 스냅샷에서도 병합되고 독립 취소된다", () => {
  const l = replica(),
    r = replica();
  const sync = () => {
    Y.applyUpdate(r.doc, Y.encodeStateAsUpdate(l.doc), l);
    Y.applyUpdate(l.doc, Y.encodeStateAsUpdate(r.doc), r);
    expect(l.items).toEqual(r.items);
  };
  l.store.add([f, a, b]);
  sync();
  const old = l.items;
  r.store.change([r.items[1]!], [{ ...r.items[1]!, x: 50 }]);
  sync();
  l.store.change(
    old,
    old.map((s) => ({ ...s, x: s.x + 100 })),
  );
  sync();
  expect(r.items[1]!.x).toBe(150);
  l.history.undo();
  sync();
  expect(r.items[1]!.x).toBe(50);
  r.history.undo();
  sync();
  expect(l.items[1]!.x).toBe(30);
});
test("구형 절대 좌표와 그룹을 조회 시 쓰지 않고 편집 시 중첩 노드로 변환한다", () => {
  const r = replica();
  r.store.add([
    { ...a, parent: "", group: "old" },
    { ...b, parent: "", group: "old" },
  ]);
  expect(r.doc.getMap("objects").size).toBe(2);
  expect(r.items[0]).toMatchObject({ type: "group", w: 100, x: 60 });
  r.store.change(r.items, rotateItems(r.items, Math.PI / 2, false));
  expect(r.doc.getMap("objects").size).toBe(3);
  expect(r.items[1]!.x).toBeCloseTo(60);
  expect(r.items[1]!.y).toBeCloseTo(10);
  r.history.undo();
  expect(r.items[1]!.x).toBe(30);
});
test("그룹 경계 재계산 후 회전·해제해도 의도한 월드 좌표를 유지한다", () => {
  const r = replica();
  r.store.add([{ ...f, type: "group" }, a, b]);
  const child = r.items[1]!;
  r.store.change([child], [{ ...child, x: 10 }]);
  expect(r.items[0]!.x).toBeCloseTo(50);
  r.store.change(r.items, rotateItems(r.items, Math.PI, false));
  expect(r.items[1]!.x).toBeCloseTo(90);
  const last = r.items[1]!;
  r.store.change([last], [{ ...last, parent: "" }]);
  expect(r.items.find((s) => s.id === "a")!.x).toBeCloseTo(90);
});
test("그룹의 비례 조절과 프레임의 축별 제약은 구분된다", () => {
  expect(constrain(-20, 40, 200, 300, "start")).toEqual([-70, 40]);
  expect(constrain(-20, 40, 200, 300, "end")).toEqual([30, 40]);
  expect(constrain(-20, 40, 200, 300, "center")).toEqual([-20, 40]);
  expect(constrain(-20, 40, 200, 300, "scale")).toEqual([-30, 60]);
  expect(constrain(-20, 40, 200, 300, "both")).toEqual([-20, 140]);
  const next = { ...f, w: 400, x: 200 };
  expect(resizeTree([f, a], next)[1]).toMatchObject({ x: 30, w: 40 });
  expect(resizeTree([{ ...f, type: "group" }, a], next)[1]).toMatchObject({
    x: 60,
    w: 80,
  });
});
test("중첩 프레임 클리핑과 잠금·숨김은 하위 선택까지 제한한다", () => {
  const outer = { ...f, clip: true, angle: Math.PI / 4 },
    inner = { ...f, id: "inner", parent: "f", w: 500, h: 500 };
  const leaf = { ...a, parent: "inner", x: 12, y: 12 };
  expect(pickShape([outer, inner, leaf], leaf, 1)).toBeUndefined();
  expect(pickShape([{ ...outer, clip: false }, inner, leaf], leaf, 1)).toBe(
    leaf,
  );
  for (const flag of ["locked", "hidden"])
    expect(pickShape([{ ...f, [flag]: true }, a], a, 1)).toBeUndefined();
});
test("자동 배치의 채우기, 줄바꿈, 그리드, 세로 내용 맞춤과 중첩 배치", () => {
  const box: Shape = { ...f, layout: "row", gap: 10, padding: 10 };
  const kids = [a, b, { ...a, id: "c" }];
  expect(
    layoutFrame(box, [a, { ...b, sizingX: "fill" }]).placed.get("b"),
  ).toMatchObject({ x: 125, w: 130 });
  expect(
    layoutFrame({ ...box, w: 120, wrap: true }, kids).placed.get("c")!.y,
  ).toBe(50);
  expect(
    layoutFrame({ ...box, layout: "grid", columns: 2 }, kids).placed.get("b")!
      .x,
  ).toBe(125);
  expect(
    layoutFrame({ ...box, layout: "column", sizingY: "hug" }, kids).frame.h,
  ).toBe(100);
  const inner = { ...box, id: "nested", parent: "f", sizingX: "hug" as const };
  const tree = project([
    { ...box, sizingX: "hug" },
    inner,
    { ...a, parent: "nested" },
  ]).list;
  expect(tree[0]!.w).toBe(80);
  expect(tree[2]!.x).toBe(40);
});
test("1만 레이어 및 동시 부모 순환에서도 한 번씩만 투영한다", () => {
  const items = Array.from({ length: 10000 }, (_, i) => ({
    ...f,
    id: String(i),
    parent: String((i + 9999) % 10000),
    relative: true,
    x: 1,
    y: 0,
  }));
  const result = project(items).list;
  expect(result[0]!.parent).toBe("");
  expect(descendants(result, ["0"])).toHaveLength(10000);
  expect(result.at(-1)!.x).toBe(10000);
});
test("마지막 하위 객체 삭제는 빈 그룹만 정리하고 한 번에 복구한다", () => {
  const r = replica();
  const g: Shape = { ...a, type: "group", id: "g" };
  r.store.add([f, g, { ...a, parent: "g" }]);
  r.store.remove(["a"]);
  expect(r.items.map((s) => s.id)).toEqual(["f"]);
  r.history.undo();
  expect(r.items.map((s) => s.id)).toEqual(["f", "g", "a"]);
});
test("내용에 맞춘 자동 프레임의 기준점은 반복 이동해도 밀리지 않는다", () => {
  const r = replica();
  r.store.add([{ ...f, layout: "row", sizingX: "hug", sizingY: "hug" }, a, b]);
  const x = r.items[0]!.x;
  for (let i = 0; i < 3; i++)
    r.store.change(
      r.items,
      r.items.map((s) => ({ ...s, x: s.x + 10 })),
    );
  expect(r.items[0]!.x).toBeCloseTo(x + 30);
  expect(r.items[1]!.x).toBeCloseTo(62);
});
