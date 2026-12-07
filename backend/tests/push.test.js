// pruebas de las notificaciones push (el servicio web-push se simula)
process.env.JWT_SECRET = 'secreto-de-pruebas';
process.env.NODE_ENV = 'test';

jest.mock('../src/config/database', () => ({ query: jest.fn() }));
jest.mock('web-push');
jest.mock('../src/models/PushSubscription');
jest.mock('../src/models/Restaurant');
jest.mock('../src/models/Reservation');

const request = require('supertest');
const jwt = require('jsonwebtoken');
const webpush = require('web-push');
const app = require('../src/app');
const PushSubscription = require('../src/models/PushSubscription');
const Restaurant = require('../src/models/Restaurant');
const Reservation = require('../src/models/Reservation');
const push = require('../src/services/pushService');

const auth = (id = 1) => ({ Authorization: `Bearer ${jwt.sign({ id }, process.env.JWT_SECRET)}` });
const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc123', keys: { p256dh: 'clave-p256dh', auth: 'clave-auth' } };
const reserva = { id: 5, user_id: 1, restaurant_id: 1, party_size: 4, reservation_date: '2030-06-15', reservation_time: '14:00:00' };

const activarVapid = () => {
  process.env.VAPID_PUBLIC_KEY = 'publica';
  process.env.VAPID_PRIVATE_KEY = 'privada';
  process.env.VAPID_SUBJECT = 'mailto:prueba@correo.com';
};

beforeEach(() => {
  jest.resetAllMocks();
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
  delete process.env.VAPID_SUBJECT;
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => console.error.mockRestore());

describe('GET /api/push/public-key', () => {
  test('responde 503 si no hay claves VAPID', async () => {
    const res = await request(app).get('/api/push/public-key');
    expect(res.status).toBe(503);
  });

  test('entrega la clave pública (nunca la privada)', async () => {
    activarVapid();
    const res = await request(app).get('/api/push/public-key');
    expect(res.status).toBe(200);
    expect(res.body.publicKey).toBe('publica');
    expect(JSON.stringify(res.body)).not.toMatch(/privada/);
  });
});

describe('POST /api/push/subscribe', () => {
  test('exige sesión', async () => {
    const res = await request(app).post('/api/push/subscribe').send(sub);
    expect(res.status).toBe(401);
  });

  test('guarda la suscripción del usuario', async () => {
    PushSubscription.upsert.mockResolvedValue({ id: 1 });
    const res = await request(app).post('/api/push/subscribe').set(auth(7)).send(sub);
    expect(res.status).toBe(201);
    expect(PushSubscription.upsert).toHaveBeenCalledWith(7, expect.objectContaining({ endpoint: sub.endpoint }));
  });

  test.each([
    ['sin llaves', { endpoint: sub.endpoint }],
    ['endpoint que no es https', { ...sub, endpoint: 'http://fcm.googleapis.com/x' }],
    ['dirección interna (evita SSRF)', { ...sub, endpoint: 'https://localhost:5432/interno' }],
    ['servidor desconocido', { ...sub, endpoint: 'https://sitio-malicioso.com/push' }],
    ['dominio que solo imita al permitido', { ...sub, endpoint: 'https://fcm.googleapis.com.malicioso.com/x' }],
    ['endpoint demasiado largo', { ...sub, endpoint: `https://fcm.googleapis.com/${'a'.repeat(700)}` }],
  ])('rechaza una suscripción inválida: %s', async (_nombre, cuerpo) => {
    const res = await request(app).post('/api/push/subscribe').set(auth()).send(cuerpo);
    expect(res.status).toBe(400);
    expect(PushSubscription.upsert).not.toHaveBeenCalled();
  });

  test('acepta los servicios push de Firefox, Safari y Edge', () => {
    expect(push.endpointPermitido('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(push.endpointPermitido('https://web.push.apple.com/x')).toBe(true);
    expect(push.endpointPermitido('https://wns2-pn1p.notify.windows.com/w/?token=x')).toBe(true);
  });
});

describe('DELETE /api/push/subscribe', () => {
  test('desactiva solo la suscripción del usuario autenticado', async () => {
    const res = await request(app).delete('/api/push/subscribe').set(auth(3)).send({ endpoint: sub.endpoint });
    expect(res.status).toBe(200);
    expect(PushSubscription.deleteForUser).toHaveBeenCalledWith(3, sub.endpoint);
  });

  test('rechaza un cuerpo sin endpoint', async () => {
    const res = await request(app).delete('/api/push/subscribe').set(auth()).send({});
    expect(res.status).toBe(400);
  });
});

describe('Servicio de envío', () => {
  test('no hace nada si no hay claves VAPID', async () => {
    expect(await push.sendToUser(1, { title: 'x' })).toBe(0);
    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });

  test('envía a todos los dispositivos del usuario', async () => {
    activarVapid();
    PushSubscription.findByUserId.mockResolvedValue([
      { endpoint: 'https://fcm.googleapis.com/a', p256dh: 'k1', auth: 'a1' },
      { endpoint: 'https://fcm.googleapis.com/b', p256dh: 'k2', auth: 'a2' },
    ]);
    webpush.sendNotification.mockResolvedValue({});
    expect(await push.sendToUser(1, { title: 'Hola', body: 'Mundo' })).toBe(2);
    expect(webpush.setVapidDetails).toHaveBeenCalledWith('mailto:prueba@correo.com', 'publica', 'privada');
    expect(JSON.parse(webpush.sendNotification.mock.calls[0][1])).toMatchObject({ title: 'Hola' });
  });

  test('elimina las suscripciones vencidas (410)', async () => {
    activarVapid();
    PushSubscription.findByUserId.mockResolvedValue([{ endpoint: 'https://fcm.googleapis.com/vieja', p256dh: 'k', auth: 'a' }]);
    webpush.sendNotification.mockRejectedValue({ statusCode: 410 });
    expect(await push.sendToUser(1, { title: 'x' })).toBe(0);
    expect(PushSubscription.deleteByEndpoint).toHaveBeenCalledWith('https://fcm.googleapis.com/vieja');
  });

  test('un error temporal no elimina la suscripción ni lanza excepciones', async () => {
    activarVapid();
    PushSubscription.findByUserId.mockResolvedValue([{ endpoint: 'https://fcm.googleapis.com/a', p256dh: 'k', auth: 'a' }]);
    webpush.sendNotification.mockRejectedValue({ statusCode: 500 });
    await expect(push.sendToUser(1, { title: 'x' })).resolves.toBe(0);
    expect(PushSubscription.deleteByEndpoint).not.toHaveBeenCalled();
  });

  test('un fallo de la base de datos no lanza excepciones', async () => {
    activarVapid();
    PushSubscription.findByUserId.mockRejectedValue(new Error('base de datos caída'));
    await expect(push.sendToUser(1, { title: 'x' })).resolves.toBe(0);
  });
});

describe('Mensajes de las notificaciones', () => {
  beforeEach(() => {
    activarVapid();
    PushSubscription.findByUserId.mockResolvedValue([{ endpoint: 'https://fcm.googleapis.com/a', p256dh: 'k', auth: 'a' }]);
    webpush.sendNotification.mockResolvedValue({});
    Restaurant.findById.mockResolvedValue({ id: 1, name: 'Frida Chilaquiles', user_id: 2 });
  });
  const enviados = () => webpush.sendNotification.mock.calls.map((c) => JSON.parse(c[1]));

  test('una reserva nueva avisa al cliente y al dueño', async () => {
    await push.notifyReservationCreated({ reservation: reserva });
    expect(PushSubscription.findByUserId).toHaveBeenCalledWith(1);
    expect(PushSubscription.findByUserId).toHaveBeenCalledWith(2);
    const titulos = enviados().map((n) => n.title);
    expect(titulos).toEqual(expect.arrayContaining(['Reserva recibida', 'Nueva reserva']));
    expect(enviados().find((n) => n.title === 'Reserva recibida').body).toMatch(/Frida Chilaquiles.*4 personas el 2030-06-15 a las 14:00/);
  });

  test('confirmar una reserva avisa al cliente', async () => {
    await push.notifyStatusChanged({ reservation: reserva, status: 'confirmed' });
    expect(PushSubscription.findByUserId).toHaveBeenCalledWith(1);
    expect(enviados()[0].title).toBe('Reserva confirmada');
  });

  test('completar una reserva no genera notificación', async () => {
    await push.notifyStatusChanged({ reservation: reserva, status: 'completed' });
    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });

  test('la cancelación del cliente avisa al dueño', async () => {
    await push.notifyCancelledByUser({ reservation: reserva });
    expect(PushSubscription.findByUserId).toHaveBeenCalledWith(2);
    expect(enviados()[0].title).toBe('Reserva cancelada');
  });
});

describe('Integración con las reservas', () => {
  test('si el envío push falla, el cambio de estado igual se completa', async () => {
    activarVapid();
    Reservation.findById.mockResolvedValue(reserva);
    Restaurant.isOwner.mockResolvedValue(true);
    Reservation.updateStatus.mockResolvedValue({ ...reserva, status: 'confirmed' });
    Restaurant.findById.mockResolvedValue({ id: 1, name: 'X', user_id: 2 });
    PushSubscription.findByUserId.mockResolvedValue([{ endpoint: 'https://fcm.googleapis.com/a', p256dh: 'k', auth: 'a' }]);
    webpush.sendNotification.mockRejectedValue(new Error('servicio push caído'));
    const res = await request(app).put('/api/reservations/5/status').set(auth(2)).send({ status: 'confirmed' });
    expect(res.status).toBe(200);
    expect(res.body.reservation.status).toBe('confirmed');
  });
});