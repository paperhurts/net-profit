/*
 * Net Profit's service worker, so the game installs as an app and plays with no signal.
 * The page comes from the network whenever there is one, so a new version arrives on the next
 * open, and from the cache when there is none. Each time the page is fetched, the cache keeps
 * the scripts and styles that page uses and drops the ones an older page used: their names
 * carry a hash of what is in them, so a name never changes what it holds, and they come from
 * the cache first. The font and the icons come from the cache and are refreshed behind it.
 * Saves are not here: they stay in localStorage, which this never touches.
 */
const CACHE = 'netprofit';
// A server may say its answer varies by the asking page's origin (vite preview does): a script kept from a plain
// fetch must still answer the page's request for it as a module, so lookups ignore that.
const ANY = { ignoreVary: true };
const PAGE = new URL('./', self.registration.scope).href;
/** The player's guide, a page of its own beside the game, kept for when there is no signal too. */
const GUIDE = new URL('guide.html', self.registration.scope).href;
/** The font the game and its guide are lettered in; its rarer letters are kept once something is written in them. */
const FONT = ['fonts/grandstander.css', 'fonts/grandstander-latin.woff2'].map(
  (f) => new URL(f, self.registration.scope).href,
);
const isAsset = (url) => url.origin === self.location.origin && url.pathname.includes('/assets/');
/** Where an older version of the game had its font from. */
const isOldFont = (url) =>
  url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

/** Keep a fresh copy of the page, and exactly the assets it uses. */
async function keepPage(cache, res) {
  const html = await res.clone().text();
  const want = new Set(
    [...html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)].map((m) => new URL(m[1], PAGE).href),
  );
  // The new scripts first, all of them; then the page that names them; and only then are the old ones let go. With the signal
  // lost part way, what is kept is still a whole game.
  await Promise.all(
    [...want].map(async (u) => {
      if (await cache.match(u, ANY)) return;
      const r = await fetch(u);
      if (!r.ok) throw new Error(`${r.status} ${u}`);
      await cache.put(u, r);
    }),
  );
  await cache.put(PAGE, res);
  for (const req of await cache.keys())
    if (isAsset(new URL(req.url)) && !want.has(req.url)) await cache.delete(req);
}

/** A page as the server has it now, or a throw. */
async function current(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

/** Whether what is kept at an address is a page from when the game had its font from Google. */
async function lettersFromGoogle(cache, url) {
  const res = await cache.match(url, ANY);
  return !!res && (await res.text()).includes('fonts.googleapis.com');
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Each kept whatever becomes of the others.
      await Promise.allSettled([
        current(PAGE).then((res) => keepPage(cache, res)),
        current(GUIDE).then((res) => cache.put(GUIDE, res)),
        cache.addAll(FONT),
      ]);
      // What was kept of Google's font is let go, unless a page kept here is still lettered in it: its update cut short,
      // or the host still handing out the old one just after a release.
      if ((await lettersFromGoogle(cache, PAGE)) || (await lettersFromGoogle(cache, GUIDE))) return;
      for (const req of await cache.keys())
        if (isOldFont(new URL(req.url))) await cache.delete(req);
    })().catch(() => {}),
  );
});

self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/** The page's request, asking the server whether it has changed; the request itself where that cannot be made. */
function revalidating(req) {
  try {
    return new Request(req, { cache: 'no-cache' });
  } catch {
    return req;
  }
}

/** What was kept to open in place of this address: the guide for the guide, and for anything else the game. */
async function kept(url) {
  return (
    (url.href.split('#')[0] === GUIDE && (await caches.match(GUIDE, ANY))) ||
    (await caches.match(PAGE, ANY))
  );
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // Asked for fresh (the game checking for a new version): straight to the network, not kept.
  if (req.method !== 'GET' || req.cache === 'no-store') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    // Checked with the server every time (a cheap not-modified when nothing has changed): a page held
    // in the browser's own cache for a few minutes after a deploy would load the old game again.
    e.respondWith(
      fetch(revalidating(req))
        .then(async (res) => {
          // The host in trouble, or the game gone from it for a moment: the kept game, not the host's error page.
          const ours = url.pathname === new URL(PAGE).pathname || url.href.split('#')[0] === GUIDE;
          if (res.status >= 500 || (ours && res.status >= 400)) return (await kept(url)) || res;
          if (res.ok && url.pathname === new URL(PAGE).pathname) {
            const copy = res.clone();
            e.waitUntil(
              caches
                .open(CACHE)
                .then((c) => keepPage(c, copy))
                .catch(() => {}),
            );
          } else if (res.ok && url.href.split('#')[0] === GUIDE) {
            const copy = res.clone();
            e.waitUntil(
              caches
                .open(CACHE)
                .then((c) => c.put(GUIDE, copy))
                .catch(() => {}),
            );
          }
          return res;
        })
        // No signal: the guide from what was kept, and anything else the game.
        .catch(async () => (await kept(url)) || Response.error()),
    );
    return;
  }
  if (isAsset(url)) {
    e.respondWith(
      caches.match(req, ANY).then(
        (hit) =>
          hit ??
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy)));
            }
            return res;
          }),
      ),
    );
    return;
  }
  // Asked for by an old game or guide only, one kept or one still open.
  if (isOldFont(url)) {
    e.respondWith(caches.match(req, ANY).then((hit) => hit ?? fetch(req)));
    return;
  }
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.open(CACHE).then(async (c) => {
        const hit = await c.match(req, ANY);
        const fresh = fetch(req)
          .then((res) => {
            if (res.ok) c.put(req, res.clone());
            return res;
          })
          .catch(() => hit ?? Response.error());
        if (hit) {
          e.waitUntil(fresh.then(() => {}));
          return hit;
        }
        return fresh;
      }),
    );
  }
});
