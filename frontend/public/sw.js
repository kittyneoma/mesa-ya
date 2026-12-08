// Service Worker de MesaYa
// Recibe notificaciones Push y muestra información de diagnóstico.

self.addEventListener('install', (event) => {
  console.log('[SW] Instalando Service Worker');
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  console.log('[SW] Service Worker activado');
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  console.log('[SW] ¡Evento PUSH recibido!');

  event.waitUntil((async () => {
    let datos = {};

    try {
      const contenido = event.data ? event.data.text() : '';
      console.log('[SW] Payload recibido:', contenido);

      try {
        datos = contenido ? JSON.parse(contenido) : {};
      } catch {
        datos = {
          title: 'MesaYa',
          body: contenido
        };
      }

      const titulo = datos.title || 'MesaYa';

      await self.registration.showNotification(titulo, {
        body: datos.body || 'Tienes una actualización de tu reserva.',
        icon: '/favicon.ico',
        badge: '/favicon.ico',
        tag: datos.tag || 'mesaya-push',
        data: {
          url: datos.url || '/'
        },
        requireInteraction: true
      });

      console.log('[SW] Notificación mostrada:', titulo);

      const ventanas = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true
      });

      ventanas.forEach((ventana) => {
        ventana.postMessage({
          tipo: 'PUSH_RECIBIDO',
          payload: datos
        });
      });

    } catch (error) {
      console.error('[SW] Error procesando PUSH:', error);

      await self.registration.showNotification('MesaYa', {
        body: 'Recibiste una notificación, pero ocurrió un error al procesarla.'
      });
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const url = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    }).then((ventanas) => {
      for (const ventana of ventanas) {
        if ('focus' in ventana) {
          if ('navigate' in ventana) ventana.navigate(url);
          return ventana.focus();
        }
      }

      return self.clients.openWindow(url);
    })
  );
});