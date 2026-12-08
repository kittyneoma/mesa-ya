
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

    await Promise.all(suscripciones.map(async (s) => {
      try {
        const resultado = await webpush.sendNotification(
          {
            endpoint: s.endpoint,
            keys: { p256dh: s.p256dh, auth: s.auth },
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
    }));

    console.log('[PUSH] Total de envíos aceptados:', enviadas);
    return enviadas;
  } catch (err) {
    console.error('[PUSH] Error general:', err.message);
    return 0;
  }
};