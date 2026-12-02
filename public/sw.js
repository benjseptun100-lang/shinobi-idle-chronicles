/**
 * Service worker de Shinobi - Idle Chronicles.
 *
 * Stratégies :
 * - navigation : réseau d'abord (la dernière version publiée l'emporte),
 *   repli sur la copie en cache pour le jeu hors-ligne ;
 * - ressources statiques (assets hachés, illustrations, icônes) :
 *   cache d'abord, mise en cache au premier passage ;
 * - API (/api/*) : réseau uniquement, jamais mise en cache.
 *
 * Le cache est versionné : à chaque déploiement, la nouvelle version du
 * service worker supprime les caches obsolètes à l'activation.
 */

const CACHE = "sic-cache-v1";
const NAVIGATION_FALLBACK = "/";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(NAVIGATION_FALLBACK).catch(() => undefined))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // réseau uniquement
  if (url.pathname === "/sw.js" || url.pathname.endsWith(".webmanifest")) return;

  // Navigation : réseau d'abord, cache de secours.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches
            .open(CACHE)
            .then((cache) => cache.put(NAVIGATION_FALLBACK, copy))
            .catch(() => undefined);
          return response;
        })
        .catch(() =>
          caches
            .match(NAVIGATION_FALLBACK)
            .then((hit) => hit || caches.match(request))
            .then((hit) => hit || Response.error())
        )
    );
    return;
  }

  // Ressources statiques : cache d'abord, remplissage au premier passage.
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok && response.type === "basic") {
            const copy = response.clone();
            caches
              .open(CACHE)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
    )
  );
});
