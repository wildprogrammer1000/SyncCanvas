import * as Y from "yjs";
export type Review = {
  id: string;
  objectId: string;
  author: string;
  text: string;
  resolved: boolean;
  time: number;
};
export function reviews(doc: Y.Doc, notify: (notes: Review[]) => void) {
  const notes = doc.getMap<Review>("reviews");
  notes.observe(() => {
    const valid: Review[] = [];
    notes.forEach((n, id) => {
      if (
        n &&
        n.id === id &&
        typeof n.objectId === "string" &&
        typeof n.author === "string" &&
        typeof n.text === "string" &&
        typeof n.resolved === "boolean" &&
        Number.isFinite(n.time)
      )
        valid.push(n);
    });
    notify(valid.sort((a, b) => b.time - a.time || a.id.localeCompare(b.id)));
  });
  return {
    add(objectId: string, author: string, text: string) {
      const id = crypto.randomUUID();
      if (text.trim())
        notes.set(id, {
          id,
          objectId,
          author,
          text: text.trim().slice(0, 1000),
          resolved: false,
          time: Date.now(),
        });
    },
    resolve(id: string, resolved: boolean) {
      const note = notes.get(id);
      if (note) notes.set(id, { ...note, resolved });
    },
  };
}
