// No interception outside /p/. In particular, keys, APIs and audio responses
// never enter this cache. Media is verified and committed in IndexedDB.
const BUILD = '08'
const PREFIX = 'ingredient-ui-'
const CACHE = PREFIX + BUILD
const path = name => new URL(name, self.registration.scope).href
const page = path('go.html')
const urls = ['go.html', 'conductor.json', 'emblem.svg', 'touch.png', 'app-192.png', 'app-512.png',
  '../fonts/Manrope500-ru.woff', '../fonts/Manrope700-ru.woff',
  ...['ui.css', 'app.js', 'program.js', 'storage.js', 'engine.js', 'packets.js', 'deck.js'].map(x => x + '?b=' + BUILD)].map(path)
const loadUI = async () => {
  const cache = await caches.open(CACHE)
  const request = u => new Request(u, {cache:'reload', credentials:'omit', redirect:'error'})
  const document = await fetch(request(page+'?b='+BUILD))
  // A release can switch while a phone is downloading. Never claim offline
  // readiness for HTML that imports files from another version.
  const text = await document.clone().text()
  if (!document.ok || !text.includes('src="./app.js?b='+BUILD+'"') ||
      !text.includes('href="./ui.css?b='+BUILD+'"')) throw new Error('Mismatched document')
  await cache.addAll(urls.filter(u => u!==page).map(request))
  await cache.put(page, document)
}
self.addEventListener('install', event => event.waitUntil(loadUI()))
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim()
  for (const name of await caches.keys()) {
    if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name)
  }
})()))
self.addEventListener('message', event => {
  if (event.data === 'apply-update') event.waitUntil(self.skipWaiting())
  if (event.data !== 'check' || !event.ports[0]) return
  event.waitUntil((async () => {
    try {
      const c = await caches.open(CACHE)
      const missing = await Promise.all(urls.map(u => c.match(u).then(r => !r?.ok)))
      if (missing.includes(true)) await loadUI()
      event.ports[0].postMessage('cached')
    } catch { event.ports[0].postMessage('missing') }
  })())
})
self.addEventListener('fetch', event => {
  const {request} = event
  if (request.method !== 'GET') return
  const u = new URL(request.url)
  u.hash = ''
  const key = request.mode === 'navigate' && u.origin + u.pathname === page ? page : u.href
  if (urls.includes(key)) {
    event.respondWith(caches.open(CACHE).then(c => c.match(key)).then(cached => cached || fetch(request)))
  }
})
