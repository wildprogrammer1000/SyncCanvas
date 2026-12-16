import * as Y from "yjs";
import { hierarchy } from "./frames";
import { fonts, type Shape } from "./geometry";
export function objectStore(doc: Y.Doc, notify: (items: Shape[]) => void) {
  const objects = doc.getMap<Y.Map<unknown>>("objects");
  // Yjs reports both top-level replacements and nested field edits.
  // Decode changed rows only; never mutate an earlier drag/history snapshot.
  const rows = new Map<string, Shape>();
  let initialized = false;
  objects.observeDeep((events) => {
    const changed = new Set<string>();
    if (!initialized) {
      for (const id of objects.keys()) changed.add(id);
      initialized = true;
    } else
      for (const event of events) {
        if (event.target === objects && event instanceof Y.YMapEvent) {
          for (const id of event.keysChanged) changed.add(id);
        } else {
          const id = event.path[0];
          if (typeof id === "string") changed.add(id);
        }
      }
    for (const id of changed) {
      const entry = objects.get(id);
      if (!(entry instanceof Y.Map)) {
        rows.delete(id);
        continue;
      }
      const s = entry.toJSON() as Shape;
      if (
        s.id === id &&
        ["rect", "circle", "line", "text", "image", "frame"].includes(s.type) &&
        (s.parent === undefined || typeof s.parent === "string") &&
        (s.font === undefined ||
          (typeof s.font === "string" && Object.hasOwn(fonts, s.font))) &&
        (s.opacity === undefined ||
          (Number.isFinite(s.opacity) && s.opacity >= 0 && s.opacity <= 1)) &&
        (s.radius === undefined ||
          (Number.isFinite(s.radius) && s.radius >= 0)) &&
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
        rows.set(id, s);
      else rows.delete(id);
    }
    notify(
      hierarchy(
        [...rows.values()].sort(
          (a, b) => a.order - b.order || (a.id < b.id ? -1 : 1),
        ),
      ),
    );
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
