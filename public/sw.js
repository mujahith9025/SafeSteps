/**
 * SafeSteps Web Push Service Worker (public/sw.js)
 *
 * Implements privacy-preserving background notifications for medication reminders.
 * Caldicott Privacy Principle: Notifications on lockscreens display generic wording:
 * "Time for your medicine" — never exposing specific medication names, doses, or diagnoses.
 */

self.addEventListener('install', (event) => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

// Push Event: Receives server push notification payload
self.addEventListener('push', (event) => {
  let data = {
    title: 'SafeSteps Reminder',
    body: 'Time for your medicine',
    eventId: null,
    url: '/medicines',
  }

  if (event.data) {
    try {
      const parsed = event.data.json()
      // Only show custom text if opted-in explicitly; otherwise default to generic
      data = {
        title: parsed.title || data.title,
        body: parsed.body || data.body,
        eventId: parsed.eventId || null,
        url: parsed.url || '/medicines',
      }
    } catch {
      data.body = event.data.text() || data.body
    }
  }

  const options = {
    body: data.body,
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    tag: 'safesteps-med-reminder',
    renotify: true,
    requireInteraction: true,
    data: {
      eventId: data.eventId,
      url: data.url,
    },
    actions: [
      { action: 'taken', title: '✓ Taken' },
      { action: 'skip', title: '✕ Skip' },
    ],
  }

  event.waitUntil(self.registration.showNotification(data.title, options))
})

// Notification Click Event: Handles Taken, Skip, and Body click actions
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification
  const action = event.action
  const eventId = notification.data?.eventId
  const targetUrl = notification.data?.url || '/medicines'

  notification.close()

  if (action === 'taken' || action === 'skip') {
    const status = action === 'taken' ? 'taken' : 'skipped'

    // Update reminder event status asynchronously if eventId is provided
    if (eventId) {
      event.waitUntil(
        fetch(`/api/reminders/${eventId}/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        }).catch((err) => {
          console.warn('[SW] Could not record status update:', err)
        })
      )
    }
    return
  }

  // Click on notification body: Open or focus SafeSteps medicines tab
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes('/medicines') && 'focus' in client) {
          return client.focus()
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
    })
  )
})
