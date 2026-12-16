import * as Y from "yjs";

// Run on the single document loader, before any clients receive the first sync.
export function migratePoints(doc: Y.Doc) {
  const points = doc.getArray<{ x: number; y: number }>("points");
  if (!points.length) return false;
  const objects = doc.getMap<Y.Map<unknown>>("objects");
  doc.transact(() => {
    points.forEach(({ x, y }, order) => {
      const id = "legacy-" + order;
      if (objects.has(id)) return;
      const shape = new Y.Map<unknown>();
      objects.set(id, shape);
      const color = ["#6455e9", "#ff815c", "#0da88d"][order % 3];
      for (const [k, v] of Object.entries({
        id,
        type: "circle",
        x,
        y,
        w: 64,
        h: 64,
        angle: 0,
        color,
        order,
        text: "",
      }))
        shape.set(k, v);
    });
    points.delete(0, points.length);
  });
  return true;
}
