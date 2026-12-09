const CACHE_NAME = "somareset-v2.7.3";
const LEGACY_CACHE_NAMES = [
  "somaenergy-v1.4",
  "somaenergy-v1.5",
  "somaenergy-mvp-v1.7",
  "somaenergy-mvp-v1.8",
  "somareset-v2.0",
  "somareset-v2.1",
  "somareset-v2.2",
  "somareset-v2.3",
  "somareset-v2.4",
  "somareset-v2.5",
  "somareset-v2.6",
  "somareset-v2.7",
  "somareset-v2.7.1",
  "somareset-v2.7.2"
];
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

function isObsoleteSomaResetCache(name) {
  if (name === CACHE_NAME) return false;
  return LEGACY_CACHE_NAMES.indexOf(name) !== -1 || name.indexOf("somareset-v") === 0;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(ASSETS);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter(isObsoleteSomaResetCache).map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const scopePath = new URL(self.registration.scope).pathname;
  if (url.origin !== self.location.origin || !url.pathname.startsWith(scopePath)) return;

  if (request.mode === "navigate") {
    // Fresh shell when online; cached shell when offline. Never rewrite the URL.
    event.respondWith(
      fetch(request).catch(async () => {
        const direct = await caches.match(request);
        return direct || (await caches.match("./index.html")) || Response.error();
      })
    );
    return;
  }

  // All app assets are version-precached. Missing/offline assets fail as their own type,
  // never as an HTML document with status 200.
  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});
