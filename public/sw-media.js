/* EChineseZ service worker add-on: answer media Range requests from the precache.
 *
 * Loaded by the generated service worker (vite.config.ts → workbox.importScripts) BEFORE
 * Workbox registers its routes, so this fetch listener runs first. Browsers ask for audio with
 * a `Range` header; Safari in particular will not play a recording when a service worker
 * answers that with a plain 200, which would leave the learner without audio offline. For
 * those requests only, this listener slices the precached file into a proper 206 Partial
 * Content response. Every other request falls through to Workbox untouched.
 */
/* global self, caches, Response */
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const range = request.headers.get('range');
  if (!range || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/audio/')) return;
  event.respondWith(partialResponse(request, range));
});

async function partialResponse(request, range) {
  // Precache keys carry a revision query (?__WB_REVISION__=…), hence ignoreSearch.
  const cached = await caches.match(request.url, { ignoreSearch: true, ignoreVary: true });
  if (!cached) return fetch(request);
  const body = await cached.blob();
  const size = body.size;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  let start;
  let end;
  if (match && (match[1] !== '' || match[2] !== '')) {
    if (match[1] === '') {
      // bytes=-N: the last N bytes
      start = Math.max(0, size - Number(match[2]));
      end = size - 1;
    } else {
      start = Number(match[1]);
      end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
    }
  }
  if (start === undefined || end === undefined || start > end || start >= size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  const slice = body.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': cached.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Length': String(slice.size),
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Accept-Ranges': 'bytes',
    },
  });
}
