import { test, expect } from "vitest";
import * as Y from "yjs";
import { migratePoints } from "../src/migrate-points";
test("기존 원을 한 번만 변환하고 삭제한 원을 복구하지 않음", () => {
  const doc = new Y.Doc();
  doc.getArray("points").push([
    { x: 10, y: 22 },
    { x: 10, y: 22 },
  ]);
  expect(migratePoints(doc)).toBe(true);
  expect(doc.getMap("objects").size).toBe(2);
  doc.getMap("objects").delete("legacy-0");
  const loaded = new Y.Doc();
  Y.applyUpdate(loaded, Y.encodeStateAsUpdate(doc));
  expect(migratePoints(loaded)).toBe(false);
  expect(loaded.getMap("objects").toJSON()).toEqual({
    "legacy-1": expect.objectContaining({
      x: 10,
      y: 22,
      order: 1,
      type: "circle",
    }),
  });
});
