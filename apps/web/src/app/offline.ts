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
