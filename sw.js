const CACHE_NAME = "somareset-v2.7.2";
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
  "somareset-v2.7.1"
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
  if (LEGACY_CACHE_NAMES.indexOf(name) !== -1) return true;
  return name.indexOf("somareset-v") === 0;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter(isObsoleteSomaResetCache).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200 || response.type !== "basic") {
          return response;
        }
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      }).catch(() => caches.match("./index.html"));
    })
  );
});
