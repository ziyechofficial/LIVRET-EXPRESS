// Service Worker minimal de LIVRET EXPRESS (Étape 1)
// Prépare l'installation PWA sans mettre en cache les requêtes API ou authentifiées.

const CACHE_NAME = "livret-express-shell-v2";
const SHELL_ASSETS = ["/manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  // Ne jamais mettre en cache les navigations HTML Next.js ni les routes API
  // afin d'éviter le chargement de chunks obsolètes après un déploiement.
  if (request.mode === "navigate" || url.pathname.startsWith("/api/")) {
    return;
  }

  event.respondWith(
    fetch(request).catch(() => caches.match(request))
  );
});
