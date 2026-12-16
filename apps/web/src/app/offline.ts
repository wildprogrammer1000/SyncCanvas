import type { OpenBoard } from "./api";
import { sessionKey } from "./api";

// Only a tab with the same session can look up this route; never persist its token or link.
export async function cachedBoard(board?: OpenBoard | null) {
  const token = sessionStorage.getItem(sessionKey);
  if (!token) return;
  try {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(token + ":" + location.search + location.hash),
    );
    const key = "sync.open:" + Array.from(new Uint8Array(digest)).join(".");
    if (board !== undefined) {
      if (!board || board.role === "VIEWER") localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(board));
      return;
    }
    const saved = JSON.parse(
      localStorage.getItem(key) ?? "null",
    ) as OpenBoard | null;
    if (saved?.expiresAt && Date.parse(saved.expiresAt) > Date.now())
      return saved;
    localStorage.removeItem(key);
  } catch {
    return;
  }
}
export async function prepareShell() {
  if (!("serviceWorker" in navigator) || !navigator.onLine) return;
  await navigator.serviceWorker.register("/offline.js");
  await navigator.serviceWorker.ready;
  const cache = await caches.open("sync-shell-v2");
  await cache.add(new Request("/board-offline.html", { cache: "reload" }));
}

// Keep a registry for browsers without indexedDB.databases(). Its keys never
// contain a bearer token or share URL. Enumeration also covers pre-8.5 caches.
export function offlineName(username: string, room: string) {
  const name = "sync:" + username + ":" + room;
  try {
    localStorage.setItem("sync.db:" + name, "1");
  } catch {
    /* restricted storage */
  }
  return name;
}
export async function clearOffline(username: string, boardId?: string) {
  const prefix = "sync:" + username + ":";
  const matches = (name: string) =>
    boardId
      ? name === prefix + boardId || name.startsWith(prefix + boardId + "~")
      : name.startsWith(prefix);
  const names = new Set<string>();
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith("sync.db:") && matches(key.slice("sync.db:".length)))
      names.add(key.slice("sync.db:".length));
    if (!key.startsWith("sync.open:")) continue;
    try {
      const board = JSON.parse(
        localStorage.getItem(key) ?? "null",
      ) as OpenBoard | null;
      if (board?.username !== username || (boardId && board.id !== boardId))
        continue;
      names.add(
        prefix + board.id + (board.generation ? "~" + board.generation : ""),
      );
      localStorage.removeItem(key);
    } catch {
      if (!boardId) localStorage.removeItem(key);
    }
  }
  if (typeof indexedDB === "undefined") return;
  if (indexedDB.databases) {
    const databases = await indexedDB.databases().catch(() => []);
    for (const { name } of databases)
      if (name && matches(name)) names.add(name);
  }
  await Promise.all(
    [...names].map(
      (name) =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.deleteDatabase(name);
          request.onsuccess = () => {
            localStorage.removeItem("sync.db:" + name);
            resolve();
          };
          request.onerror = request.onblocked = () =>
            reject(new Error("삭제 대기 중"));
        }),
    ),
  );
}
