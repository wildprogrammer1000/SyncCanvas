import { test, expect } from "vitest";
import * as Y from "yjs";
import { objectStore } from "../src/app/objects";
import { localHistory, matchesReceipt } from "../src/app/history";
import type { Shape } from "../src/app/geometry";

const shape: Shape = {
  id: "a",
  type: "rect",
  x: 1,
  y: 2,
  w: 120,
  h: 80,
  angle: 0,
  order: 0,
  text: "",
  color: "red",
};
function replica() {
  const doc = new Y.Doc();
  let items: Shape[] = [];
  const store = objectStore(doc, (next) => {
    items = next;
  });
  const history = localHistory(doc, () => {});
  return { doc, store, history, items: () => items };
}
function pair() {
  const a = replica(),
    b = replica();
  function merge() {
    const left = Y.encodeStateAsUpdate(a.doc),
      right = Y.encodeStateAsUpdate(b.doc);
    Y.applyUpdate(a.doc, right, b);
    Y.applyUpdate(b.doc, left, a);
    expect(a.items()).toEqual(b.items());
  }
  a.store.add([shape]);
  merge();
  return { a, b, merge };
}
test("속성별 동시 편집과 로컬 이력만 복구", () => {
  const { a, b, merge } = pair();
  expect(b.history.canUndo()).toBe(false);
  a.store.change(a.items(), [{ ...shape, x: 50, y: 80 }]);
  b.store.change(b.items(), [{ ...shape, color: "blue" }]);
  merge();
  expect(a.items()).toEqual([{ ...shape, x: 50, y: 80, color: "blue" }]);
  a.history.undo();
  merge();
  expect(b.items()).toEqual([{ ...shape, color: "blue" }]);
  a.history.redo();
  merge();
  b.history.undo();
  merge();
  expect(a.items()).toEqual([{ ...shape, x: 50, y: 80 }]);
});
test("같은 속성은 전달 방향과 무관하게 하나의 값으로 수렴", () => {
  const { a, b, merge } = pair();
  a.store.change(a.items(), [{ ...shape, x: 42 }]);
  b.store.change(b.items(), [{ ...shape, x: 70 }]);
  merge();
  expect([42, 70]).toContain(b.items()[0]?.x);
});
test("삭제와 동시에 또는 삭제 이후 도착한 이동은 객체를 복원하지 않음", () => {
  const { a, b, merge } = pair();
  const before = b.items();
  a.store.remove(["a"]);
  b.store.change(before, [{ ...shape, x: 30 }]);
  merge();
  b.store.change(before, [{ ...shape, x: 100 }]);
  merge();
  expect(a.items()).toEqual([]);
});
test("삭제 전의 저장 확인은 변경 시계가 같아도 거절", () => {
  const { a, b } = pair();
  const receipt =
    "saved:" +
    Buffer.from(Y.encodeSnapshot(Y.snapshot(a.doc))).toString("base64");
  expect(matchesReceipt(b.doc, receipt)).toBe(true);
  b.store.remove(["a"]);
  expect(matchesReceipt(b.doc, receipt)).toBe(false);
});
