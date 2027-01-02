const TILE_CACHE = "sot-tiles-v1";
const SHELL_CACHE = "sot-shell-v1";
const TILE_CAP = 1500;
// Vector tiles each cover far more ground than an image tile and serve every
// zoom from 14 up, so far fewer are needed.
const VECTOR_CACHE = "sot-vector-v1";
const VECTOR_CAP = 400;
const TILEJSON_CACHE = "sot-tilejson-v1";
const TILEJSON_PATIENCE = 4000;
// Thrones, banners and tab icons. Fetched up front so the map is whole offline
// from the first visit. A test keeps this list equal to public/sprites.
const SPRITE_CACHE = "sot-sprites-v1";
const SPRITES = [
  "/sprites/banner-bidet.png",
  "/sprites/banner-flush.png",
  "/sprites/banner-plunger.png",
  "/sprites/banner-porcelain.png",
  "/sprites/ic-ledger-off.png",
  "/sprites/ic-ledger-on.png",
  "/sprites/ic-plus-on.png",
  "/sprites/ic-ranks-off.png",
  "/sprites/ic-ranks-on.png",
  "/sprites/ic-realm-off.png",
  "/sprites/ic-realm-on.png",
  "/sprites/ic-standings-off.png",
  "/sprites/ic-standings-on.png",
  "/sprites/keep-stone.png",
  "/sprites/keep.png",
  "/sprites/shield-bidet.png",
  "/sprites/shield-flush.png",
  "/sprites/shield-plunger.png",
  "/sprites/shield-porcelain.png",
  "/sprites/throne-high.png",
  "/sprites/throne-low.png",
  "/sprites/throne-mid.png",
  "/sprites/throne-unrated.png",
  "/sprites/you.png",
];
const CACHES = [TILE_CACHE, VECTOR_CACHE, TILEJSON_CACHE, SPRITE_CACHE, SHELL_CACHE];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  // Best effort: one missing sprite must not stop the worker from installing.
  event.waitUntil(
    caches.open(SPRITE_CACHE).then((cache) =>
      Promise.allSettled(SPRITES.map((url) => cache.add(new Request(url, { cache: "reload" }))))
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((n) => !CACHES.includes(n)).map((n) => caches.delete(n))
      );
      await self.clients.claim();
    })()
  );
});

const trimming = new Set();
async function trimTiles(name, cap) {
  if (trimming.has(name)) return; // fast pans schedule many trims; one at a time is enough
  trimming.add(name);
  try {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    if (keys.length > cap) {
      await Promise.all(keys.slice(0, keys.length - cap).map((k) => cache.delete(k)));
    }
  } finally {
    trimming.delete(name);
  }
}

// The TileJSON names the current, dated tile path, and old paths expire. So:
// always ask the network, and use the saved copy only when offline or stuck.
async function freshTileJson(event) {
  const cache = await caches.open(TILEJSON_CACHE);
  const saved = await cache.match(event.request);
  const network = fetch(event.request).then(async (res) => {
    if (res.ok) await cache.put(event.request, res.clone());
    return res;
  });
  if (!saved) return network;
  event.waitUntil(network.catch(() => {}));
  const patience = new Promise((resolve) => setTimeout(resolve, TILEJSON_PATIENCE));
  const res = await Promise.race([network.catch(() => null), patience]);
  return res && res.ok ? res : saved;
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);

  // Map tiles: cache-first, capped. Only tiles the user actually viewed
  // are cached (OSM tile-usage policy: no bulk downloads).
  if (url.hostname.endsWith("tile.openstreetmap.org")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(TILE_CACHE);
        const hit = await cache.match(event.request);
        if (hit) return hit;
        const res = await fetch(event.request);
        // Leaflet <img> tiles are no-cors: responses are opaque (ok=false, status 0)
        // but still cacheable and renderable.
        if (res.ok || res.type === "opaque") {
          await cache.put(event.request, res.clone());
          event.waitUntil(trimTiles(TILE_CACHE, TILE_CAP));
        }
        return res;
      })()
    );
    return;
  }

  if (url.hostname === "tiles.openfreemap.org") {
    if (url.pathname === "/planet") {
      event.respondWith(freshTileJson(event));
    } else if (url.pathname.endsWith(".pbf")) {
      // Same deal as the image tiles: cache-first, capped, only what was viewed.
      event.respondWith(
        (async () => {
          const cache = await caches.open(VECTOR_CACHE);
          const hit = await cache.match(event.request);
          if (hit) return hit;
          const res = await fetch(event.request);
          if (res.ok) {
            event.waitUntil(
              cache
                .put(event.request, res.clone())
                .then(() => trimTiles(VECTOR_CACHE, VECTOR_CAP))
                .catch(() => {}) // the tile scrolled away mid-download, or storage is full
            );
          }
          return res;
        })()
      );
    }
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // freshness is app-controlled

  // Sprites keep their names across deploys: answer from cache at once and
  // refresh behind the scenes, so redrawn art shows up on the next visit.
  if (url.pathname.startsWith("/sprites/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SPRITE_CACHE);
        const hit = await cache.match(event.request);
        const fresh = fetch(event.request).then(async (res) => {
          if (res.ok) await cache.put(event.request, res.clone());
          return res;
        });
        if (!hit) return fresh;
        event.waitUntil(fresh.catch(() => {}));
        return hit;
      })()
    );
    return;
  }

  // Hashed build assets: cache-first.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        const hit = await cache.match(event.request);
        if (hit) return hit;
        const res = await fetch(event.request);
        if (res.ok) await cache.put(event.request, res.clone());
        return res;
      })()
    );
    return;
  }

  // App shell: network-first with cached fallback so the app opens offline.
  // Only the home shell is cached — caching under a fixed "/" key for every
  // path would let /moderation poison the fallback for anonymous users.
  if (event.request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const res = await fetch(event.request);
          if (res.ok && !res.redirected && url.pathname === "/") {
            await cache.put("/", res.clone());
          }
          return res;
        } catch {
          return (await cache.match("/")) || Response.error();
        }
      })()
    );
  }
});

// Alerts for moderators: a photo to approve, or new feedback.
self.addEventListener("push", (event) => {
  let alert = {};
  try {
    alert = event.data ? event.data.json() : {};
  } catch {
    // show the generic text below
  }
  event.waitUntil(
    self.registration.showNotification(alert.title || "Shame of Thrones", {
      body: alert.body || "Something new needs a look.",
      icon: "/sprites/throne-high.png",
      data: { link: alert.link },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = event.notification.data && event.notification.data.link;
  // Only ever open our own pages.
  const path = typeof link === "string" && /^\/(?!\/)/.test(link) ? link : "/";
  event.waitUntil(self.clients.openWindow(path));
});
