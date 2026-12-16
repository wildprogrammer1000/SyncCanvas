import * as Y from "yjs";
import type { Character, Run, Shape } from "./geometry";

export const marks = [
  "font",
  "size",
  "weight",
  "italic",
  "color",
  "decoration",
  "link",
] as const;
export function readRuns(value: Y.Text): Run[] {
  return value.toDelta().flatMap((part: Run) => {
    if (typeof part.insert !== "string") return [];
    const attributes: Character = {};
    for (const k of marks) {
      const v = part.attributes?.[k];
      if (
        typeof v ===
        (k === "size" || k === "weight"
          ? "number"
          : k === "italic"
            ? "boolean"
            : "string")
      )
        Object.assign(attributes, { [k]: v });
    }
    return [{ insert: part.insert, attributes }];
  });
}
export function rich(row: Y.Map<unknown>) {
  const prev = row.get("text");
  if (prev instanceof Y.Text) return prev;
  const value = new Y.Text(typeof prev === "string" ? prev : "");
  row.set("text", value);
  return value;
}
// Apply small edits, not whole-string replacements. Never split a surrogate pair.
export function spliceText(value: Y.Text, next: string) {
  const old = value.toString();
  if (old === next) return;
  let a = 0,
    b = old.length,
    c = next.length;
  while (a < b && a < c && old[a] === next[a]) a++;
  if (a && /[\uD800-\uDBFF]/.test(old[a - 1]!)) a--;
  while (b > a && c > a && old[b - 1] === next[c - 1]) {
    b--;
    c--;
  }
  if (/[\uDC00-\uDFFF]/.test(old[b] ?? "")) {
    b++;
    c++;
  }
  if (b > a) value.delete(a, b - a);
  if (c > a) value.insert(a, next.slice(a, c));
}
// Keep IME composition and cancelled edits out of the shared document. On
// commit, replay only local CRDT operations against the latest shared state.
export function textDraft(doc: Y.Doc, s: Shape) {
  const original = doc.getMap<Y.Map<unknown>>("objects").get(s.id)?.get("text");
  if (!(original instanceof Y.Text)) return;
  const branch = new Y.Doc();
  Y.applyUpdate(branch, Y.encodeStateAsUpdate(doc));
  const value = branch
    .getMap<Y.Map<unknown>>("objects")
    .get(s.id)!
    .get("text") as Y.Text;
  const updates: Uint8Array[] = [];
  branch.on("update", (u: Uint8Array) => updates.push(u));
  return {
    update(text: string) {
      spliceText(value, text);
    },
    commit() {
      if (updates.length) Y.applyUpdate(doc, Y.mergeUpdates(updates), null);
    },
    destroy() {
      branch.destroy();
    },
  };
}
