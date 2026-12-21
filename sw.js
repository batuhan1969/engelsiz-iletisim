const CACHE = 'engelsiz-iletisim-v10'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      // Bypass the browser HTTP cache so the precached shell is the freshly deployed one.
      try {
        const fresh = await fetch(new Request('./', { cache: 'no-store' }))
        if (fresh && fresh.ok) await cache.put('./', fresh)
      } catch {
        // Offline during install: fall back to whatever addAll can get.
      }
      await cache.addAll(['./manifest.webmanifest', './favicon.svg'])
    }),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))),
  )
  self.clients.claim()
})

function isHtmlRequest(request) {
  if (request.mode === 'navigate') return true
  const url = new URL(request.url)
  return url.pathname.endsWith('/') || url.pathname.endsWith('.html')
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (isHtmlRequest(request)) {
    // Network-first, bypassing GitHub Pages' 10-minute HTTP cache, so a new
    // index.html (pointing at the new bundles) is served immediately.
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(CACHE).then((cache) => cache.put('./', copy))
          }
          return response
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => cached || caches.match('./'))
            .then((cached) => cached || caches.match('./index.html')),
        ),
    )
    return
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone()
        caches.open(CACHE).then((cache) => cache.put(request, copy))
        return response
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('./'))),
  )
})
