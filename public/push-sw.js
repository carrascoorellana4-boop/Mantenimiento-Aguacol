// Cada versión nueva toma el control al instante; sin esto el teléfono sigue con el service worker viejo hasta cerrar todas las pestañas.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { /* payload inválido */ }
  const title = String(data.title || 'AGUACOL · Mantenimiento')
  const body = String(data.body || 'Nueva solicitud de mantenimiento')
  const url = typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//')
    ? data.url : '/'
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/icon-192.png',
    badge: '/badge-96.png',
    // El sonido lo pone el sistema; lo único que la web controla es la vibración y que vuelva a sonar si llega otro aviso
    vibrate: data.urgent ? [300, 120, 300, 120, 300] : [200, 100, 200],
    renotify: true,
    silent: false,
    tag: String(data.tag || 'aguacol-notificacion'),
    data: { url },
    requireInteraction: Boolean(data.urgent)
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.navigate(url)
        return client.focus()
      }
    }
    return clients.openWindow(url)
  })())
})
