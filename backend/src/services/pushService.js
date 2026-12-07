// notificaciones push  / Web Push con claves VAPID
// si no estan configuradas las claves, el servicio no hace nada y la aplicacion sigue funcionando

const webpush = require('web-push');
const PushSubscription = require('../models/PushSubscription');
const Restaurant = require('../models/Restaurant');

const configurado = () => {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return false;
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  return true;
};

// el servidor solo acepta endpoints de servicios push conocidos (evita que alguien
// haga que el servidor envie peticiones a direcciones internas)
const HOSTS_PERMITIDOS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com'];
const endpointPermitido = (endpoint) => {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:') return false;
    return HOSTS_PERMITIDOS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  } catch (err) {
    return false;
  }
};

// envia una notificacion a todos los dispositivos de un usuario; devuelve cuantas se enviaron
const sendToUser = async (userId, payload) => {
  try {
    if (!userId || !configurado()) return 0;
    const suscripciones = await PushSubscription.findByUserId(userId);
    let enviadas = 0;
    await Promise.all(suscripciones.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 3600 }
        );
        enviadas += 1;
      } catch (err) {
        // 404/410: el navegador ya no existe o cancelo la suscripcion
        if (err.statusCode === 404 || err.statusCode === 410) await PushSubscription.deleteByEndpoint(s.endpoint);
        else console.error('Error enviando notificacion push:', err.statusCode || err.message);
      }
    }));
    return enviadas;
  } catch (err) {
    console.error('Error en el servicio de notificaciones:', err.message);
    return 0;
  }
};

const fecha = (d) => (typeof d === 'string' ? d : new Date(d).toISOString()).slice(0, 10);
const hora = (t) => String(t).slice(0, 5);
const detalle = (r) => `${r.party_size} persona${r.party_size > 1 ? 's' : ''} el ${fecha(r.reservation_date)} a las ${hora(r.reservation_time)}`;

const nombreRestaurante = async (restaurant, id) => {
  const r = restaurant || (await Restaurant.findById(id));
  return r;
};

// una reserva nueva: avisa al cliente y al dueño del restaurante
const notifyReservationCreated = async ({ reservation, restaurant }) => {
  try {
    if (!configurado()) return;
    const r = await nombreRestaurante(restaurant, reservation.restaurant_id);
    await Promise.all([
      sendToUser(reservation.user_id, {
        title: 'Reserva recibida',
        body: `${r?.name || 'Tu restaurante'}: ${detalle(reservation)}. Está pendiente de confirmación.`,
        url: '/my-reservations',
      }),
      sendToUser(r?.user_id, {
        title: 'Nueva reserva',
        body: `Reserva de ${detalle(reservation)}.`,
        url: '/owner/dashboard',
      }),
    ]);
  } catch (err) {
    console.error('Error al notificar la reserva:', err.message);
  }
};

// el restaurante confirma o cancela: avisa al cliente
const notifyStatusChanged = async ({ reservation, status }) => {
  try {
    if (!configurado()) return;
    const textos = {
      confirmed: ['Reserva confirmada', 'ha sido confirmada'],
      cancelled: ['Reserva cancelada', 'fue cancelada por el restaurante'],
    };
    if (!textos[status]) return;
    const r = await nombreRestaurante(null, reservation.restaurant_id);
    await sendToUser(reservation.user_id, {
      title: textos[status][0],
      body: `Tu reserva en ${r?.name || 'el restaurante'} (${detalle(reservation)}) ${textos[status][1]}.`,
      url: '/my-reservations',
    });
  } catch (err) {
    console.error('Error al notificar el cambio de estado:', err.message);
  }
};

// el cliente cancela: avisa al dueño del restaurante
const notifyCancelledByUser = async ({ reservation }) => {
  try {
    if (!configurado()) return;
    const r = await nombreRestaurante(null, reservation.restaurant_id);
    await sendToUser(r?.user_id, {
      title: 'Reserva cancelada',
      body: `Un cliente canceló su reserva de ${detalle(reservation)}.`,
      url: '/owner/dashboard',
    });
  } catch (err) {
    console.error('Error al notificar la cancelacion:', err.message);
  }
};

module.exports = {
  configurado, endpointPermitido, sendToUser, notifyReservationCreated, notifyStatusChanged, notifyCancelledByUser,
};