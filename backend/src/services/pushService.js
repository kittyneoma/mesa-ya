
const webpush = require('web-push');
const PushSubscription = require('../models/PushSubscription');
const Restaurant = require('../models/Restaurant');

// Configuración VAPID
const configurado = () => {
  const {
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY,
    VAPID_SUBJECT,
  } = process.env;

  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) {
    return false;
  }

  webpush.setVapidDetails(
    VAPID_SUBJECT,
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );

  return true;
};

// Hosts push permitidos
const HOSTS_PERMITIDOS = [
  'fcm.googleapis.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
];

const endpointPermitido = (endpoint) => {
  try {
    const url = new URL(endpoint);

    if (url.protocol !== 'https:') return false;

    return HOSTS_PERMITIDOS.some(
      (h) => url.hostname === h || url.hostname.endsWith(`.${h}`)
    );
  } catch (err) {
    return false;
  }
};

// Enviar notificación a todos los dispositivos de un usuario
const sendToUser = async (userId, payload) => {
  try {
    console.log('[PUSH] Destinatario:', userId);

    if (!userId) {
      console.log('[PUSH] No se proporcionó userId');
      return 0;
    }

    if (!configurado()) {
      console.error('[PUSH] Faltan variables VAPID');
      return 0;
    }

    const suscripciones = await PushSubscription.findByUserId(userId);

    console.log('[PUSH] Suscripciones encontradas:', suscripciones.length);

    if (!suscripciones.length) {
      console.log('[PUSH] El usuario no tiene suscripciones');
      return 0;
    }

    let enviadas = 0;

    await Promise.all(
      suscripciones.map(async (s) => {
        try {
          const resultado = await webpush.sendNotification(
            {
              endpoint: s.endpoint,
              keys: {
                p256dh: s.p256dh,
                auth: s.auth,
              },
            },
            JSON.stringify(payload),
            { TTL: 3600 }
          );

          enviadas++;

          console.log('[PUSH] Envío aceptado:', resultado.statusCode);
        } catch (err) {
          console.error('[PUSH] Error:', {
            statusCode: err.statusCode,
            body: err.body,
            message: err.message,
          });

          if (err.statusCode === 404 || err.statusCode === 410) {
            await PushSubscription.deleteByEndpoint(s.endpoint);
            console.log('[PUSH] Suscripción eliminada por estar expirada');
          }
        }
      })
    );

    console.log('[PUSH] Total de envíos aceptados:', enviadas);

    return enviadas;
  } catch (err) {
    console.error('[PUSH] Error general:', err.message);
    return 0;
  }
};

// Formato de fecha y hora
const fecha = (d) =>
  (typeof d === 'string' ? d : new Date(d).toISOString()).slice(0, 10);

const hora = (t) => String(t).slice(0, 5);

const detalle = (r) =>
  `${r.party_size} persona${r.party_size > 1 ? 's' : ''} el ${fecha(r.reservation_date)} a las ${hora(r.reservation_time)}`;

const nombreRestaurante = async (restaurant, id) => {
  return restaurant || await Restaurant.findById(id);
};

// Reserva nueva: notifica al cliente y al propietario
const notifyReservationCreated = async ({ reservation, restaurant }) => {
  try {
    if (!configurado()) return;

    const r = await nombreRestaurante(
      restaurant,
      reservation.restaurant_id
    );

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

// Cambio de estado: notifica al cliente
const notifyStatusChanged = async ({ reservation, status }) => {
  try {
    if (!configurado()) return;

    const textos = {
      confirmed: ['Reserva confirmada', 'ha sido confirmada'],
      cancelled: ['Reserva cancelada', 'fue cancelada por el restaurante'],
    };

    if (!textos[status]) return;

    const r = await nombreRestaurante(
      null,
      reservation.restaurant_id
    );

    await sendToUser(reservation.user_id, {
      title: textos[status][0],
      body: `Tu reserva en ${r?.name || 'el restaurante'} (${detalle(reservation)}) ${textos[status][1]}.`,
      url: '/my-reservations',
    });
  } catch (err) {
    console.error('Error al notificar el cambio de estado:', err.message);
  }
};

// Cancelación por el cliente: notifica al propietario
const notifyCancelledByUser = async ({ reservation }) => {
  try {
    if (!configurado()) return;

    const r = await nombreRestaurante(
      null,
      reservation.restaurant_id
    );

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
  configurado,
  endpointPermitido,
  sendToUser,
  notifyReservationCreated,
  notifyStatusChanged,
  notifyCancelledByUser,
};
