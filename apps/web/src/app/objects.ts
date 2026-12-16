import * as Y from "yjs";
import type { Shape } from "./geometry";
export function objectStore(doc: Y.Doc, notify: (items: Shape[]) => void) {
  const objects = doc.getMap<Y.Map<unknown>>("objects");
  objects.observeDeep(() => {
    const shapes: Shape[] = [];
    objects.forEach((entry, id) => {
      if (!(entry instanceof Y.Map)) return;
      const s = entry.toJSON() as Shape;
      if (
        s.id === id &&
        ["rect", "circle", "line", "text", "image"].includes(s.type) &&
        typeof s.text === "string" &&
        typeof s.color === "string" &&
        (!s.group || typeof s.group === "string") &&
        (s.type !== "image" ||
          (typeof s.asset === "string" &&
            /^[a-zA-Z0-9_-]{43}\.(png|jpeg|webp)$/.test(s.asset))) &&
        [s.x, s.y, s.w, s.h, s.angle, s.order].every(Number.isFinite) &&
        s.w > 0 &&
        s.h > 0
      )
        shapes.push(s);
    });
    notify(shapes.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1)));
  });
  return {
    add(items: Shape[]) {
      doc.transact(() => {
        for (const item of items) {
          const row = new Y.Map<unknown>();
          objects.set(item.id, row);
          for (const [k, v] of Object.entries(item)) row.set(k, v);
        }
      });
    },
    remove(ids: string[]) {
      doc.transact(() => ids.forEach((id) => objects.delete(id)));
    },
    // Compare against the drag snapshot, not a possibly newer remote value.
    change(before: Shape[], after: Shape[]) {
      doc.transact(() =>
        after.forEach((s, i) => {
          const row = objects.get(s.id),
            base = before[i];
          if (!row || !base || base.id !== s.id) return;
          for (const k of Object.keys(s) as (keyof Shape)[])
            if (base[k] !== s[k]) row.set(k, s[k]);
        }),
      );
    },
  };
}
