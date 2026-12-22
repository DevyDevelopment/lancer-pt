// Lets the app open with no signal, and keeps repeat visits from downloading everything again.
// Files with a hash in their name never change, so they are served from the cache. The page
// itself always comes from the network first, so updates arrive the next time the app opens.
const CACHE = 'lancer-pt-v1';
const FOREVER = /^\/(_expo\/static|assets)\//;
const FIXED = /^\/(models|audio)\//; // bump CACHE if one of these files is ever replaced

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/install')) return; // separate page, not the app
  if (request.mode === 'navigate') event.respondWith(page(request));
  else if (FOREVER.test(url.pathname) || FIXED.test(url.pathname)) event.respondWith(cacheFirst(request));
});

async function page(request) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) {
      await cache.put('/', fresh.clone());
      await dropOldBundles(cache, await fresh.clone().text());
    }
    return fresh;
  } catch (e) {
    return (await cache.match('/')) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const range = request.headers.get('range');
  let full = await cache.match(request.url);
  if (!full) {
    full = await fetch(range ? request.url : request);
    if (full.status === 200) await cache.put(request.url, full.clone());
  }
  return range && full.status === 200 ? part(full, range) : full;
}

// Audio players ask for a file in pieces, and Safari won't play it if it gets the whole file back.
async function part(full, range) {
  const data = await full.arrayBuffer();
  const [, from, to] = range.match(/bytes=(\d*)-(\d*)/) || [];
  const start = from ? Number(from) : Math.max(0, data.byteLength - Number(to));
  const end = from && to ? Math.min(Number(to), data.byteLength - 1) : data.byteLength - 1;
  if (!(start <= end)) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${data.byteLength}` } });
  return new Response(data.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': full.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${data.byteLength}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

// After an update, remove the previous version's code.
async function dropOldBundles(cache, html) {
  const main = html.match(/\/_expo\/static\/js\/web\/index-[^"']+\.js/)?.[0];
  if (!main || await cache.match(main)) return;
  for (const request of await cache.keys()) {
    if (new URL(request.url).pathname.startsWith('/_expo/static/js/')) await cache.delete(request);
  }
}
