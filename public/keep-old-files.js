// Runs inside the service worker. A new release removes the files of the one before it, but a page that is still open
// keeps running the old code and may ask for one of them, for example when a chart loads. So the old code files stay
// available for a few releases.
const PREFIX = `shea-old-${self.registration.scope}-`
const RELEASES = 4
const isCode = (url) => url.startsWith(`${self.registration.scope}assets/`) && /\.(js|css)$/.test(url)

async function keepOldFiles() {
  const names = await caches.keys()
  const current = names.find((n) => n.startsWith('workbox-precache') && n.endsWith(self.registration.scope))
  if (!current) return // first visit
  const from = await caches.open(current)
  const files = (await from.keys()).filter((r) => isCode(r.url))
  if (files.length === 0) return
  const to = await caches.open(PREFIX + Date.now())
  await Promise.all(files.map(async (r) => { const file = await from.match(r); if (file) await to.put(r, file) }))
  const old = (await caches.keys()).filter((n) => n.startsWith(PREFIX)).sort()
  await Promise.all(old.slice(0, -RELEASES).map((n) => caches.delete(n)))
}

// Never let this stop an update.
self.addEventListener('install', (e) => e.waitUntil(keepOldFiles().catch(() => {})))
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !isCode(e.request.url)) return
  e.respondWith(caches.match(e.request, { ignoreVary: true }).catch(() => undefined).then((file) => file ?? fetch(e.request)))
})
