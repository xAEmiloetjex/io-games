const CACHE_NAME = "amberkitty-arcade-v1";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/pwa.js",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/agario",
  "/agario/style.css",
  "/agario/bundle.js",
  "/slitherio",
  "/slitherio/style.css",
  "/slitherio/bundle.js",
  "/diepio",
  "/diepio/style.css",
  "/diepio/bundle.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("amberkitty-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" || url.origin !== self.location.origin ||
    url.pathname.includes("/api/") || url.pathname.endsWith("/ws")
  ) return;

  event.respondWith(
    fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)),
        );
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (request.mode === "navigate") {
        const home = await caches.match("/");
        if (home) return home;
      }
      return Response.error();
    }),
  );
});
