// Dog Tracker – offline cache.
// Put this file in the same folder as index.html and the mp3s.
// If you ever replace an mp3 or the icon, change the version below so phones fetch the new copy.
const CACHE = 'dog-tracker-v3';

const ASSETS = [
  './',
  './index.html',
  './dog-icon.png',
  './thing-theme.mp3',
  './putmutt.mp3',
  './eatdog.mp3',
  './wholetdogsout.mp3',
  './itsgone.mp3',
  './smashedup.mp3',
  './radiosgone.mp3',
  './blewgenerator.mp3',
  './firstweek.mp3',
  './noticedog.mp3',
  './flamethrower.mp3',
  './cleankitchen.mp3',
  './gottoblood.mp3',
  './storehouse.mp3',
  './tractor.mp3',
  './stormhitting.mp3'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      // Add files one by one so a single missing file doesn't block the rest
      .then(cache => Promise.all(ASSETS.map(url => cache.add(url).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // The page itself: try the network first so updates show up, fall back to the saved copy offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  // Audio, icon, fonts: use the saved copy, otherwise fetch and save it.
  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !isFont) return;

  event.respondWith(fromCacheOrNetwork(req).catch(() => fetch(req)));
});

async function fromCacheOrNetwork(req) {
  const cache = await caches.open(CACHE);
  const key = req.url;
  let res = await cache.match(key, { ignoreSearch: false });

  if (!res) {
    // Fetch the whole file (no Range header) so it can be cached, then serve what was asked for.
    const full = await fetch(new Request(key, { mode: req.mode === 'no-cors' ? 'no-cors' : 'cors', credentials: 'same-origin' }))
      .catch(() => fetch(key));
    if (full && (full.ok || full.type === 'opaque')) {
      await cache.put(key, full.clone()).catch(() => {});
    }
    res = full;
  }

  return withRange(req, res);
}

// Safari asks for audio in byte ranges and won't play a full response to a range request.
async function withRange(req, res) {
  const range = req.headers.get('range');
  if (!range || !res || res.status !== 200 || res.type === 'opaque') return res;

  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  if (!m) return new Response(buf, { status: 200, headers: res.headers });

  let start, end;
  if (m[1] === '' && m[2] !== '') {          // "bytes=-500": the last 500 bytes
    start = Math.max(0, size - parseInt(m[2], 10));
    end = size - 1;
  } else {
    start = m[1] === '' ? 0 : parseInt(m[1], 10);
    end = m[2] === '' ? size - 1 : Math.min(parseInt(m[2], 10), size - 1);
  }
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }

  const slice = buf.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(slice.byteLength),
      'Accept-Ranges': 'bytes'
    }
  });
}
