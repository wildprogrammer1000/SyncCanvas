// Do not intercept REST, images, authentication or unrelated routes.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (
    request.method === "GET" &&
    url.origin === self.location.origin &&
    /^\/fonts\/[A-Za-z-]+-v\d+\.(woff2|bin)$/.test(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open("sync-fonts-v1");
        const hit = await cache.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.status === 200)
          await cache.put(request, response.clone()).catch(() => {});
        return response;
      })(),
    );
    return;
  }
  if (
    request.mode !== "navigate" ||
    url.origin !== self.location.origin ||
    url.pathname !== "/" ||
    !(url.searchParams.has("board") || url.searchParams.has("join"))
  )
    return;
  event.respondWith(
    fetch(request).catch(async () => {
      const cache = await caches.open("sync-shell-v2");
      return (await cache.match("/board-offline.html")) || Response.error();
    }),
  );
});
