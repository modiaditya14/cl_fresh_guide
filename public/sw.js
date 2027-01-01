// Service worker: lets FreshKit open offline after a visit.
//
// How it works, in plain words:
// - Pages (HTML): try the network first, so readers get the newest version.
//   Keep a copy. If the network fails, show the copy, or the offline page.
// - Built files in /_astro/ (CSS, JS, fonts): their names change when the
//   content changes, so keep a copy and reuse it.
// - Everything else (map tiles, other websites, the events file) is not touched.
// - A message or poster shared to FreshKit from another app is kept on the phone
//   until the "Add an event" page picks it up (src/lib/shared.ts).
//
// IMPORTANT: the browser updates this worker only when THIS FILE changes byte by byte.
// When you change the caching rules here, bump CACHE_NAME below.

const CACHE_NAME = 'freshkit-v5';
const SHARE_CACHE = 'freshkit-shared'; // the same name as in src/lib/shared.ts
const PRECACHE = ['/', '/seniors/', '/offline/', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE))
  );
  // Do not take over at once. The page asks the reader first (see src/components/PwaSetup.astro).
});

self.addEventListener('activate', (event) => {
  // Delete copies saved by older versions of this worker.
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((name) => name !== CACHE_NAME && name !== SHARE_CACHE).map((name) => caches.delete(name)))
    ).then(() => self.clients.claim())
  );
});

// The page sends this when the reader taps "Reload" on the update message.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // leave other websites alone

  // The "share_target" in manifest.webmanifest: Android's Share menu sends things here.
  if (request.method === 'POST' && url.pathname === '/share') {
    event.respondWith(keepShared(request));
    return;
  }
  if (request.method !== 'GET') return;
  if (url.pathname.startsWith('/api/')) return; // sign-in and submissions are never saved

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (url.pathname.startsWith('/_astro/')) {
    event.respondWith(cacheFirst(request));
  }
});

// Keep what was shared, then open the form that uses it. Nothing goes to the server here.
async function keepShared(request) {
  try {
    const form = await request.formData();
    await caches.delete(SHARE_CACHE); // anything left from an earlier share
    const cache = await caches.open(SHARE_CACHE);
    const poster = form.get('poster');
    if (poster && typeof poster !== 'string' && poster.size) {
      await cache.put('/shared/poster', new Response(poster, { headers: { 'Content-Type': poster.type } }));
    }
    const words = { title: form.get('title'), text: form.get('text'), url: form.get('url'), at: Date.now() };
    await cache.put('/shared/words', new Response(JSON.stringify(words)));
  } catch (error) {
    // Could not keep it (no space, say): the form opens empty.
  }
  return Response.redirect(new URL('/events/add/', self.location.origin).href, 303);
}

async function networkFirstPage(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    // A page that has been taken down shouldn't stay readable offline.
    else if (response.status === 404 || response.status === 410) await cache.delete(request, { ignoreSearch: true });
    return response;
  } catch (error) {
    const saved = (await cache.match(request)) || (await cache.match(request.url.replace(/\?.*$/, '')));
    if (saved) return saved;
    return (await cache.match('/offline/')) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}
