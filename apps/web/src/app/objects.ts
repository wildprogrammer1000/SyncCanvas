import { sizeOf } from "./typography";
import { readRuns, rich, spliceText } from "./rich-text";
import type { Character } from "./geometry";
import { automatic } from "./auto-layout";
import * as Y from "yjs";
import { project, encodePose, makeFrame } from "./frames";
import { local, absolute, type Shape } from "./geometry";
export function objectStore(doc: Y.Doc, notify: (items: Shape[]) => void) {
  const objects = doc.getMap<Y.Map<unknown>>("objects");
  // Yjs reports both top-level replacements and nested field edits.
  // Decode changed rows only; never mutate an earlier drag/history snapshot.
  const rows = new Map<string, Shape>();
  let origins = new Map<string, Shape>();
  let legacy: Shape[] = [];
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
      delete s.runs;
      const body = entry.get("text");
      if (body instanceof Y.Text) {
        const runs = readRuns(body);
        if (runs.some((r) => Object.keys(r.attributes ?? {}).length))
          s.runs = runs;
      }
      if (
        s.id === id &&
        ["rect", "circle", "line", "text", "image", "frame", "group"].includes(
          s.type,
        ) &&
        (s.name === undefined || typeof s.name === "string") &&
        (s.fill === undefined ||
          (typeof s.fill === "string" &&
            (!s.fill || /^#[0-9a-f]{6}$/i.test(s.fill)))) &&
        [s.gap, s.padding, s.columns].every(
          (n) =>
            n === undefined || (Number.isFinite(n) && n >= 0 && n <= 10000),
        ) &&
        (s.parent === undefined || typeof s.parent === "string") &&
        (s.font === undefined || typeof s.font === "string") &&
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
    refresh();
  });
  function refresh() {
    // Read old flat group IDs without writing to another user's board on open.
    const grouped = new Map<string, Shape[]>();
    const source = [...rows.values()];
    for (const s of source)
      if (s.group) {
        const id = "legacy:" + JSON.stringify([s.parent ?? "", s.group]);
        if (!grouped.has(id)) grouped.set(id, []);
        grouped.get(id)!.push(s);
      }
    legacy = [];
    const remap = new Map<string, Shape>();
    for (const [id, kids] of grouped) {
      if (rows.has(id)) continue;
      const box: Shape = { ...makeFrame(kids), type: "group", id };
      legacy.push(box);
      source.push(box);
      for (const s of kids)
        remap.set(s.id, { ...s, group: "", parent: id, relative: false });
    }
    const next = project(
      source
        .map((s) => remap.get(s.id) ?? s)
        .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1)),
    );
    origins = next.origins;
    notify(next.list);
  }
  function write(item: Shape) {
    const row = new Y.Map<unknown>();
    objects.set(item.id, row);
    for (const [k, v] of Object.entries(item)) {
      if (k === "runs") continue;
      if (k === "text" && item.type === "text") {
        const body = new Y.Text();
        row.set(k, body);
        if (item.runs) body.applyDelta(item.runs);
        else body.insert(0, item.text);
      } else row.set(k, v);
    }
  }
  function migrate() {
    for (const box of legacy) {
      if (objects.has(box.id)) continue;
      write(box);
      for (const child of origins.values())
        if (child.parent === box.id) {
          const row = objects.get(child.id)!;
          row.set("group", "");
          row.set("parent", box.id);
          row.set("relative", false);
        }
    }
  }
  // Only prune ancestors affected by this edit, in the same undo transaction.
  function prune(candidates: Set<string>) {
    if (!candidates.size) return;
    const counts = new Map<string, number>();
    for (const row of objects.values()) {
      if (!(row instanceof Y.Map)) continue;
      const parent = row.get("parent");
      if (typeof parent === "string")
        counts.set(parent, (counts.get(parent) ?? 0) + 1);
    }
    const queue = [...candidates];
    while (queue.length) {
      const id = queue.pop()!,
        row = objects.get(id);
      if (!row || counts.get(id) || row.get("type") !== "group") continue;
      const parent = row.get("parent");
      objects.delete(id);
      if (typeof parent === "string" && parent) {
        counts.set(parent, (counts.get(parent) ?? 1) - 1);
        queue.push(parent);
      }
    }
  }
  return {
    refresh,
    format(s: Shape, start: number, end: number, patch: Character) {
      const row = objects.get(s.id);
      if (!row || start >= end || start < 0 || end > s.text.length) return;
      doc.transact(() => {
        rich(row).format(start, end - start, patch);
        if (!row.get("size")) {
          row.set("size", sizeOf(s));
          row.set("box", "width");
        }
      });
    },
    add(items: Shape[]) {
      doc.transact(() => {
        migrate();
        const added = new Map(items.map((s) => [s.id, s]));
        for (const s of items) {
          const id = s.parent ?? "";
          write(encodePose(s, added.get(id) ?? origins.get(id)));
          origins.set(s.id, s);
        }
      });
    },
    remove(ids: string[]) {
      doc.transact(() => {
        migrate();
        const parents = new Set<string>();
        for (const id of ids) {
          const parent = objects.get(id)?.get("parent");
          if (typeof parent === "string" && parent) parents.add(parent);
          objects.delete(id);
        }
        prune(parents);
      });
    },
    change(before: Shape[], after: Shape[], bake = false) {
      doc.transact(() => {
        migrate();
        const detached = new Set<string>();
        const moved = new Map<string, Shape>();
        const previous = new Map(before.map((s) => [s.id, s]));
        after.forEach((s, i) => {
          const base = before[i],
            row = objects.get(s.id);
          if (!base || base.id !== s.id || !row) return;
          if (base.parent && base.parent !== s.parent)
            detached.add(base.parent);
          let pose = s;
          const anchor = origins.get(s.id);
          if (s.type === "group" && anchor) {
            const offset = local(base, anchor);
            pose = { ...s, ...absolute(s, offset.x, offset.y) };
          }
          moved.set(s.id, pose);
          const parent = s.parent ?? "";
          const ref =
            moved.get(parent) ??
            origins.get(parent) ??
            (parent ? (objects.get(parent)?.toJSON() as Shape) : undefined);
          const oldParent = previous.get(base.parent ?? "");
          // A parent translation/rotation does not own its children's poses.
          // Never overwrite a peer's concurrent child move with our drag snapshot.
          const inherited =
            oldParent &&
            ref &&
            base.relative &&
            base.parent === s.parent &&
            Math.abs(base.angle - oldParent.angle - (s.angle - ref.angle)) <
              1e-8 &&
            Math.abs(local(oldParent, base).x - local(ref, pose).x) < 1e-8 &&
            Math.abs(local(oldParent, base).y - local(ref, pose).y) < 1e-8;
          const changed =
            bake ||
            base.parent !== s.parent ||
            base.x !== s.x ||
            base.y !== s.y ||
            base.angle !== s.angle ||
            moved.has(parent);
          // Moving a hug-sized frame must also rebase its stored dimensions:
          // the intrinsic layout pass preserves the top-left, not the centre.
          const intrinsicText =
            s.type === "text" && !!s.size && s.box !== "fixed";
          const setSize =
            bake || ((automatic(s) || intrinsicText) && changed && !inherited);
          const value = changed ? encodePose(pose, ref) : s;
          for (const k of Object.keys(value) as (keyof Shape)[]) {
            if (k === "runs") continue;
            if (k === "text" && s.type === "text") {
              if (s.text !== base.text) spliceText(rich(row), s.text);
              continue;
            }
            if (k === "x" || k === "y" || k === "angle" || k === "relative") {
              if (!changed || (!bake && inherited)) continue;
              const from = row.get(k),
                to = value[k];
              if (
                from === to ||
                (typeof from === "number" &&
                  typeof to === "number" &&
                  Math.abs(from - to) < 1e-8)
              )
                continue;
              if (
                !bake &&
                !ref &&
                !base.relative &&
                base[k] === s[k] &&
                !intrinsicText &&
                s.type !== "group"
              )
                continue;
            } else if (
              base[k] === s[k] &&
              !(setSize && (k === "w" || k === "h") && row.get(k) !== s[k])
            )
              continue;
            row.set(k, value[k]);
          }
        });
        prune(detached);
      });
    },
  };
}
