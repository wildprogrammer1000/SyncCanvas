import * as Y from "yjs";

export function localHistory(
  doc: Y.Doc,
  notify: (state: { canUndo: boolean; canRedo: boolean }) => void,
) {
  // The store uses null for local transactions. Remote updates have a provider origin.
  const manager = new Y.UndoManager(
    [doc.getMap("objects"), doc.getMap("textStyles")],
    {
      trackedOrigins: new Set([null]),
      captureTimeout: 0,
    },
  );
  const refresh = () =>
    notify({ canUndo: manager.canUndo(), canRedo: manager.canRedo() });
  manager.on("stack-item-added", refresh);
  manager.on("stack-item-popped", refresh);
  return manager;
}
export function matchesReceipt(doc: Y.Doc, payload: string) {
  if (!payload.startsWith("saved:")) return false;
  try {
    const snapshot = Y.decodeSnapshot(
      Uint8Array.from(atob(payload.slice(6)), (ch) => ch.charCodeAt(0)),
    );
    return Y.equalSnapshots(snapshot, Y.snapshot(doc));
  } catch {
    return false;
  }
}
