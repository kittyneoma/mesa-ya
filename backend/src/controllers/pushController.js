const PushSubscription = require('../models/PushSubscription');
const { endpointPermitido } = require('../services/pushService');

// GET /api/push/public-key: el navegador la necesita para suscribirse
const getPublicKey = (req, res) => {
  if (!process.env.VAPID_PUBLIC_KEY) return res.status(503).json({ error: 'Las notificaciones no están configuradas' });
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
};

const subscripcionValida = (s) =>
  s && typeof s.endpoint === 'string' && s.endpoint.length <= 600 && endpointPermitido(s.endpoint)
  && s.keys && typeof s.keys.p256dh === 'string' && s.keys.p256dh.length <= 200
  && typeof s.keys.auth === 'string' && s.keys.auth.length <= 100;

// POST /api/push/subscribe  (requiere sesion)
const subscribe = async (req, res) => {
  try {
    if (!subscripcionValida(req.body)) return res.status(400).json({ error: 'Suscripción inválida' });
    await PushSubscription.upsert(req.user.id, req.body);
    res.status(201).json({ message: 'Notificaciones activadas' });
  } catch (err) {
    res.status(500).json({ error: 'Error al activar las notificaciones' });
  }
};

// DELETE /api/push/subscribe  (requiere sesion)
const unsubscribe = async (req, res) => {
  try {
    const { endpoint } = req.body || {};
    if (typeof endpoint !== 'string' || endpoint.length > 600) return res.status(400).json({ error: 'Suscripción inválida' });
    await PushSubscription.deleteForUser(req.user.id, endpoint);
    res.json({ message: 'Notificaciones desactivadas' });
  } catch (err) {
    res.status(500).json({ error: 'Error al desactivar las notificaciones' });
  }
};

module.exports = { getPublicKey, subscribe, unsubscribe };