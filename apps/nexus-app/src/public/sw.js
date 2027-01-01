const CACHE = "nexus-v4";
const SHELL = ["/", "/app.js", "/manifest.webmanifest", "/icon-192.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))));
self.addEventListener("fetch", (e) => {
  if (new URL(e.request.url).pathname.startsWith("/api/")) return; // never cache API
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
