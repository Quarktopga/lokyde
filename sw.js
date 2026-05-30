const CACHE_NAME = "lokyde-v3";
const APP_ASSETS = [
  "./",
  "./index.html",
  "./login.html",
  "./signup-member.html",
  "./signup-supervisor.html",
  "./join.html",
  "./supervisor-home.html",
  "./supervisor-settings.html",
  "./supervisor-rooms.html",
  "./supervisor-room-form.html",
  "./supervisor-members.html",
  "./supervisor-stats.html",
  "./member-home.html",
  "./room.html",
  "./member-reservations.html",
  "./member-profile.html",
  "./contact.html",
  "./mentions-legales.html",
  "./confidentialite.html",
  "./cgu.html",
  "./cookies.html",
  "./styles.css",
  "./js/core.js",
  "./js/analytics.js",
  "./js/pages.js",
  "./lokydedashboard/index.html",
  "./lokydedashboard/dashboard.css",
  "./lokydedashboard/dashboard.js",
  "./supabase-config.js",
  "./manifest.webmanifest",
  "./lokyde.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") {
    return;
  }

  if (new URL(request.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          if (cached) return cached;
          if (request.mode === "navigate") {
            const url = new URL(request.url);
            const scopePath = new URL(self.registration.scope).pathname;
            const relativePath = url.pathname.startsWith(scopePath)
              ? url.pathname.slice(scopePath.length) || "index.html"
              : url.pathname.split("/").pop() || "index.html";
            return (await caches.match(`./${relativePath}`)) || caches.match("./index.html");
          }
          return caches.match("./index.html");
        });

      return cached || networkFetch;
    })
  );
});
