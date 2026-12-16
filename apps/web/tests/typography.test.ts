import { test, expect } from "vitest";
import * as Y from "yjs";
import { objectStore } from "../src/app/objects";
import { localHistory } from "../src/app/history";
import { textDraft } from "../src/app/rich-text";
import { fontFamily, type Shape } from "../src/app/geometry";
const shape: Shape = {
  id: "t",
  type: "text",
  text: "한글 🙂",
  x: 20,
  y: 20,
  w: 40,
  h: 40,
  angle: 0,
  order: 1,
  color: "#123456",
  size: 16,
  font: "noto",
  box: "width",
};
function room() {
  const doc = new Y.Doc();
  let rows: Shape[] = [];
  const store = objectStore(doc, (v) => (rows = v)),
    history = localHistory(doc, () => {});
  return { doc, store, history, get: () => rows[0]! };
}
test("기존 서체와 미등록 ID를 읽을 때 원본을 바꾸지 않는다", () => {
  for (const font of [
    "system",
    "serif",
    "mono",
    "cursive",
    "sans",
    "missing",
  ]) {
    const a = room();
    a.doc
      .getMap("objects")
      .set("t", new Y.Map(Object.entries({ ...shape, font, size: undefined })));
    const b = room();
    Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc), "remote");
    expect(b.get().font).toBe(font);
    expect(fontFamily(b.get())).toBeTruthy();
    expect(b.history.canUndo()).toBe(false);
    expect(b.doc.getMap<Y.Map<unknown>>("objects").get("t")!.get("text")).toBe(
      shape.text,
    );
  }
});
test("부분 서식과 동시 입력을 병합하고 개인 실행 취소 및 스냅샷을 보존한다", () => {
  const a = room(),
    b = room();
  a.store.add([shape]);
  const sync = () =>
    Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc), "remote");
  sync();
  const draft = textDraft(b.doc, b.get())!;
  draft.update("한글 🙂!");
  draft.update("한글 🙂!!");
  a.store.format(a.get(), 0, 2, { weight: 700, link: "https://example.org" });
  const other = textDraft(a.doc, a.get())!;
  other.update("새 한글 🙂");
  other.commit();
  sync();
  draft.commit();
  expect(b.get().text).toBe("새 한글 🙂!!");
  expect(b.get().runs?.some((r) => r.attributes?.weight === 700)).toBe(true);
  b.history.undo();
  expect(b.get().text).toBe(a.get().text);
  b.history.redo();
  const restored = room();
  Y.applyUpdate(restored.doc, Y.encodeStateAsUpdate(b.doc), "restore");
  expect(restored.get()).toEqual(b.get());
  b.store.add([{ ...b.get(), id: "copy" }]);
  expect(
    b.doc.getMap<Y.Map<unknown>>("objects").get("copy")!.get("runs"),
  ).toBeUndefined();
  draft.destroy();
  other.destroy();
});
