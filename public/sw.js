const CACHE_NAME = 'teenz-chatroom-v1778068335'

self.addEventListener('install', (event) => {
  self.skipWaiting()
  // save the app shell right away so the app opens with no connection
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(['/', '/index.html'])).catch(() => {}))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    }).then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  // Network first strategy - always get fresh content
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const responseClone = response.clone()
        caches.open(CACHE_NAME).then((cache) => {
          if (event.request.method === 'GET') {
            cache.put(event.request, responseClone)
          }
        })
        return response
      })
      .catch(async () => {
        // offline: serve what we saved; for any page address fall back to the saved app shell so navigation still works
        const hit = await caches.match(event.request)
        if (hit) return hit
        if (event.request.mode === 'navigate') return (await caches.match('/index.html')) || (await caches.match('/')) || Response.error()
        return Response.error()
      })
  )
})

// Tell all clients to reload when new version available
self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') {
    self.skipWaiting()
  }
})
